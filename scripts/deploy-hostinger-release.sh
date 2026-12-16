#!/usr/bin/env bash
# Deploy a foxue.ai release on the Hostinger VPS (run as root on the VPS).
# Usage: sudo bash scripts/deploy-hostinger-release.sh [git-ref-or-branch]
#   DEPLOY_BRANCH defaults to migrate/hostinger.
# After the build switches /srv/foxue/current and restarts the Next.js instances,
# it verifies /api/health's sourceCommitSha and runs the SEO/GEO production checks.
# On failure it restores the previous release symlink and restarts again.
set -euo pipefail

REPO_URL="git@github.com:weitzu-com/foxue.ai.git"
DEPLOY_BRANCH="${DEPLOY_BRANCH:-migrate/hostinger}"
REF="${1:-$DEPLOY_BRANCH}"
BASE="/srv/foxue"
RELEASES="$BASE/releases"
ENV_FILE="/etc/foxue/env"
APP_USER="foxue"
UNITS=(foxue-web@3000 foxue-web@3001 foxue-web@3002 foxue-web@3003)
EXPECTED_GA4_MEASUREMENT_ID="${EXPECTED_GA4_MEASUREMENT_ID:-G-3MWMWV1MQC}"
SITE_URL="https://www.foxue.ai"

log() { echo "[$(date -Is)] $*"; }

if [ "$(id -u)" -ne 0 ]; then
  log "must run as root" >&2
  exit 1
fi

as_app() {
  su - "$APP_USER" -c "$1"
}

mkdir -p "$RELEASES"

# 1) Fetch the target ref into a fresh release directory.
tmpdir="$RELEASES/.tmp-$$-$(date +%s)"
rmdir "$tmpdir" 2>/dev/null || true
log "cloning $DEPLOY_BRANCH ($REF) -> $tmpdir"
su - "$APP_USER" -c "git clone --branch '$DEPLOY_BRANCH' --depth 5 '$REPO_URL' '$tmpdir'" >/dev/null
if [ "$REF" != "$DEPLOY_BRANCH" ]; then
  su - "$APP_USER" -c "cd '$tmpdir' && git fetch --depth 5 origin '$REF' && git checkout FETCH_HEAD" >/dev/null
fi
sha="$(su - "$APP_USER" -c "cd '$tmpdir' && git rev-parse HEAD")"
short="$(printf '%s' "$sha" | cut -c1-8)"
release="$RELEASES/$short"
if [ -e "$release" ]; then
  log "release $short already exists; reusing $release (skipping clone copy)"
  rm -rf "$tmpdir"
else
  mv "$tmpdir" "$release"
fi
chown -R "$APP_USER:$APP_USER" "$release"

# 2) Build as the app user with production env.
log "building $short ..."
as_app "cd '$release' && set -a && . '$ENV_FILE' && set +a && pnpm install --frozen-lockfile >/tmp/foxue-deploy-install.log 2>&1 && NODE_OPTIONS=--max-old-space-size=6144 pnpm build >/tmp/foxue-deploy-build.log 2>&1" || {
  log "build failed; see /tmp/foxue-deploy-build.log" >&2
  exit 1
}
log "build ok"

# 3) Switch symlink and restart instances.
prev="$(readlink -f "$BASE/current" 2>/dev/null || true)"
ln -sfn "$release" "$BASE/current"
systemctl restart "${UNITS[@]}"
sleep 3
for u in "${UNITS[@]}"; do
  systemctl is-active --quiet "$u" || { log "$u not active after restart" >&2; }
done
# Wait until all four instances answer /api/health (avoid transient 502 while instances start).
for _ in $(seq 1 30); do
  ready=1
  for p in 3000 3001 3002 3003; do
    code="$(curl -s -o /dev/null -m 3 -w '%{http_code}' -H 'Host: www.foxue.ai' "http://127.0.0.1:$p/api/health" || true)"
    [ "$code" = "200" ] || ready=0
  done
  [ "$ready" -eq 1 ] && break
  sleep 2
done

# 4) Verify deployed commit via /api/health, then run SEO/GEO contract checks.
health_sha="$(curl -fsS -H 'Host: www.foxue.ai' http://127.0.0.1:3000/api/health | python3 -c 'import sys,json; print(json.load(sys.stdin)["release"]["sourceCommitSha"] or "")' 2>/dev/null || true)"
if [ "$health_sha" != "$sha" ]; then
  log "health sourceCommitSha mismatch: got '$health_sha', want '$sha' — rolling back"
  if [ -n "$prev" ] && [ -d "$prev" ]; then
    ln -sfn "$prev" "$BASE/current"
    systemctl restart "${UNITS[@]}"
  fi
  exit 1
fi
log "health commit ok: $short"

verify_ok=1
if ! as_app "cd '$release' && EXPECTED_GA4_MEASUREMENT_ID='$EXPECTED_GA4_MEASUREMENT_ID' EXPECTED_SOURCE_COMMIT_SHA='$sha' node scripts/verify-google-integrations.mjs '$SITE_URL'"; then
  log "first SEO verification attempt failed; retrying once in 8s"
  sleep 8
  if ! as_app "cd '$release' && EXPECTED_GA4_MEASUREMENT_ID='$EXPECTED_GA4_MEASUREMENT_ID' EXPECTED_SOURCE_COMMIT_SHA='$sha' node scripts/verify-google-integrations.mjs '$SITE_URL'"; then
    verify_ok=0
  fi
fi
if ! as_app "cd '$release' && node scripts/verify-geo-contract.mjs '$SITE_URL'"; then
  verify_ok=0
fi
if [ "$verify_ok" -ne 1 ]; then
  log "production SEO/GEO verification failed — rolling back to previous release"
  if [ -n "$prev" ] && [ -d "$prev" ]; then
    ln -sfn "$prev" "$BASE/current"
    systemctl restart "${UNITS[@]}"
  fi
  exit 1
fi

# 5) Best-effort Cloudflare cache purge (edge HTML cache for /jingzang/ lasts 1 day).
if [ -n "${CF_API_TOKEN:-}" ] && [ -n "${CF_ZONE_ID:-}" ]; then
  log "purging Cloudflare cache for zone $CF_ZONE_ID"
  curl -fsS -X POST "https://api.cloudflare.com/client/v4/zones/${CF_ZONE_ID}/purge_cache" \
    -H "Authorization: Bearer ${CF_API_TOKEN}" \
    -H "Content-Type: application/json" \
    --data '{"purge_everything":true}' >/dev/null || log "cloudflare purge failed (non-fatal)"
else
  log "CF_API_TOKEN/CF_ZONE_ID not set — remember to purge Cloudflare cache manually (HTML edge TTL is 1 day)"
fi

log "deploy complete: $short"

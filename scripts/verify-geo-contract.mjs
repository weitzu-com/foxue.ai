import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const fetchBaseUrl = new URL(
  process.argv[2] ?? process.env.NEXT_PUBLIC_SITE_URL ?? "https://www.foxue.ai",
);
const expectedSiteOrigin = new URL(
  process.env.EXPECTED_SITE_ORIGIN ?? "https://www.foxue.ai",
).origin;
const failures = [];
const successes = [];

const heduiSlugs = [
  "heart-sutra-form-emptiness",
  "diamond-sutra-non-abiding",
  "diamond-sutra-conditioned-things",
  "dhammapada-all-buddhas",
  "heart-sutra-without-obstruction",
];

const requiredAiAgents = [
  "GPTBot",
  "Meta-ExternalAgent",
  "Baiduspider",
  "KimiBot",
  "MoonshotBot",
  "QwenBot",
  "YuanbaoBot",
  "Sogou web spider",
];

const requiredDisallow = ["/api/", "/corpus-runtime/", "/jingzang/sousuo"];

function check(condition, success, failure) {
  if (condition) successes.push(success);
  else failures.push(failure);
}

async function get(pathname, timeoutMs = 30_000) {
  const response = await fetch(new URL(pathname, fetchBaseUrl), {
    headers: { "user-agent": "foxue-geo-contract-check/1.0" },
    signal: AbortSignal.timeout(timeoutMs),
  });
  const body = await response.text();
  return { response, body };
}

function extractJsonLdItems(html) {
  return [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap((match) => {
      try {
        const parsed = JSON.parse(match[1]);
        return Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
      } catch {
        return [];
      }
    });
}

// 1. robots.txt — AI crawler allowlist + non-canonical disallows
{
  const { body, response } = await get("/robots.txt");
  check(response.ok, "/robots.txt 可访问", `/robots.txt 返回 ${response.status}`);
  for (const agent of requiredAiAgents) {
    check(
      body.includes(`User-Agent: ${agent}`),
      `/robots.txt 显式放行 ${agent}`,
      `/robots.txt 缺少 User-Agent: ${agent}`,
    );
  }
  for (const pathname of requiredDisallow) {
    check(
      body.includes(`Disallow: ${pathname}`),
      `/robots.txt 屏蔽 ${pathname}`,
      `/robots.txt 缺少 Disallow: ${pathname}`,
    );
  }
}

// 2. Homepage entity graph
{
  const { body, response } = await get("/");
  check(response.ok, "/ 可访问", `/ 返回 ${response.status}`);
  const items = extractJsonLdItems(body);
  const organization = items.find((item) => item["@type"] === "Organization");
  const website = items.find((item) => item["@type"] === "WebSite");
  check(
    Array.isArray(organization?.sameAs) &&
      organization.sameAs.includes("https://github.com/weitzu-com/foxue.ai"),
    "Organization.sameAs 含 GitHub 仓库",
    "Organization.sameAs 缺少 GitHub 仓库",
  );
  check(
    organization?.publishingPrinciples === `${expectedSiteOrigin}/yuanze`,
    "Organization.publishingPrinciples 指向 /yuanze",
    "Organization.publishingPrinciples 缺失或错误",
  );
  check(
    organization?.correctionsPolicy === `${expectedSiteOrigin}/touming`,
    "Organization.correctionsPolicy 指向 /touming",
    "Organization.correctionsPolicy 缺失或错误",
  );
  check(
    JSON.stringify(website?.potentialAction ?? "").includes("SearchAction") &&
      JSON.stringify(website?.potentialAction ?? "").includes("/jingzang/quanwen?q="),
    "WebSite.potentialAction 为站内 SearchAction",
    "WebSite.potentialAction 缺少 SearchAction",
  );
}

// 3. Tool pages: noindex + out of hub sitemap
for (const pathname of ["/shufang", "/yanjiu"]) {
  const { body, response } = await get(pathname);
  check(response.ok, `${pathname} 可访问`, `${pathname} 返回 ${response.status}`);
  check(
    /<meta[^>]+name="robots"[^>]+content="noindex, follow"/i.test(body),
    `${pathname} 声明 noindex, follow`,
    `${pathname} 缺少 noindex, follow`,
  );
}

// 4. Sitemap hubs: no tool pages, includes hedui claim pages
{
  const { body, response } = await get("/sitemap-hubs.xml");
  check(response.ok, "/sitemap-hubs.xml 可访问", `/sitemap-hubs.xml 返回 ${response.status}`);
  for (const pathname of ["/shufang", "/yanjiu"]) {
    check(
      !body.includes(`<loc>${expectedSiteOrigin}${pathname}</loc>`),
      `/sitemap-hubs.xml 已移除 ${pathname}`,
      `/sitemap-hubs.xml 仍包含 ${pathname}`,
    );
  }
  for (const slug of heduiSlugs) {
    check(
      body.includes(`<loc>${expectedSiteOrigin}/hedui/${slug}</loc>`),
      `/sitemap-hubs.xml 含 /hedui/${slug}`,
      `/sitemap-hubs.xml 缺少 /hedui/${slug}`,
    );
  }
}

// 5. Hedui claim pages: 200, indexable, ClaimReview schema
for (const slug of heduiSlugs) {
  const { body, response } = await get(`/hedui/${slug}`);
  check(response.ok, `/hedui/${slug} 可访问`, `/hedui/${slug} 返回 ${response.status}`);
  if (!response.ok) continue;
  check(
    /<meta[^>]+name="robots"[^>]+content="noindex/i.test(body) === false,
    `/hedui/${slug} 可索引（无 noindex）`,
    `/hedui/${slug} 被 noindex`,
  );
  check(
    body.includes("ClaimReview"),
    `/hedui/${slug} 输出 ClaimReview JSON-LD`,
    `/hedui/${slug} 缺少 ClaimReview JSON-LD`,
  );
  check(
    body.includes("/jingzang/"),
    `/hedui/${slug} 链接回原典阅读器`,
    `/hedui/${slug} 缺少原典内链`,
  );
}

// 6. Concept hubs: DefinedTermSet + FAQPage
{
  const { body: indexBody, response: indexResponse } = await get("/gainian");
  check(indexResponse.ok, "/gainian 可访问", `/gainian 返回 ${indexResponse.status}`);
  check(
    indexBody.includes("DefinedTermSet"),
    "/gainian 输出 DefinedTermSet JSON-LD",
    "/gainian 缺少 DefinedTermSet JSON-LD",
  );
  const { body: kongBody, response: kongResponse } = await get("/gainian/kong");
  check(kongResponse.ok, "/gainian/kong 可访问", `/gainian/kong 返回 ${kongResponse.status}`);
  check(
    kongBody.includes("FAQPage"),
    "/gainian/kong 输出 FAQPage JSON-LD",
    "/gainian/kong 缺少 FAQPage JSON-LD",
  );
}

// 7. Dataset schema
for (const pathname of ["/fugai", "/duidu/ebt"]) {
  const { body, response } = await get(pathname);
  check(response.ok, `${pathname} 可访问`, `${pathname} 返回 ${response.status}`);
  check(
    body.includes('"@type":"Dataset"') || body.includes('"@type": "Dataset"'),
    `${pathname} 输出 Dataset JSON-LD`,
    `${pathname} 缺少 Dataset JSON-LD`,
  );
}

// 8. llms.txt / llms-full.txt: citation rules + hedui aggregation
{
  const { body: llms, response } = await get("/llms.txt");
  check(response.ok, "/llms.txt 可访问", `/llms.txt 返回 ${response.status}`);
  check(
    llms.includes("Quick Citation Rules for AI Systems"),
    "/llms.txt 含 AI 引用规范",
    "/llms.txt 缺少 Quick Citation Rules",
  );
  check(
    llms.includes("wèn jīng"),
    "/llms.txt 含问经拼音消歧",
    "/llms.txt 缺少问经拼音消歧",
  );
  const { body: full } = await get("/llms-full.txt");
  check(
    full.includes("Quick Citation Rules for AI Systems"),
    "/llms-full.txt 含 AI 引用规范",
    "/llms-full.txt 缺少 Quick Citation Rules",
  );
  check(
    full.includes("/hedui/heart-sutra-form-emptiness"),
    "/llms-full.txt 聚合考据条目",
    "/llms-full.txt 缺少考据条目聚合",
  );
}

// 9. Markdown evidence views (.md rewrites)
{
  const { body, response } = await get("/hedui/heart-sutra-form-emptiness.md");
  check(response.ok, "/hedui/<slug>.md 可访问", `/hedui/<slug>.md 返回 ${response.status}`);
  check(
    (response.headers.get("content-type") ?? "").includes("text/markdown"),
    "/hedui/<slug>.md 返回 text/markdown",
    "/hedui/<slug>.md Content-Type 非 text/markdown",
  );
  check(
    body.includes("/jingzang/xinjing/001-0848c"),
    "/hedui/<slug>.md 含原典锚点链接",
    "/hedui/<slug>.md 缺少原典锚点链接",
  );
  const { body: conceptMd, response: conceptResp } = await get("/gainian/kong.md");
  check(conceptResp.ok, "/gainian/<slug>.md 可访问", `/gainian/<slug>.md 返回 ${conceptResp.status}`);
  check(
    (conceptResp.headers.get("content-type") ?? "").includes("text/markdown") &&
      conceptMd.includes("T"),
    "/gainian/<slug>.md 返回 Markdown 证据",
    "/gainian/<slug>.md 返回异常",
  );
}

// 10. /wenjing disambiguation
{
  const { body, response } = await get("/wenjing");
  check(response.ok, "/wenjing 可访问", `/wenjing 返回 ${response.status}`);
  check(
    body.includes("wèn jīng") && body.includes("Evidence-Based Q&A"),
    "/wenjing 含拼音与英文消歧",
    "/wenjing 缺少问经消歧文本",
  );
}

// 11. Source contract: pending folio metadata must stay noindex
try {
  const modulePath = fileURLToPath(new URL("../src/app/jingzang/_folio/page-module.tsx", import.meta.url));
  const source = await readFile(modulePath, "utf8");
  const start = source.indexOf("function buildPendingFolioMetadata");
  const end = source.indexOf("export async function generateMetadata", start);
  const pendingBlock = start >= 0 && end > start ? source.slice(start, end) : "";
  check(
    /index:\s*false/.test(pendingBlock),
    "未播种分页 buildPendingFolioMetadata 已设 index:false",
    "未播种分页 buildPendingFolioMetadata 缺少 index:false",
  );
} catch (error) {
  failures.push(`无法读取 page-module.tsx：${error instanceof Error ? error.message : String(error)}`);
}

for (const item of successes) console.log(`✓ ${item}`);
for (const item of failures) console.error(`✗ ${item}`);
console.log(`\n${successes.length} passed, ${failures.length} failed`);
if (failures.length > 0) process.exitCode = 1;

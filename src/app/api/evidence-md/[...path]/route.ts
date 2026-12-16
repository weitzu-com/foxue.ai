import { allConcepts, getConceptHub, type ConceptSlug } from "@/lib/concept-hubs";
import { getHeduiClaim } from "@/lib/hedui-claims";
import { absoluteUrl } from "@/lib/site-metadata";

const markdownHeaders = {
  "Content-Type": "text/markdown; charset=utf-8",
  "Cache-Control": "public, max-age=0, s-maxage=3600, stale-while-revalidate=86400",
};

function notFound() {
  return new Response("Not Found\n", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
}

function renderHeduiMarkdown(slug: string): string | null {
  const claim = getHeduiClaim(slug);
  if (!claim) return null;
  const evidence = claim.evidence;
  const url = absoluteUrl(`/hedui/${claim.slug}`);
  const lines = [
    `# ${claim.claim}`,
    "",
    `- 结论：**${claim.verdict}**`,
    `- 出处：${evidence.title}（${evidence.attribution}）`,
    `- 稳定坐标：\`${evidence.locator}\``,
    `- 规范 URL：${url}`,
    `- 原典链接：${absoluteUrl(evidence.href)}`,
    "",
    "## 原典原句",
    "",
    `> ${evidence.quote}`,
    "",
    "## 上下文",
    "",
    evidence.context,
    "",
    "## 证据边界",
    "",
    claim.boundary,
  ];
  if (evidence.nearAliases?.length) {
    lines.push("", "## 常见近似说法", "");
    for (const alias of evidence.nearAliases) {
      lines.push(`- **${alias.text}** — ${alias.note}`);
    }
  }
  lines.push("", "---", "", `来源：${url}`);
  return lines.join("\n") + "\n";
}

function renderConceptMarkdown(slug: string): string | null {
  if (!allConcepts.some((concept) => concept.slug === slug)) return null;
  const hub = getConceptHub(slug as ConceptSlug);
  const url = absoluteUrl(hub.entry.href);
  const lines = [
    `# ${hub.entry.title}`,
    "",
    hub.description,
    "",
    `- 规范 URL：${url}`,
    "",
    "## 术语",
    "",
    ...hub.terms.map((term) => `- **${term.heading}**：${term.detail}`),
    "",
    "## 原典证据",
    "",
    ...hub.evidence.map((item) => [
      `- [${item.canon}] ${item.quote}`,
      `  - 坐标：\`${item.locator}\``,
      `  - 链接：${absoluteUrl(item.href)}`,
      `  - 说明：${item.reading}`,
    ].join("\n")),
    "",
    "## 常见误解",
    "",
    ...hub.misconceptions.map((item) => `- **${item.myth}** → ${item.correction}`),
    "",
    "## 边界",
    "",
    hub.footerNote,
    "",
    "---",
    "",
    `来源：${url}`,
  ];
  return lines.join("\n") + "\n";
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ path: string[] }> },
) {
  const { path } = await params;
  const [section, slug] = path ?? [];
  if (!section || !slug || path.length !== 2) return notFound();

  let markdown: string | null = null;
  if (section === "hedui") markdown = renderHeduiMarkdown(slug);
  else if (section === "gainian") markdown = renderConceptMarkdown(slug);
  if (!markdown) return notFound();

  return new Response(markdown, { headers: markdownHeaders });
}

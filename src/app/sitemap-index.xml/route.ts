import { getSitemapIds } from "@/lib/sitemap-ledger";
import { siteOrigin } from "@/lib/site-metadata";

export const dynamic = "force-static";
export const revalidate = 2592000;

function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export async function GET() {
  const sitemapIds = getSitemapIds();
  const sitemapUrls = [
    `${siteOrigin}/sitemap-hubs.xml`,
    `${siteOrigin}/sitemap-works.xml`,
    ...sitemapIds.map(({ id }) => `${siteOrigin}/sitemap/${id}.xml`),
  ];
  const sitemaps = sitemapUrls
    .map((url) => `<sitemap><loc>${escapeXml(url)}</loc></sitemap>`)
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemaps}\n</sitemapindex>\n`,
    {
      headers: {
        "Content-Type": "application/xml; charset=utf-8",
      },
    },
  );
}

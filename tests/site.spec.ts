import AxeBuilder from "@axe-core/playwright";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";

const readingShelfAnalyticsTestTitle = "本地书房保存最近研读、主动收藏并回到稳定原文位置";
const readerPreferencesAnalyticsTestTitle = "经文阅读设置兼容旧偏好并把研究坐标保留到多语页面";
const readerPageSearchAnalyticsTestTitle = "本页查句跨稳定段落定位且不上传原文";
const savedPassagesAnalyticsTestTitle = "本地选文按稳定行段收藏、回显、导出且不上传原文";
const passageQuestionAnalyticsTestTitle = "选中经文可锁定稳定出处进入问经且不上传原文";
const selectionResearchEntryAnalyticsTestTitle = "选中经句只展示已审核术语与同作品表达且不伪造逐句对齐";
const researchWorkspaceAnalyticsTestTitle = "做研究进入本地证据工作台并导出主张—证据矩阵";

test.beforeEach(async ({ page }, testInfo) => {
  const analyticsConsent = [
    readingShelfAnalyticsTestTitle,
    readerPreferencesAnalyticsTestTitle,
    readerPageSearchAnalyticsTestTitle,
    savedPassagesAnalyticsTestTitle,
    passageQuestionAnalyticsTestTitle,
    selectionResearchEntryAnalyticsTestTitle,
    researchWorkspaceAnalyticsTestTitle,
  ].includes(testInfo.title) ? "granted" : "denied";
  await page.addInitScript((consent) => {
    window.localStorage.setItem("foxue:analytics-consent", consent);
  }, analyticsConsent);
});

async function waitForFolioStudyDock(page: Page) {
  const dock = page.locator("[data-folio-study-dock]");
  await expect.poll(async () => {
    await page.evaluate(() => document.dispatchEvent(new Event("selectionchange")));
    return dock.count();
  }, {
    message: "等待客户端接管选区并打开研读工具",
    timeout: 10_000,
  }).toBe(1);
  await expect(dock).toBeVisible();
  return dock;
}

function extractHeadValue(html: string, pattern: RegExp) {
  return html.match(pattern)?.[1] ?? null;
}

function normalizeUrl(value: string | null) {
  if (!value) return null;
  return new URL(value).href;
}

function extractJsonLdItems(html: string) {
  return [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)]
    .flatMap((match) => {
      const parsed = JSON.parse(match[1]) as { "@graph"?: unknown[] };
      return Array.isArray(parsed["@graph"]) ? parsed["@graph"] : [parsed];
    });
}

async function readSitemaps(request: APIRequestContext) {
  const robotsResponse = await request.get("/robots.txt");
  expect(robotsResponse.ok()).toBeTruthy();
  const robots = await robotsResponse.text();
  const sitemapIndexPath = robots.match(/^Sitemap:\s+https?:\/\/[^/]+(\/sitemap-index\.xml)$/m)?.[1];
  expect(sitemapIndexPath).toBeTruthy();

  const sitemapIndexResponse = await request.get(sitemapIndexPath ?? "/sitemap-index.xml");
  expect(sitemapIndexResponse.ok()).toBeTruthy();
  const sitemapIndex = await sitemapIndexResponse.text();

  const sitemapPaths = [...sitemapIndex.matchAll(
    /<loc>https?:\/\/[^/]+(\/sitemap\/\d+\.xml|\/sitemap-(?:hubs|works)\.xml)<\/loc>/g,
  )].map(
    (match) => match[1],
  );
  expect(sitemapPaths.length).toBeGreaterThan(0);

  const responses = await Promise.all(sitemapPaths.map((path) => request.get(path)));
  expect(responses.every((response) => response.ok())).toBeTruthy();
  return (await Promise.all(responses.map((response) => response.text()))).join("\n");
}

const criticalRoutes = [
  "/",
  "/wenjing",
  "/hedui",
  "/duidu",
  "/duidu/ebt",
  "/duidu/amituojing",
  "/duidu/jingangjing",
  "/duidu/xinjing",
  "/yanjiu",
  "/gainian",
  "/xue",
  "/xue/dujing",
  "/xue/xuanjing",
  "/xue/meiri",
  "/xue/amituojing",
  "/shufang",
  "/xue/fahuajing",
  "/xue/faju",
  "/xue/jingangjing",
  "/xue/xinjing",
  "/xue/xinjing/jiaoji",
  "/gainian/kong",
  "/gainian/wuchang",
  "/gainian/wuwo",
  "/gainian/wuzhu",
  "/gainian/guanxin",
  "/gainian/yuanqi",
  "/gainian/sidi",
  "/gainian/bazhengdao",
  "/gainian/wuyun",
  "/gainian/ku",
  "/jingzang",
  "/jingzang/fanwen",
  "/jingzang/quanwen",
  "/jingzang/fajujing",
  "/jingzang/fajujing/001-0559a",
  "/jingzang/taisho-t0002",
  "/jingzang/taisho-t0002/001-0150a",
  "/jingzang/taisho-t0152/001-0001a",
  "/jingzang/taisho-t0221/001-0001a",
  "/jingzang/taisho-t0265/001-0197a",
  "/jingzang/taisho-t0273/001-0365c",
  "/jingzang/taisho-t0294/001-0851c",
  "/jingzang/taisho-t0315a/001-0770c",
  "/jingzang/taisho-t0326/001-0042c",
  "/jingzang/taisho-t0364/001-0326c",
  "/jingzang/taisho-t0377/001-0900a",
  "/jingzang/taisho-t0388/001-1107b",
  "/jingzang/taisho-t0417/001-0897c",
  "/jingzang/taisho-t0469/001-0509b",
  "/jingzang/taisho-t0677/001-0711b",
  "/jingzang/taisho-t0686/001-0780a",
  "/jingzang/taisho-t1429/001-1015a",
  "/jingzang/taisho-t1509/001-0057a",
  "/jingzang/taisho-t1564/001-0001a",
  "/jingzang/taisho-t1579/100-0882a",
  "/jingzang/taisho-t1583/001-1013c",
  "/jingzang/dhammapada-pali/001-dhp1-20",
  "/jingzang/wikisource-en-dhp-muller",
  "/jingzang/wikisource-en-dhp-muller/001-c01",
  "/jingzang/gutenberg-en-diamond-gemmell",
  "/jingzang/gutenberg-en-diamond-gemmell/001-c01",
  "/jingzang/gutenberg-en-diamond-gemmell/001-c03-04",
  "/jingzang/gutenberg-en-diamond-gemmell/001-c32",
  "/jingzang/gutenberg-en-lotus-soothill",
  "/jingzang/gutenberg-en-lotus-soothill/001-c01",
  "/jingzang/gutenberg-en-lotus-soothill/001-c28",
  "/jingzang/digha-nikaya-dn1/001-dn1-0001-0120",
  "/jingzang/majjhima-nikaya-mn1/001-mn1-0001-0120",
  "/jingzang/samyutta-nikaya-sn1/001-sn1-1-0001-0020",
  "/jingzang/anguttara-nikaya-an1/001-an1-1-10-0001-0049",
  "/jingzang/khuddaka-nikaya-snp/001-snp1-1-0001-0071",
  "/jingzang/sanskrit-mahavadanasutra/001-sf36-0001-0120",
  "/jingzang/sanskrit-candrasutra/001-sf276-0001-0025",
  "/jingzang/patna-dharmapada/001-pdhp1-13-0001-0034",
  "/jingzang/pali-bhikkhu-patimokkha/001-pli-tv-bu-pm-0001-0120",
  "/jingzang/pali-dhammasangani/001-ds1-1-0001-0092",
  "/jingzang/suttacentral-madhyama-agama-selection/001-ma1-0001-0088",
  "/jingzang/suttacentral-benshi-jing-t0765/001-t765-1-0001-0024",
  "/jingzang/derge-kangyur-d0001",
  "/jingzang/derge-kangyur-d0001/001-0001b",
  "/jingzang/nanchuan-digha-01",
  "/jingzang/nanchuan-digha-01/001-0001a",
  "/jingzang/zhaochen-sanghata-a1504",
  "/jingzang/zhaochen-sanghata-a1504/002-0353b",
  "/jingzang/fangshan-yinguo-benqi",
  "/jingzang/fangshan-yinguo-benqi/001-0476a",
  "/jingzang/fangshan-hengshui-liushu",
  "/jingzang/fangshan-hengshui-liushu/001-0003a",
  "/fugai",
  "/fenmu",
  "/shenjiao",
  "/touming",
];

const sitemapLandingRoutes = [
  "/",
  "/wenjing",
  "/hedui",
  "/duidu",
  "/duidu/ebt",
  "/duidu/amituojing",
  "/duidu/jingangjing",
  "/duidu/xinjing",
  "/yanjiu",
  "/gainian",
  "/xue",
  "/xue/dujing",
  "/xue/xuanjing",
  "/xue/meiri",
  "/xue/amituojing",
  "/shufang",
  "/xue/fahuajing",
  "/xue/faju",
  "/xue/jingangjing",
  "/xue/xinjing",
  "/xue/xinjing/jiaoji",
  "/gainian/kong",
  "/gainian/wuchang",
  "/gainian/wuwo",
  "/gainian/wuzhu",
  "/gainian/guanxin",
  "/gainian/yuanqi",
  "/gainian/sidi",
  "/gainian/bazhengdao",
  "/gainian/wuyun",
  "/gainian/ku",
  "/jingzang",
  "/jingzang/fanwen",
  "/fugai",
  "/fenmu",
  "/shenjiao",
  "/yuanze",
  "/touming",
];

test("站点地图索引提供单一提交入口", async ({ request }) => {
  const response = await request.get("/sitemap-index.xml");
  expect(response.ok()).toBeTruthy();
  expect(response.headers()["content-type"]).toContain("application/xml");
  const sitemapIndex = await response.text();
  const childSitemaps = [...sitemapIndex.matchAll(
    /<loc>https:\/\/www\.foxue\.ai(\/sitemap\/\d+\.xml|\/sitemap-(?:hubs|works)\.xml)<\/loc>/g,
  )].map((match) => match[1]);
  expect(childSitemaps.length).toBeGreaterThan(0);
  expect(new Set(childSitemaps).size).toBe(childSitemaps.length);
  expect(childSitemaps).toContain("/sitemap-hubs.xml");
  expect(childSitemaps).toContain("/sitemap-works.xml");
});

test("站点地图按 Hub、经目和版页模板分层", async ({ request }) => {
  const hubs = await (await request.get("/sitemap-hubs.xml")).text();
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/dujing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/xuanjing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/meiri</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/amituojing</loc>");
  expect(hubs).not.toContain("<loc>https://www.foxue.ai/shufang</loc>");
  expect(hubs).not.toContain("<loc>https://www.foxue.ai/yanjiu</loc>");
  expect(hubs).not.toContain("<loc>https://www.foxue.ai/xue/biji</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/fahuajing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/faju</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/jingangjing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/xinjing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/xue/xinjing/jiaoji</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/hedui</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/duidu</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/duidu/ebt</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/duidu/amituojing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/duidu/jingangjing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/duidu/xinjing</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/gainian</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/gainian/bazhengdao</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/gainian/wuyun</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/gainian/ku</loc>");
  expect(hubs).toContain("<loc>https://www.foxue.ai/jingzang/fanwen</loc>");
  expect(hubs).not.toContain("/jingzang/xinjing/001-0848c");

  const works = await (await request.get("/sitemap-works.xml")).text();
  expect(works).toContain("<loc>https://www.foxue.ai/jingzang/xinjing</loc>");
  expect(works).not.toContain("/jingzang/xinjing/001-0848c");

  const folios = await (await request.get("/sitemap/0.xml")).text();
  expect(folios).not.toContain("<loc>https://www.foxue.ai/jingzang</loc>");
  expect(folios).toContain("<loc>https://www.foxue.ai/jingzang/xinjing/001-0848c</loc>");
  expect(folios).not.toContain("<lastmod>");
});

test("robots.txt 声明单一 sitemap index 入口", async ({ request }) => {
  const response = await request.get("/robots.txt");
  expect(response.ok()).toBeTruthy();

  const robots = await response.text();
  const sitemapEntries = [...robots.matchAll(/^Sitemap:\s+(.+)$/gm)].map((match) => match[1]);

  expect(sitemapEntries).toEqual(["https://www.foxue.ai/sitemap-index.xml"]);
});

test("robots.txt 显式放行国产与国际 AI 爬虫并屏蔽非规范路径", async ({ request }) => {
  const robots = await (await request.get("/robots.txt")).text();
  for (const agent of [
    "GPTBot",
    "Meta-ExternalAgent",
    "Baiduspider",
    "KimiBot",
    "MoonshotBot",
    "QwenBot",
    "YuanbaoBot",
    "Sogou web spider",
  ]) {
    expect(robots).toContain(`User-Agent: ${agent}`);
  }
  for (const path of ["/api/", "/corpus-runtime/", "/jingzang/sousuo"]) {
    expect(robots).toContain(`Disallow: ${path}`);
  }
});

test("本地工具页退出 sitemap 并声明 noindex", async ({ request }) => {
  for (const path of ["/shufang", "/yanjiu"]) {
    const response = await request.get(path);
    expect(response.ok()).toBeTruthy();
    const html = await response.text();
    expect(
      extractHeadValue(html, /<meta[^>]+name="robots"[^>]+content="([^"]+)"/i),
    ).toBe("noindex, follow");
  }
});

test("首页实体图锚定组织与站内检索", async ({ request }) => {
  const html = await (await request.get("/")).text();
  const items = extractJsonLdItems(html);
  const organization = items.find((item) => (item as { "@type"?: string })["@type"] === "Organization") as
    | Record<string, unknown>
    | undefined;
  const website = items.find((item) => (item as { "@type"?: string })["@type"] === "WebSite") as
    | Record<string, unknown>
    | undefined;
  expect(organization).toBeTruthy();
  expect(website).toBeTruthy();
  expect(organization?.sameAs).toContain("https://github.com/weitzu-com/foxue.ai");
  expect(organization?.publishingPrinciples).toBe("https://www.foxue.ai/yuanze");
  expect(organization?.correctionsPolicy).toBe("https://www.foxue.ai/touming");
  expect(JSON.stringify(website?.potentialAction)).toContain("SearchAction");
  expect(JSON.stringify(website?.potentialAction)).toContain("/jingzang/quanwen?q=");
});

test("站点地图入口页使用自引用 canonical", async ({ page }) => {
  for (const path of sitemapLandingRoutes) {
    await page.goto(path);
    const canonical = await page.locator('link[rel="canonical"]').getAttribute("href");
    expect(canonical).not.toBeNull();
    expect(new URL(canonical ?? "").href).toBe(new URL(path, "https://www.foxue.ai").href);
  }
});

test("关键 SEO 页面输出自指 canonical、og:url 与 twitter card", async ({ request }) => {
  const cases = [
    ["/", "https://www.foxue.ai/"],
    ["/wenjing", "https://www.foxue.ai/wenjing"],
    ["/hedui", "https://www.foxue.ai/hedui"],
    ["/duidu/ebt", "https://www.foxue.ai/duidu/ebt"],
    ["/duidu/jingangjing", "https://www.foxue.ai/duidu/jingangjing"],
    ["/duidu/xinjing", "https://www.foxue.ai/duidu/xinjing"],
    ["/yanjiu", "https://www.foxue.ai/yanjiu"],
    ["/shufang", "https://www.foxue.ai/shufang"],
    ["/xue", "https://www.foxue.ai/xue"],
    ["/xue/dujing", "https://www.foxue.ai/xue/dujing"],
    ["/xue/xuanjing", "https://www.foxue.ai/xue/xuanjing"],
    ["/xue/meiri", "https://www.foxue.ai/xue/meiri"],
    ["/xue/amituojing", "https://www.foxue.ai/xue/amituojing"],
    ["/xue/fahuajing", "https://www.foxue.ai/xue/fahuajing"],
    ["/xue/faju", "https://www.foxue.ai/xue/faju"],
    ["/xue/jingangjing", "https://www.foxue.ai/xue/jingangjing"],
    ["/xue/xinjing", "https://www.foxue.ai/xue/xinjing"],
    ["/xue/xinjing/jiaoji", "https://www.foxue.ai/xue/xinjing/jiaoji"],
    ["/gainian", "https://www.foxue.ai/gainian"],
    ["/gainian/kong", "https://www.foxue.ai/gainian/kong"],
    ["/gainian/wuchang", "https://www.foxue.ai/gainian/wuchang"],
    ["/gainian/wuwo", "https://www.foxue.ai/gainian/wuwo"],
    ["/gainian/wuzhu", "https://www.foxue.ai/gainian/wuzhu"],
    ["/gainian/guanxin", "https://www.foxue.ai/gainian/guanxin"],
    ["/gainian/yuanqi", "https://www.foxue.ai/gainian/yuanqi"],
    ["/gainian/sidi", "https://www.foxue.ai/gainian/sidi"],
    ["/gainian/bazhengdao", "https://www.foxue.ai/gainian/bazhengdao"],
    ["/gainian/wuyun", "https://www.foxue.ai/gainian/wuyun"],
    ["/jingzang", "https://www.foxue.ai/jingzang"],
    ["/jingzang/fanwen", "https://www.foxue.ai/jingzang/fanwen"],
    ["/jingzang/quanwen", "https://www.foxue.ai/jingzang/quanwen"],
    ["/jingzang/page/2", "https://www.foxue.ai/jingzang/page/2"],
    ["/jingzang/xinjing", "https://www.foxue.ai/jingzang/xinjing"],
    ["/jingzang/xinjing/001-0848c", "https://www.foxue.ai/jingzang/xinjing/001-0848c"],
    ["/fugai", "https://www.foxue.ai/fugai"],
    ["/fenmu", "https://www.foxue.ai/fenmu"],
    ["/shenjiao", "https://www.foxue.ai/shenjiao"],
    ["/touming", "https://www.foxue.ai/touming"],
    ["/yuanze", "https://www.foxue.ai/yuanze"],
  ] as const;

  for (const [path, canonicalUrl] of cases) {
    const response = await request.get(path);
    expect(response.ok(), `${path} should be reachable`).toBeTruthy();
    const html = await response.text();

    expect(
      normalizeUrl(extractHeadValue(html, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)),
      `${path} should expose self canonical`,
    ).toBe(new URL(canonicalUrl).href);
    expect(
      normalizeUrl(extractHeadValue(html, /<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i)),
      `${path} should expose self og:url`,
    ).toBe(new URL(canonicalUrl).href);
    expect(
      extractHeadValue(html, /<meta[^>]+name="twitter:card"[^>]+content="([^"]+)"/i),
      `${path} should expose twitter card`,
    ).toBe("summary_large_image");
  }
});

test("长经名目录页的 title 受控且保留品牌后缀", async ({ request }) => {
  const response = await request.get("/jingzang/taisho-t1067");
  expect(response.ok()).toBeTruthy();
  const html = await response.text();
  const title = extractHeadValue(html, /<title>([^<]+)<\/title>/i);

  expect(title).not.toBeNull();
  expect(title).toContain("攝無礙大悲心大陀羅尼經");
  expect(title).toMatch(/｜foxue\.ai$/);
  expect(Array.from(title ?? "").length).toBeLessThanOrEqual(60);
});

test("经藏搜索结果页 canonical 回落目录且声明 noindex", async ({ request }) => {
  const response = await request.get("/jingzang/sousuo?q=%E5%BF%83%E7%BB%8F");
  expect(response.ok()).toBeTruthy();
  const html = await response.text();

  expect(
    normalizeUrl(extractHeadValue(html, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)),
  ).toBe("https://www.foxue.ai/jingzang");
  expect(
    extractHeadValue(html, /<meta[^>]+name="robots"[^>]+content="([^"]+)"/i),
  ).toBe("noindex, follow");
  expect(
    normalizeUrl(extractHeadValue(html, /<meta[^>]+property="og:url"[^>]+content="([^"]+)"/i)),
  ).toBe("https://www.foxue.ai/jingzang");
});

test("全文检索页区分书目与正文，并返回稳定原典定位", async ({ page, request }) => {
  const metadataResponse = await request.get("/jingzang/quanwen?q=%E6%87%89%E7%84%A1%E6%89%80%E4%BD%8F%E8%80%8C%E7%94%9F%E5%85%B6%E5%BF%83");
  expect(metadataResponse.ok()).toBeTruthy();
  const metadataHtml = await metadataResponse.text();
  expect(
    normalizeUrl(extractHeadValue(metadataHtml, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)),
  ).toBe("https://www.foxue.ai/jingzang/quanwen");
  expect(
    extractHeadValue(metadataHtml, /<meta[^>]+name="robots"[^>]+content="([^"]+)"/i),
  ).toBe("noindex, follow");

  await page.route("https://canon.foxue.ai/search**", async (route) => {
    const url = new URL(route.request().url());
    expect(url.searchParams.get("q")).toBe("應無所住，而生其心");
    expect(url.searchParams.get("language")).toBe("zh");
    await route.fulfill({
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({
        query: { normalizedCodePoints: 9, language: "zh" },
        release: { searchReleaseId: "search-fixture", corpusReleaseId: "gbcr-fixture" },
        coverage: { expressions: 4190, documents: 265253, indexedDocuments: 265253 },
        counts: { candidateDocuments: 2, inspectedCandidates: 2, results: 1, truncated: false },
        results: [{
          documentId: 7,
          title: "金剛般若波羅蜜經",
          canonRef: "大正藏 T08, no. 235",
          language: "古漢語（繁體）",
          languageCode: "zh",
          folio: { key: "001-0750a", label: "0750a", juan: "001" },
          locator: "T08n0235_p0750a0101",
          href: "https://www.foxue.ai/jingzang/jingangjing/001-0750a#T08n0235_p0750a0101",
          excerpt: {
            before: "菩薩摩訶薩",
            match: "應無所住而生其心",
            after: "不住色生心",
            startsBeforeExcerpt: false,
            continuesAfterExcerpt: true,
          },
        }],
      }),
    });
  });

  await page.goto("/jingzang/quanwen");
  await page.getByRole("searchbox", { name: "输入佛经原文短句" }).fill("應無所住，而生其心");
  await page.getByText("汉文", { exact: true }).click();
  await page.getByRole("button", { name: "查原文" }).click();
  await expect(page.getByRole("heading", { level: 3, name: "金剛般若波羅蜜經" })).toBeVisible();
  await expect(page.locator("mark")).toHaveText("應無所住而生其心");
  await expect(page.getByRole("link", { name: /打开原典定位/ })).toHaveAttribute(
    "href",
    "https://www.foxue.ai/jingzang/jingangjing/001-0750a#T08n0235_p0750a0101",
  );
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
    page.viewportSize()?.width ?? 0,
  );
});

test("全文检索可按发行游标继续核验并累积稳定结果", async ({ page }) => {
  const requestedCursors: Array<string | null> = [];

  await page.route("https://canon.foxue.ai/search**", async (route) => {
    const url = new URL(route.request().url());
    const cursor = url.searchParams.get("cursor");
    requestedCursors.push(cursor);
    const secondPage = cursor === "fixture-cursor-1";
    await route.fulfill({
      contentType: "application/json; charset=utf-8",
      body: JSON.stringify({
        query: { normalizedCodePoints: 4, language: "zh" },
        release: { searchReleaseId: "search-fixture", corpusReleaseId: "gbcr-fixture" },
        coverage: { expressions: 4190, documents: 265253, indexedDocuments: 265246 },
        counts: {
          candidateDocuments: 2,
          candidateOffset: secondPage ? 1 : 0,
          inspectedCandidates: 1,
          nextCandidateOffset: secondPage ? 2 : 1,
          remainingCandidateDocuments: secondPage ? 0 : 1,
          results: 1,
          truncated: !secondPage,
        },
        nextCursor: secondPage ? undefined : "fixture-cursor-1",
        results: [{
          documentId: secondPage ? 12 : 11,
          title: secondPage ? "長阿含經" : "金剛般若波羅蜜經",
          canonRef: secondPage ? "大正藏 T01, no. 1" : "大正藏 T08, no. 235",
          language: "古漢語（繁體）",
          languageCode: "zh",
          folio: secondPage
            ? { key: "001-0001b", label: "0001b", juan: "001" }
            : { key: "001-0748c", label: "0748c", juan: "001" },
          locator: secondPage ? "T0001.001.0001b01" : "T0235.001.0748c20",
          href: secondPage
            ? "https://www.foxue.ai/jingzang/changahanjing/001-0001b#T0001.001.0001b01"
            : "https://www.foxue.ai/jingzang/jingangjing/001-0748c#T0235.001.0748c20",
          excerpt: {
            before: secondPage ? "佛告諸比丘" : "法會因由分第一",
            match: "如是我聞",
            after: secondPage ? "一時佛在舍衛國" : "一時佛在舍衛國",
            startsBeforeExcerpt: false,
            continuesAfterExcerpt: true,
          },
        }],
      }),
    });
  });

  await page.goto("/jingzang/quanwen");
  await page.getByRole("searchbox", { name: "输入佛经原文短句" }).fill("如是我聞");
  await page.getByText("汉文", { exact: true }).click();
  await page.getByRole("button", { name: "查原文" }).click();

  await expect(page.getByRole("heading", { level: 3, name: "金剛般若波羅蜜經" })).toBeVisible();
  await expect(page.getByText(/已核验 1 \/ 2 个候选版页/)).toBeVisible();
  const continueButton = page.getByRole("button", { name: "继续核验下一批" });
  await expect(continueButton).toHaveAttribute("data-analytics-content-id", "search-fixture");
  await continueButton.click();

  await expect(page.getByRole("heading", { level: 3, name: "長阿含經" })).toBeVisible();
  await expect(page.getByRole("link", { name: /打开原典定位/ })).toHaveCount(2);
  await expect(page.getByText(/已核验 2 \/ 2 个候选版页/)).toBeVisible();
  await expect(page.getByRole("button", { name: "继续核验下一批" })).toHaveCount(0);
  expect(requestedCursors).toEqual([null, "fixture-cursor-1"]);
  const finalUrl = new URL(page.url());
  expect(finalUrl.searchParams.get("q")).toBe("如是我聞");
  expect(finalUrl.searchParams.get("cursor")).toBeNull();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("全文检索忽略被后续查询取代的旧响应", async ({ page }) => {
  const firstQuery = "應無所住而生其心";
  const latestQuery = "色即是空空即是色";

  await page.route("https://canon.foxue.ai/search**", async (route) => {
    const query = new URL(route.request().url()).searchParams.get("q") ?? "";
    await new Promise((resolve) => setTimeout(resolve, query === firstQuery ? 220 : 10));
    try {
      await route.fulfill({
        contentType: "application/json; charset=utf-8",
        body: JSON.stringify({
          query: { normalizedCodePoints: Array.from(query).length, language: "all" },
          release: { searchReleaseId: "search-fixture", corpusReleaseId: "gbcr-fixture" },
          coverage: { expressions: 4190, documents: 265253, indexedDocuments: 265246 },
          counts: { candidateDocuments: 1, inspectedCandidates: 1, results: 1, truncated: false },
          results: [{
            documentId: query === firstQuery ? 7 : 8,
            title: query === firstQuery ? "较慢的旧结果" : "最后一次查询结果",
            canonRef: "并发测试见证",
            language: "古漢語（繁體）",
            languageCode: "zh",
            folio: { key: "001-test", label: "测试页", juan: "001" },
            locator: "fixture-line",
            href: "https://www.foxue.ai/jingzang/xinjing/001-0848c#fixture-line",
            excerpt: {
              before: "",
              match: query,
              after: "",
              startsBeforeExcerpt: false,
              continuesAfterExcerpt: false,
            },
          }],
        }),
      });
    } catch (error) {
      if (query !== firstQuery) throw error;
    }
  });

  await page.goto("/jingzang/quanwen");
  await page.getByRole("button", { name: firstQuery, exact: true }).click();
  await page.getByRole("button", { name: latestQuery, exact: true }).click();

  await expect(page.getByRole("heading", { level: 3, name: "最后一次查询结果" })).toBeVisible();
  await page.waitForTimeout(300);
  await expect(page.getByRole("heading", { level: 3, name: "较慢的旧结果" })).toHaveCount(0);
  await expect(page.locator("mark")).toHaveText(latestQuery);
  expect(new URL(page.url()).searchParams.get("q")).toBe(latestQuery);
});

test("llms 文本使用 www 主域并反映真实页面职责", async ({ request }) => {
  const [llmsResponse, fullResponse] = await Promise.all([
    request.get("/llms.txt"),
    request.get("/llms-full.txt"),
  ]);
  expect(llmsResponse.ok()).toBeTruthy();
  expect(fullResponse.ok()).toBeTruthy();

  const [llms, full] = await Promise.all([llmsResponse.text(), fullResponse.text()]);

  for (const body of [llms, full]) {
    expect(body).toContain("https://www.foxue.ai/");
    expect(body).not.toContain("https://foxue.ai/");
  }

  expect(llms).toContain("AI 问经与原典出处对照");
  expect(llms).toContain("https://www.foxue.ai/hedui");
  expect(llms).toContain("近似转述与当前证据不足");
  expect(llms).toContain("全球佛经作品分母治理");
  expect(llms).toContain("汉巴作品关系双人复核队列");
  expect(llms).toContain("https://www.foxue.ai/xue");
  expect(llms).toContain("https://www.foxue.ai/xue/dujing");
  expect(llms).toContain("https://www.foxue.ai/xue/xinjing/jiaoji");
  expect(llms).toContain("https://www.foxue.ai/xue/xuanjing");
  expect(llms).toContain("https://www.foxue.ai/shufang");
  expect(llms).toContain("本地私密佛经书房");
  expect(llms).toContain("每日可核验原典");
  expect(full).toContain("| /shufang | 书房 |");
  expect(full).toContain("| /xue | 研读 |");
  expect(full).toContain("| /xue/dujing | 佛经证据读法 |");
  expect(full).toContain("| /xue/xinjing/jiaoji | 心经校记与异读 |");
  expect(full).toContain("| /xue/xuanjing | 佛经入门选经 |");
  expect(full).toContain("/gainian/wuchang");
  expect(full).toContain("/gainian/wuwo");
  expect(full).toContain("/gainian/yuanqi");
  expect(full).toContain("/gainian/sidi");
  expect(full).toContain("/gainian/bazhengdao");
  expect(full).toContain("/gainian/wuyun");
  expect(full).toContain("/gainian/ku");
  expect(full).toContain("| /duidu | 对读 |");
  expect(full).toContain("| /duidu/ebt | 汉巴 EBT 证据书案 |");
  expect(full).toContain("| /jingzang/fanwen | 梵文原典门 |");
  expect(full).toContain("DSBC 的 486 条罗马字目录记录只计作候选目录");
  expect(full).toContain("免费访问不等于允许复制");
  expect(full).toContain("/duidu/jingangjing");
  expect(full).toContain("/duidu/xinjing");
  expect(full).toContain("/sitemap-index.xml");
  expect(full).toContain("当前登记");
});

test("ai.txt 公布 canonical 主域与 AI 使用边界", async ({ request }) => {
  const response = await request.get("/ai.txt");
  expect(response.ok()).toBeTruthy();
  const body = await response.text();

  expect(body).toContain("Canonical site: https://www.foxue.ai");
  expect(body).not.toContain("https://foxue.ai");
  expect(body).toContain("Allowed:");
  expect(body).toContain("Not granted by this file:");
  expect(body).toContain("Disallowed:");
  expect(body).toContain("Trust principles: https://www.foxue.ai/yuanze");
  expect(body).toContain("Transparency and known limits: https://www.foxue.ai/touming");
  expect(body).toContain("Blanket permission to use foxue.ai content in AI training datasets or model fine-tuning.");
  expect(body).toContain("source-level rights");
  expect(body).not.toContain("Use in AI training datasets for preserving and improving access to Buddhist textual heritage.");
});

test("关键 SEO 页面输出页面级 JSON-LD", async ({ request }) => {
  const cases = [
    {
      path: "/",
      required: [["https://www.foxue.ai/#page", "WebPage"]],
    },
    {
      path: "/wenjing",
      required: [
        ["https://www.foxue.ai/wenjing#page", "WebPage"],
        ["https://www.foxue.ai/wenjing#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/hedui",
      required: [
        ["https://www.foxue.ai/hedui#page", "WebPage"],
        ["https://www.foxue.ai/hedui#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/duidu",
      required: [
        ["https://www.foxue.ai/duidu#page", "CollectionPage"],
        ["https://www.foxue.ai/duidu#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/duidu#dossiers", "ItemList"],
      ],
    },
    {
      path: "/duidu/ebt",
      required: [
        ["https://www.foxue.ai/duidu/ebt#page", "CollectionPage"],
        ["https://www.foxue.ai/duidu/ebt#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/duidu/ebt#cases", "ItemList"],
      ],
    },
    {
      path: "/duidu/amituojing",
      required: [
        ["https://www.foxue.ai/duidu/amituojing#page", "CollectionPage"],
        ["https://www.foxue.ai/duidu/amituojing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/duidu/amituojing#expressions", "ItemList"],
        ["https://www.foxue.ai/duidu/amituojing#loci", "ItemList"],
      ],
    },
    {
      path: "/duidu/jingangjing",
      required: [
        ["https://www.foxue.ai/duidu/jingangjing#page", "CollectionPage"],
        ["https://www.foxue.ai/duidu/jingangjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/duidu/jingangjing#expressions", "ItemList"],
        ["https://www.foxue.ai/duidu/jingangjing#loci", "ItemList"],
      ],
    },
    {
      path: "/duidu/xinjing",
      required: [
        ["https://www.foxue.ai/duidu/xinjing#page", "CollectionPage"],
        ["https://www.foxue.ai/duidu/xinjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/duidu/xinjing#expressions", "ItemList"],
      ],
    },
    {
      path: "/xue",
      required: [
        ["https://www.foxue.ai/xue#page", "CollectionPage"],
        ["https://www.foxue.ai/xue#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/xue/dujing",
      required: [
        ["https://www.foxue.ai/xue/dujing#page", "WebPage"],
        ["https://www.foxue.ai/xue/dujing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/dujing#method", "LearningResource"],
        ["https://www.foxue.ai/xue/dujing#steps", "HowTo"],
        ["https://www.foxue.ai/xue/dujing#questions", "FAQPage"],
      ],
    },
    {
      path: "/xue/xuanjing",
      required: [
        ["https://www.foxue.ai/xue/xuanjing#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/xuanjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/xuanjing#routes", "ItemList"],
        ["https://www.foxue.ai/xue/xuanjing#questions", "FAQPage"],
      ],
    },
    {
      path: "/xue/meiri",
      required: [
        ["https://www.foxue.ai/xue/meiri#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/meiri#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/meiri#passages", "ItemList"],
      ],
    },
    {
      path: "/xue/fahuajing",
      required: [
        ["https://www.foxue.ai/xue/fahuajing#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/fahuajing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/fahuajing#learning-resource", "LearningResource"],
      ],
    },
    {
      path: "/xue/faju",
      required: [
        ["https://www.foxue.ai/xue/faju#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/faju#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/faju#source-dossier", "LearningResource"],
      ],
    },
    {
      path: "/xue/xinjing",
      required: [
        ["https://www.foxue.ai/xue/xinjing#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/xinjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/xinjing#learning-resource", "LearningResource"],
      ],
    },
    {
      path: "/xue/xinjing/jiaoji",
      required: [
        ["https://www.foxue.ai/xue/xinjing/jiaoji#page", "WebPage"],
        ["https://www.foxue.ai/xue/xinjing/jiaoji#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/xinjing/jiaoji#apparatus", "LearningResource"],
        ["https://www.foxue.ai/xue/xinjing/jiaoji#variants", "ItemList"],
        ["https://www.foxue.ai/xue/xinjing/jiaoji#questions", "FAQPage"],
      ],
    },
    {
      path: "/xue/jingangjing",
      required: [
        ["https://www.foxue.ai/xue/jingangjing#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/jingangjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/jingangjing#learning-resource", "LearningResource"],
      ],
    },
    {
      path: "/xue/amituojing",
      required: [
        ["https://www.foxue.ai/xue/amituojing#page", "CollectionPage"],
        ["https://www.foxue.ai/xue/amituojing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/xue/amituojing#learning-resource", "LearningResource"],
      ],
    },
    {
      path: "/gainian",
      required: [
        ["https://www.foxue.ai/gainian#page", "CollectionPage"],
        ["https://www.foxue.ai/gainian#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/gainian#list", "ItemList"],
      ],
    },
    {
      path: "/gainian/kong",
      required: [
        ["https://www.foxue.ai/gainian/kong#page", "WebPage"],
        ["https://www.foxue.ai/gainian/kong#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/kong#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/wuchang",
      required: [
        ["https://www.foxue.ai/gainian/wuchang#page", "WebPage"],
        ["https://www.foxue.ai/gainian/wuchang#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/wuchang#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/wuwo",
      required: [
        ["https://www.foxue.ai/gainian/wuwo#page", "WebPage"],
        ["https://www.foxue.ai/gainian/wuwo#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/wuwo#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/wuzhu",
      required: [
        ["https://www.foxue.ai/gainian/wuzhu#page", "WebPage"],
        ["https://www.foxue.ai/gainian/wuzhu#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/wuzhu#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/guanxin",
      required: [
        ["https://www.foxue.ai/gainian/guanxin#page", "WebPage"],
        ["https://www.foxue.ai/gainian/guanxin#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/guanxin#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/yuanqi",
      required: [
        ["https://www.foxue.ai/gainian/yuanqi#page", "WebPage"],
        ["https://www.foxue.ai/gainian/yuanqi#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/yuanqi#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/sidi",
      required: [
        ["https://www.foxue.ai/gainian/sidi#page", "WebPage"],
        ["https://www.foxue.ai/gainian/sidi#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/sidi#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/bazhengdao",
      required: [
        ["https://www.foxue.ai/gainian/bazhengdao#page", "WebPage"],
        ["https://www.foxue.ai/gainian/bazhengdao#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/bazhengdao#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/wuyun",
      required: [
        ["https://www.foxue.ai/gainian/wuyun#page", "WebPage"],
        ["https://www.foxue.ai/gainian/wuyun#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/wuyun#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/gainian/ku",
      required: [
        ["https://www.foxue.ai/gainian/ku#page", "WebPage"],
        ["https://www.foxue.ai/gainian/ku#term", "DefinedTerm"],
        ["https://www.foxue.ai/gainian/ku#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/jingzang",
      required: [
        ["https://www.foxue.ai/jingzang#page", "CollectionPage"],
        ["https://www.foxue.ai/jingzang#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/jingzang/fanwen",
      required: [
        ["https://www.foxue.ai/jingzang/fanwen#page", "CollectionPage"],
        ["https://www.foxue.ai/jingzang/fanwen#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/jingzang/fanwen#readable-works", "ItemList"],
        ["https://www.foxue.ai/jingzang/fanwen#source-snapshot", "Dataset"],
      ],
    },
    {
      path: "/yanjiu",
      required: [
        ["https://www.foxue.ai/yanjiu#page", "WebPage"],
        ["https://www.foxue.ai/yanjiu#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/jingzang/page/2",
      required: [
        ["https://www.foxue.ai/jingzang/page/2#page", "CollectionPage"],
        ["https://www.foxue.ai/jingzang/page/2#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/jingzang/xinjing",
      required: [
        ["https://www.foxue.ai/jingzang/xinjing#page", "CollectionPage"],
        ["https://www.foxue.ai/jingzang/xinjing#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/jingzang/xinjing#work", "CreativeWork"],
      ],
    },
    {
      path: "/jingzang/xinjing/001-0848c",
      required: [
        ["https://www.foxue.ai/jingzang/xinjing/001-0848c#page", "WebPage"],
        ["https://www.foxue.ai/jingzang/xinjing/001-0848c#breadcrumb", "BreadcrumbList"],
        ["https://www.foxue.ai/jingzang/xinjing/001-0848c#folio", "DigitalDocument"],
      ],
    },
    {
      path: "/fugai",
      required: [
        ["https://www.foxue.ai/fugai#page", "CollectionPage"],
        ["https://www.foxue.ai/fugai#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/fenmu",
      required: [
        ["https://www.foxue.ai/fenmu#page", "CollectionPage"],
        ["https://www.foxue.ai/fenmu#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/shenjiao",
      required: [
        ["https://www.foxue.ai/shenjiao#page", "CollectionPage"],
        ["https://www.foxue.ai/shenjiao#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/touming",
      required: [
        ["https://www.foxue.ai/touming#page", "AboutPage"],
        ["https://www.foxue.ai/touming#breadcrumb", "BreadcrumbList"],
      ],
    },
    {
      path: "/yuanze",
      required: [
        ["https://www.foxue.ai/yuanze#page", "AboutPage"],
        ["https://www.foxue.ai/yuanze#breadcrumb", "BreadcrumbList"],
      ],
    },
  ] as const;

  for (const { path, required } of cases) {
    const response = await request.get(path);
    expect(response.ok(), `${path} should be reachable`).toBeTruthy();
    const html = await response.text();
    const items = extractJsonLdItems(html) as Array<Record<string, unknown>>;

    for (const [id, type] of required) {
      expect(
        items.some((item) => item["@id"] === id && item["@type"] === type),
        `${path} should include ${type} ${id}`,
      ).toBeTruthy();
    }

    if (path === "/duidu") {
      const dossiers = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu#dossiers",
      );
      expect(dossiers?.numberOfItems).toBe(4);
      expect(dossiers?.itemListElement).toHaveLength(4);
    }

    if (path === "/duidu/ebt") {
      const evidenceCases = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/ebt#cases",
      );
      expect(evidenceCases?.numberOfItems).toBe(3);
      expect(evidenceCases?.itemListElement).toHaveLength(3);
    }

    if (path === "/jingzang/fanwen") {
      const readableWorks = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/jingzang/fanwen#readable-works",
      );
      const sourceSnapshot = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/jingzang/fanwen#source-snapshot",
      );
      expect(readableWorks?.numberOfItems).toBe(3);
      expect(readableWorks?.itemListElement).toHaveLength(3);
      expect(sourceSnapshot?.variableMeasured).toContain("1909 个稳定段");
      expect(sourceSnapshot?.variableMeasured).toContain("486 条 DSBC 目录候选");
      expect(sourceSnapshot?.variableMeasured).toContain("417 个 GRETIL 文件候选");
    }

    if (path === "/duidu/xinjing") {
      const expressions = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/xinjing#expressions",
      );
      expect(expressions?.numberOfItems).toBe(7);
      expect(expressions?.itemListElement).toHaveLength(7);
    }

    if (path === "/duidu/jingangjing") {
      const expressions = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/jingangjing#expressions",
      );
      const loci = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/jingangjing#loci",
      );
      expect(expressions?.numberOfItems).toBe(7);
      expect(expressions?.itemListElement).toHaveLength(7);
      expect(loci?.numberOfItems).toBe(7);
      expect(loci?.itemListElement).toHaveLength(7);
    }

    if (path === "/duidu/amituojing") {
      const expressions = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/amituojing#expressions",
      );
      const loci = items.find(
        (item) => item["@id"] === "https://www.foxue.ai/duidu/amituojing#loci",
      );
      expect(expressions?.numberOfItems).toBe(2);
      expect(expressions?.itemListElement).toHaveLength(2);
      expect(loci?.numberOfItems).toBe(7);
      expect(loci?.itemListElement).toHaveLength(7);
    }
  }
});

test("对读书案让三类读者进入四份受控卷宗且守住比较边界", async ({ page }) => {
  await page.goto("/duidu");

  await expect(page.getByRole("heading", { level: 1, name: /并读.*不是把差异.*磨成同一句/ }))
    .toBeVisible();
  await expect(page.locator("[data-comparison-dossier]")).toHaveCount(4);
  await expect(page.getByText("佛教徒 · 从修学进入", { exact: true })).toBeVisible();
  await expect(page.getByText("佛学爱好者 · 从问题进入", { exact: true })).toBeVisible();
  await expect(page.getByText("研究者 · 从证据进入", { exact: true })).toBeVisible();
  await expect(page.getByText("自动逐句对齐：0", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /打开七译全文/ })).toHaveAttribute("href", "/duidu/xinjing");
  await expect(page.getByRole("link", { name: /从第一问开始/ })).toHaveAttribute("href", "/duidu/jingangjing");
  await expect(page.getByRole("link", { name: /打开双译七关/ })).toHaveAttribute("href", "/duidu/amituojing");
  await expect(page.getByRole("link", { name: /打开三份 EBT 书案/ })).toHaveAttribute("href", "/duidu/ebt");
  await expect(page.locator('header a[href="/duidu"]').first()).toHaveAttribute("href", "/duidu");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", "https://www.foxue.ai/duidu");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/jingzang/amituojing");
  const navigator = page.locator("[data-work-expression-navigator]");
  await navigator.locator("summary").click();
  await expect(navigator.getByRole("link", { name: "双译七关口对读" }))
    .toHaveAttribute("href", "/duidu/amituojing");
});

test("汉巴 EBT 书案开放原文、反证与零裁决状态", async ({ page }) => {
  await page.goto("/duidu/ebt");

  await expect(page.getByRole("heading", { level: 1, name: /相似.*先不是相同/ })).toBeVisible();
  await expect(page.locator("[data-ebt-case]")).toHaveCount(3);
  await expect(page.getByText("5,161", { exact: true })).toBeVisible();
  await expect(page.getByText("P0 证据包", { exact: true })).toBeVisible();
  await expect(page.getByText("已裁决", { exact: true })).toBeVisible();
  await expect(page.getByText("0 / 2 真人复核", { exact: true })).toHaveCount(3);
  await expect(page.getByText(/EA 50\.8 开头与 MN 21/)).toBeVisible();
  await expect(page.getByText(/后段的邪见、纠正与蛇喻却更接近 MN 22/)).toBeVisible();
  await expect(page.getByRole("link", { name: /从首行读汉译/ }).first())
    .toHaveAttribute("href", "/jingzang/zaahanjing#T0099.001.0001a06");
  await expect(page.locator('link[rel="canonical"]'))
    .toHaveAttribute("href", "https://www.foxue.ai/duidu/ebt");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/jingzang/majjhima-nikaya-mn21");
  await expect(page.getByRole("link", { name: "进入汉巴 EBT 证据书案" }))
    .toHaveAttribute("href", "/duidu/ebt");
});

test("梵文原典门让三类读者直达全文并隔离未获许可候选", async ({ page }) => {
  await page.goto("/jingzang/fanwen");

  await expect(page.getByRole("heading", { level: 1, name: /梵文.*不是装饰/ })).toBeVisible();
  await expect(page.locator("[data-sanskrit-dossier]")).toHaveCount(3);
  await expect(page.getByText("佛教徒", { exact: true })).toBeVisible();
  await expect(page.getByText("佛学爱好者", { exact: true })).toBeVisible();
  await expect(page.getByText("研究者", { exact: true })).toBeVisible();
  await expect(page.getByText("1,909", { exact: true })).toBeVisible();
  await expect(page.getByText("486", { exact: true })).toBeVisible();
  await expect(page.getByText("417", { exact: true })).toBeVisible();
  await expect(page.getByText("当前获准再发布 0 个，因此全部保持元数据、哈希与外链状态。", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /从 sf36:0.1 开始读/ }))
    .toHaveAttribute("href", "/jingzang/sanskrit-mahavadanasutra/001-sf36-0001-0120#sf36:0.1");
  await expect(page.getByRole("link", { name: /从 sf276:0.1 开始读/ }))
    .toHaveAttribute("href", "/jingzang/sanskrit-candrasutra/001-sf276-0001-0025#sf276:0.1");
  await expect(page.getByRole("link", { name: /从 pdhp1:0.0 开始读/ }))
    .toHaveAttribute("href", "/jingzang/patna-dharmapada/001-pdhp1-13-0001-0034#pdhp1:0.0");
  await expect(page.getByRole("link", { name: /查看 DSBC 用途政策/ }))
    .toHaveAttribute("href", "https://www.dsbcproject.org/pages/usage-policy");
  await expect(page.locator('link[rel="canonical"]'))
    .toHaveAttribute("href", "https://www.foxue.ai/jingzang/fanwen");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("首页核心任务可见且没有水平溢出", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { level: 1, name: /从问题.*回到原典/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "回到原典" })).toBeVisible();
  await expect(page.getByText("每条主张可追溯")).toBeVisible();
  await expect(page.getByRole("tab", { name: "做研究" })).toBeInViewport({ ratio: 1 });
  await expect(page.getByRole("link", { name: /找到第一条路径/ }))
    .toHaveAttribute("href", "/xue/xuanjing");

  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);
});

test("全站导航按读者任务收束且移动端常用入口始终可达", async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/gainian");

  const desktopNavigation = page.getByRole("navigation", { name: "主要导航" });
  await expect(desktopNavigation).toBeVisible();
  for (const [label, href] of [
    ["问经", "/wenjing"],
    ["经藏", "/jingzang"],
    ["探索", "/gainian"],
    ["对读", "/duidu"],
    ["研读", "/xue"],
    ["书房", "/shufang"],
    ["全文检索", "/jingzang/quanwen"],
  ]) {
    await expect(desktopNavigation.getByRole("link", { name: label, exact: true }))
      .toHaveAttribute("href", href);
  }

  const more = desktopNavigation.locator(".desktop-nav__more");
  await more.locator("summary").click();
  const moreEntries = more.getByRole("group", { name: "更多入口" });
  await expect(moreEntries).toBeVisible();
  await expect(moreEntries.getByRole("link", { name: "核对说法" })).toHaveAttribute("href", "/hedui");
  await expect(moreEntries.getByRole("link", { name: "研究", exact: true })).toHaveAttribute("href", "/yanjiu");
  await expect(moreEntries.getByRole("link", { name: "原则", exact: true })).toHaveAttribute("href", "/yuanze");
  await expect(moreEntries.getByRole("link", { name: "透明", exact: true })).toHaveAttribute("href", "/touming");
  await moreEntries.getByRole("link", { name: "核对说法" }).click();
  await expect(page).toHaveURL(/\/hedui$/);
  await expect(more).not.toHaveAttribute("open", "");

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/shufang");

  const taskNavigation = page.getByRole("navigation", { name: "移动端常用任务" });
  await expect(taskNavigation).toBeVisible();
  await expect(taskNavigation.getByRole("link")).toHaveCount(4);
  await expect(taskNavigation.getByRole("link", { name: "书房", exact: true }))
    .toHaveAttribute("aria-current", "page");
  await expect(taskNavigation.getByRole("link", { name: "首页", exact: true })).toHaveAttribute("href", "/");
  await expect(taskNavigation.getByRole("link", { name: "搜索", exact: true }))
    .toHaveAttribute("href", "/jingzang/quanwen");
  await expect(taskNavigation.getByRole("link", { name: "问经", exact: true })).toHaveAttribute("href", "/wenjing");

  const layout = await page.evaluate(() => {
    const navigation = document.querySelector<HTMLElement>("[data-mobile-task-nav]");
    const rect = navigation?.getBoundingClientRect();
    return {
      bodyPaddingBottom: Number.parseFloat(getComputedStyle(document.body).paddingBottom),
      navigationHeight: rect?.height ?? 0,
      navigationBottom: rect?.bottom ?? 0,
      viewportHeight: window.innerHeight,
      scrollWidth: document.documentElement.scrollWidth,
    };
  });
  expect(layout.bodyPaddingBottom).toBeGreaterThanOrEqual(layout.navigationHeight - 1);
  expect(layout.navigationBottom).toBeCloseTo(layout.viewportHeight, 0);
  expect(layout.scrollWidth).toBeLessThanOrEqual(390);

  await taskNavigation.getByRole("link", { name: "搜索", exact: true }).click();
  await expect(page).toHaveURL(/\/jingzang\/quanwen$/);
  await expect(taskNavigation.getByRole("link", { name: "搜索", exact: true }))
    .toHaveAttribute("aria-current", "page");

  const allNavigation = page.locator(".mobile-nav");
  await allNavigation.locator("summary").click();
  const allNavigationLinks = allNavigation.getByRole("navigation", { name: "全部导航" });
  await expect(allNavigationLinks.getByRole("link", { name: "探索", exact: true })).toHaveAttribute("href", "/gainian");
  await expect(allNavigationLinks.getByRole("link", { name: "研究", exact: true })).toHaveAttribute("href", "/yanjiu");
  await allNavigationLinks.getByRole("link", { name: "探索", exact: true }).click();
  await expect(page).toHaveURL(/\/gainian$/);
  await expect(allNavigation).not.toHaveAttribute("open", "");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test(researchWorkspaceAnalyticsTestTitle, async ({ page }) => {
  const savedPassage = {
    id: "folio:research-evidence-test",
    slug: "xinjing",
    folioKey: "001-0848c",
    workTitle: "《般若波罗蜜多心经》",
    passageLabel: "大正藏版页 0848c · 1 个稳定行段",
    locator: "T0251.001.0848c07",
    quote: "色不異空，空不異色；色即是空，空即是色。",
    quoteLang: "zh-Hant",
    sourceHref: "/jingzang/xinjing/001-0848c#T0251.001.0848c07",
    segmentIds: ["T0251.001.0848c07"],
    savedAt: "2026-09-14T08:00:00.000Z",
  };
  await page.addInitScript((passage) => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
    window.localStorage.setItem("foxue:saved-passages:v1", JSON.stringify({
      version: 1,
      passages: [passage],
    }));
  }, savedPassage);

  await page.goto("/");
  await page.getByRole("tab", { name: "做研究" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("《心经》如何说明色与空的关系？");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL("/yanjiu");

  const question = page.getByLabel(/^01 · 研究问题/);
  await expect(question).toHaveValue("《心经》如何说明色与空的关系？");
  await page.getByLabel(/^02 · 来源范围与排除条件/).fill("先核对玄奘译 T0251；暂不把现代讲解当作原典证据。");
  await page.getByLabel(/^03 · 暂定结论/).fill("色与空在此处被表述为不异，而非简单等同于虚无。");
  await page.getByLabel("《般若波罗蜜多心经》 T0251.001.0848c07 与研究主张的关系").selectOption("supports");
  await page.getByLabel("《般若波罗蜜多心经》 T0251.001.0848c07 证据关系说明").fill(
    "原句直接支持‘不异’这一表述，但单一译本不能证明所有传统措辞一致。",
  );

  await expect(page.getByText("4 / 4 步已有材料", { exact: true })).toBeVisible();
  await expect(page.getByText("每条原典都已说明与主张的关系")).toHaveAttribute("data-complete", "true");
  const stored = await page.evaluate(() => JSON.parse(
    window.localStorage.getItem("foxue:research-workspace:v1") ?? "{}",
  ));
  expect(stored.workspace).toMatchObject({
    question: "《心经》如何说明色与空的关系？",
    scope: "先核对玄奘译 T0251；暂不把现代讲解当作原典证据。",
    assessments: [{
      passageId: "folio:research-evidence-test",
      status: "supports",
      reasoning: "原句直接支持‘不异’这一表述，但单一译本不能证明所有传统措辞一致。",
    }],
  });
  expect(await page.evaluate(() => window.sessionStorage.getItem("foxue:question-mode"))).toBeNull();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "导出研究报告" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^foxue-ai-research-evidence-\d{4}-\d{2}-\d{2}\.md$/);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const markdown = await readFile(downloadPath ?? "", "utf8");
  expect(markdown).toContain("# foxue.ai 研究证据报告");
  expect(markdown).toContain("## 主张—证据矩阵");
  expect(markdown).toContain("《心经》如何说明色与空的关系？");
  expect(markdown).toContain("T0251.001.0848c07");
  expect(markdown).toContain("| 1 | 支持 |");

  const analyticsCalls = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]",
  ));
  expect(analyticsCalls.some((call: unknown[]) => call[1] === "research_evidence_assessed")).toBe(true);
  expect(analyticsCalls.some((call: unknown[]) => call[1] === "research_report_exported")).toBe(true);
  expect(JSON.stringify(analyticsCalls)).not.toContain("《心经》如何说明色与空的关系？");
  expect(JSON.stringify(analyticsCalls)).not.toContain(savedPassage.quote);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("首页今日原典把静读、理解与核对落在同一稳定引文", async ({ page, request }) => {
  const response = await request.get("/");
  const html = await response.text();
  expect(html).toContain("今日原典");
  expect(html).toMatch(/T0\d{3}\.\d{3}\.\d{4}[abc]\d{2}/);
  expect(html).toContain("浏览全部 30 段");

  await page.goto("/");
  const daily = page.getByRole("complementary", { name: "今日原典" });
  await expect(daily).toBeVisible();
  await expect(daily.getByText(/\/ 30/)).toBeVisible();
  await expect(daily.getByRole("link", { name: "浏览全部 30 段" }))
    .toHaveAttribute("href", "/xue/meiri");
  await expect(daily.getByRole("tab", { name: "静读" })).toHaveAttribute("aria-selected", "true");
  await expect(daily.getByText("练习不是经文，也不代替师承。")).toBeVisible();

  await daily.getByRole("tab", { name: "静读" }).press("ArrowRight");
  await expect(daily.getByRole("tab", { name: "理解" })).toBeFocused();
  await expect(daily.getByRole("tab", { name: "理解" })).toHaveAttribute("aria-selected", "true");
  await expect(daily.getByText("理解提示 · 编辑说明")).toBeVisible();
  await expect(daily.getByText("编辑辅助层不是经典原文。")).toBeVisible();

  await daily.getByRole("tab", { name: "核对" }).click();
  await expect(daily.getByText("原典核对 · 版本边界")).toBeVisible();
  await expect(daily.locator("code")).toContainText(/^T0\d{3}\.\d{3}\.\d{4}[abc]\d{2}/);
  await expect(daily.getByRole("link", { name: "打开原典" })).toHaveAttribute(
    "href",
    /\/jingzang\/.+#T0\d{3}\.\d{3}\.\d{4}[abc]\d{2}$/,
  );

  const firstLocator = await daily.locator("code").textContent();
  await daily.getByRole("button", { name: "查看下一段原典" }).click();
  await expect.poll(() => daily.locator("code").textContent()).not.toBe(firstLocator);
  await expect(daily.getByText("原文、编辑提示与核对说明分层呈现。")).toBeVisible();
});

test("每日原典以三种读法组织三十段可核验引文", async ({ page, request }) => {
  const response = await request.get("/xue/meiri");
  expect(response.ok()).toBeTruthy();
  const html = await response.text();
  expect(html).toContain("每日佛经原典｜30段静读、理解与核对");
  expect(html).toContain("T0099.015.0104b16–18");
  expect(html).toContain("T0366.001.0347b10–13");
  expect(html).toContain("T0262");

  const jsonLdItems = extractJsonLdItems(html) as Array<Record<string, unknown>>;
  const passageList = jsonLdItems.find((item) =>
    item["@id"] === "https://www.foxue.ai/xue/meiri#passages"
  );
  expect(passageList?.["@type"]).toBe("ItemList");
  expect(passageList?.numberOfItems).toBe(30);

  await page.goto("/xue/meiri");
  await expect(page.getByRole("heading", { level: 1, name: /三十段.*不规定一种唯一读法/ })).toBeVisible();
  await expect(page.locator("[data-daily-series]")).toHaveCount(6);
  await expect(page.locator("[data-daily-passage]")).toHaveCount(30);
  await expect(page.getByText("佛教徒 · 静读", { exact: true })).toBeVisible();
  await expect(page.getByText("佛学爱好者 · 理解", { exact: true })).toBeVisible();
  await expect(page.getByText("研究者 · 核对", { exact: true })).toBeVisible();

  const firstPassage = page.locator('[data-daily-passage="sidi-four-tasks"]');
  await expect(firstPassage.getByText("T0099.015.0104b16–18", { exact: true })).toBeVisible();
  await expect(firstPassage.getByRole("link", { name: /打开原典/ })).toHaveAttribute(
    "href",
    "/jingzang/zaahanjing/015-0104b#T0099.015.0104b16",
  );
  await firstPassage.locator("summary").click();
  await expect(firstPassage.getByText("静读", { exact: true })).toBeVisible();
  await expect(firstPassage.getByText("理解", { exact: true })).toBeVisible();
  await expect(firstPassage.getByText("核对", { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("品牌首页链接的可访问名称覆盖可见文本", async ({ page }) => {
  await page.goto("/");

  const brandLink = page.getByRole("link", {
    name: "佛 foxue.ai 可核验佛典阅读与问经 首页",
  });

  await expect(brandLink).toBeVisible();
  await expect(brandLink).toHaveAttribute("href", "/");
  await expect(page.getByRole("link", { name: /回到上次读到的地方/ })).toHaveCount(0);
});

test("心经七日学习路径可访问并只在本地保存进度", async ({ page }) => {
  await page.goto("/xue/xinjing");

  await expect(page.locator("h1")).toContainText("《心经》全文入门");
  await expect(page.getByRole("heading", { name: "七天，不是七篇摘要；是七次回到原句。" })).toBeVisible();
  await expect(page.locator(".learning-overview__grid > li")).toHaveCount(7);
  await expect(page.getByText("当前尚未标注外部具名佛学审校")).toBeVisible();
  await expect(page.getByText("进度仅存本地")).toBeVisible();
  await expect(page.getByRole("button", { name: /读完这一日/ })).toBeVisible();
  await expect(page.getByRole("button", { name: "分享引用卡" })).toBeVisible();
  await expect(page.getByRole("button", { name: "复制引文与出处" })).toBeVisible();
  await expect(page.getByRole("button", { name: "下载 PNG" })).toBeVisible();
  await expect(page.getByRole("button", { name: /写研读笺/ })).toBeVisible();

  await page.getByRole("button", { name: /读完这一日/ }).click();
  await expect(page.locator(".path-day-list .is-completed")).toHaveCount(1);
  await expect(page.getByRole("button", { name: /第 1 天.*已完成/ })).toBeVisible();
  await expect(page.locator(".path-day-paper__header p")).toContainText("第 2 天");
  await expect(page).toHaveURL(/#day-2$/);

  const stored = await page.evaluate(() => window.localStorage.getItem("foxue:xinjing-seven-day-progress:v1"));
  expect(stored).toContain('"1":"completed"');
});

test("心经切换段落时不会把未保存草稿带到新一天", async ({ page }) => {
  await page.goto("/xue/xinjing");

  await page.getByRole("button", { name: /写研读笺/ }).click();
  await page.getByPlaceholder("写给未来回到这里的自己……").fill("只属于第一天的未保存草稿");
  await page.getByRole("button", { name: /第 2 天.*未标记/ }).click();

  await expect(page.locator(".path-day-paper__header p")).toContainText("第 2 天");
  const secondDayComposer = page.getByRole("button", { name: /写研读笺/ });
  await expect(secondDayComposer).toBeVisible();
  await secondDayComposer.click();
  await expect(page.getByPlaceholder("写给未来回到这里的自己……")).toHaveValue("");
  await expect(page.getByText("T0251.001.0848c07–09").first()).toBeVisible();
});

test("金刚经七日研读保留原典、版本边界与本地进度", async ({ page, request }) => {
  await page.goto("/xue/jingangjing");

  await expect(page.locator("h1")).toContainText("《金刚经》入门");
  await expect(page.getByRole("heading", { name: "七段经文，组成一条可回查的阅读线。" })).toBeVisible();
  await expect(page.locator(".learning-overview__grid > li")).toHaveCount(7);
  await expect(page.getByText("当前阅读底本：后秦·鸠摩罗什译 T0235")).toBeVisible();
  await expect(page.getByText(/不宣称标题相同就能逐句、逐词自动对齐/)).toBeVisible();
  await expect(page.getByText("编辑提示不是经文")).toBeVisible();
  await expect(page.getByRole("button", { name: "复制引文与出处" })).toBeVisible();
  await expect(page.getByRole("button", { name: /写研读笺/ })).toBeVisible();
  await expect(page.locator('a[href="/jingzang/jingangjing/001-0748c#T0235.001.0748c27"]'))
    .toContainText("T0235.001.0748c27–29");

  await page.getByRole("button", { name: /第 6 天.*未标记/ }).click();
  await expect(page).toHaveURL(/#day-6$/);
  await expect(page.getByRole("heading", { level: 2, name: "无住，不等于无心" })).toBeVisible();
  await expect(page.getByText("T0235.001.0749c21–23").first()).toBeVisible();
  await expect(page.locator('a[href="/jingzang/jingangjing/001-0749c#T0235.001.0749c21"]'))
    .toBeVisible();

  await page.getByRole("button", { name: /读完这一日/ }).click();
  const stored = await page.evaluate(() =>
    window.localStorage.getItem("foxue:jingangjing-seven-day-progress:v1"),
  );
  expect(stored).toContain('"6":"completed"');

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "清除本地进度" }).click();
  await expect(page).toHaveURL(/#day-1$/);
  await expect(page.locator(".path-day-paper__header p")).toContainText("第 1 天");
  await expect(page.locator(".path-day-list .is-completed")).toHaveCount(0);
  expect(await page.evaluate(() =>
    window.localStorage.getItem("foxue:jingangjing-seven-day-progress:v1"),
  )).toBeNull();
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).not.toContain('"id":"jingangjing"');

  const source = await request.get("/jingzang/jingangjing/001-0749c");
  expect(source.ok()).toBeTruthy();
  expect(await source.text()).toContain('id="T0235.001.0749c21"');

  await page.setViewportSize({ width: 390, height: 844 });
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(390);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);
});

test("金刚经研读在本地存储被禁用时仍可阅读和推进", async ({ page }) => {
  await page.addInitScript(() => {
    const unavailable = () => {
      throw new DOMException("Storage is unavailable", "SecurityError");
    };
    Object.defineProperties(Storage.prototype, {
      getItem: { configurable: true, value: unavailable },
      setItem: { configurable: true, value: unavailable },
      removeItem: { configurable: true, value: unavailable },
    });
  });
  await page.goto("/xue/jingangjing");

  await expect(page.locator("h1")).toContainText("《金刚经》入门");
  await page.getByRole("button", { name: /第 6 天.*未标记/ }).click();
  await expect(page).toHaveURL(/#day-6$/);
  await expect(page.getByRole("heading", { level: 2, name: "无住，不等于无心" })).toBeVisible();

  await page.getByRole("button", { name: /读完这一日/ }).click();
  await expect(page.getByRole("button", { name: /第 6 天.*已完成/ })).toBeVisible();
  await expect(page.locator(".path-day-paper__header p")).toContainText("第 7 天");
  await expect(page).toHaveURL(/#day-7$/);
});

test("法华经七关以稳定原典、同品见证和本地进度打开二十八品", async ({ page, request }) => {
  await page.goto("/xue/fahuajing");

  await expect(page.locator("h1")).toContainText("《法华经》很长");
  await expect(page.getByRole("heading", { name: "七处转折，打开二十八品。" })).toBeVisible();
  await expect(page.locator(".learning-overview__grid > li")).toHaveCount(7);
  await expect(page.getByText("当前阅读底本：姚秦·鸠摩罗什译 T0262")).toBeVisible();
  await expect(page.getByText(/只链接同品，不宣称逐句或逐词对应/)).toBeVisible();
  await expect(page.getByText("编辑路标不是经文")).toBeVisible();
  await expect(page.getByRole("button", { name: "复制引文与出处" })).toBeVisible();
  await expect(page.getByRole("button", { name: /写研读笺/ })).toBeVisible();
  await expect(page.locator('a[href="/jingzang/fahuajing/001-0007a#T0262.001.0007a21"]'))
    .toContainText("T0262.001.0007a21–28");
  await expect(page.locator('a[href^="/jingzang/gutenberg-en-lotus-soothill/001-c02#"]'))
    .toBeVisible();

  await page.getByRole("button", { name: /第 6 关.*未标记/ }).click();
  await expect(page).toHaveURL(/#day-6$/);
  await expect(page.getByRole("heading", { level: 2, name: "让时间尺度忽然打开" })).toBeVisible();
  await expect(page.locator('a[href="/jingzang/fahuajing/005-0042b#T0262.005.0042b10"]'))
    .toContainText("T0262.005.0042b10–13");
  await expect(page.locator('a[href^="/jingzang/gutenberg-en-lotus-soothill/001-c16#"]'))
    .toBeVisible();

  await page.getByRole("button", { name: /读完这一关/ }).click();
  expect(await page.evaluate(() =>
    window.localStorage.getItem("foxue:fahuajing-seven-gate-progress:v1"),
  )).toContain('"6":"completed"');
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).toContain('"id":"fahuajing","activeDay":7');

  await page.goto("/xue");
  const resumeCard = page.locator('[data-study-path-card="fahuajing"]');
  await expect(resumeCard).toBeVisible();
  await expect(resumeCard.getByText("下一步：第 7 关 · 已标记 1 / 7")).toBeVisible();
  await expect(resumeCard.getByRole("link", { name: /继续第 7 关/ }))
    .toHaveAttribute("href", "/xue/fahuajing#day-7");

  const primarySource = await request.get("/jingzang/fahuajing/005-0042b");
  expect(primarySource.ok()).toBeTruthy();
  expect(await primarySource.text()).toContain('id="T0262.005.0042b10"');
  const englishWitness = await request.get("/jingzang/gutenberg-en-lotus-soothill/001-c16");
  expect(englishWitness.ok()).toBeTruthy();
  expect(await englishWitness.text()).toContain(
    'id="GUTENBERG-LOTUS-SOOTHILL-1930.001.s0000033300"',
  );

  await page.goto("/xue/fahuajing#day-7");
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("阿弥陀经七日净读分开修持、理解与双译校读", async ({ page, request }) => {
  await page.goto("/xue/amituojing");

  await expect(page.locator("h1")).toContainText("《阿弥陀经》入门");
  await expect(page.getByRole("heading", { name: "七段原文，先完整站在解释之前。" })).toBeVisible();
  await expect(page.locator(".learning-overview__grid > li")).toHaveCount(7);
  await expect(page.getByText("当前阅读底本：姚秦·鸠摩罗什译 T0366")).toBeVisible();
  await expect(page.getByText(/相关不等于逐句、逐词对应/)).toBeVisible();
  await expect(page.getByRole("tab", { name: /修持/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText("练习不是经文，也不代替师承。")).toBeVisible();

  await page.getByRole("tab", { name: /修持/ }).press("ArrowRight");
  await expect(page.getByRole("tab", { name: /理解/ })).toBeFocused();
  await expect(page.getByRole("tab", { name: /理解/ })).toHaveAttribute("aria-selected", "true");
  await expect(page.getByText(/理解提示由 foxue.ai 编辑组整理/)).toBeVisible();

  await page.getByRole("tab", { name: /校读/ }).click();
  await expect(page.getByText(/相关开篇同样交代西方、极乐世界与无量寿佛/)).toBeVisible();
  await expect(page.locator('a[href="/jingzang/taisho-t0367/001-0348c#T0367.001.0348c08"]'))
    .toContainText("T0367.001.0348c08–13");

  await page.getByRole("button", { name: /第 6 天.*未标记/ }).click();
  await expect(page).toHaveURL(/#day-6$/);
  await expect(page.getByRole("heading", { level: 2, name: "执持名号" })).toBeVisible();
  await expect(page.locator('a[href="/jingzang/amituojing/001-0347b#T0366.001.0347b10"]'))
    .toContainText("T0366.001.0347b10–13");
  await page.getByRole("tab", { name: /校读/ }).click();
  const versionPanel = page.getByRole("tabpanel");
  await expect(versionPanel.getByText(/执持名号.*一心不乱/)).toBeVisible();
  await expect(versionPanel.getByText(/闻已思惟.*系念不乱/)).toBeVisible();
  await expect(page.locator('a[href="/jingzang/taisho-t0367/001-0350a#T0367.001.0350a07"]'))
    .toBeVisible();

  await page.getByRole("button", { name: /读完这一日/ }).click();
  expect(await page.evaluate(() =>
    window.localStorage.getItem("foxue:amituojing-seven-day-progress:v1"),
  )).toContain('"6":"completed"');

  const primarySource = await request.get("/jingzang/amituojing/001-0347b");
  expect(primarySource.ok()).toBeTruthy();
  expect(await primarySource.text()).toContain('id="T0366.001.0347b10"');
  const parallelSource = await request.get("/jingzang/taisho-t0367/001-0350a");
  expect(parallelSource.ok()).toBeTruthy();
  expect(await parallelSource.text()).toContain('id="T0367.001.0350a07"');

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "清除本地进度" }).click();
  expect(await page.evaluate(() =>
    window.localStorage.getItem("foxue:amituojing-seven-day-progress:v1"),
  )).toBeNull();
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).not.toContain('"id":"amituojing"');
});

test("七日路径在首页和研读中心保留下一步而不制造连续打卡", async ({ page }) => {
  await page.goto("/xue/xinjing#day-3");
  await expect(page.getByRole("heading", { level: 2, name: "不落在两边" })).toBeVisible();
  await page.getByRole("button", { name: /读完这一日/ }).click();
  await expect(page).toHaveURL(/\/xue\/xinjing#day-4$/);
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).toContain('"id":"xinjing","activeDay":4');

  await page.goto("/");
  const homeResume = page.locator('[data-study-path-resume="xinjing"]');
  await expect(homeResume).toBeVisible();
  await expect(homeResume.getByRole("heading", { name: "《心经》七日慢读 · 第 4 天" }))
    .toBeVisible();
  await expect(homeResume.getByText("已标记 1 / 7 · 不计连续天数，什么时候回来都可以。"))
    .toBeVisible();
  const resumeLink = homeResume.getByRole("link", { name: /继续第 4 天/ });
  await expect(resumeLink).toHaveAttribute("href", "/xue/xinjing#day-4");
  await resumeLink.click();
  await expect(page).toHaveURL(/\/xue\/xinjing#day-4$/);
  await expect(page.getByRole("heading", { level: 2, name: "读一连串的“无”" })).toBeVisible();

  await page.goto("/xue/amituojing#day-6");
  await expect(page.getByRole("heading", { level: 2, name: "执持名号" })).toBeVisible();
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).toContain('"id":"amituojing","activeDay":6');

  await page.goto("/xue");
  const pathCards = page.locator("[data-study-path-card]");
  await expect(pathCards).toHaveCount(2);
  await expect(pathCards.first()).toHaveAttribute("data-study-path-card", "amituojing");
  await expect(pathCards.first().getByText("下一步：第 6 天 · 已标记 0 / 7")).toBeVisible();
  await expect(pathCards.first().getByRole("link", { name: /继续第 6 天/ }))
    .toHaveAttribute("href", "/xue/amituojing#day-6");
  await expect(page.getByText("不追连续天数，只保留下一步。")).toBeVisible();
  await expect(page.getByText(/不登录，不上传阅读轨迹/)).toBeVisible();

  const desktopAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(desktopAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const mobileAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(mobileAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.goto("/xue/xinjing#day-4");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByRole("button", { name: "清除本地进度" }).click();
  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue:study-path-activity:v1") ?? "",
  )).not.toContain('"id":"xinjing"');

  await page.goto("/xue");
  await expect(page.locator('[data-study-path-card="xinjing"]')).toHaveCount(0);
  await expect(page.locator('[data-study-path-card="amituojing"]')).toBeVisible();
  await page.goto("/");
  await expect(page.locator('[data-study-path-resume="xinjing"]')).toHaveCount(0);
  await expect(page.locator('[data-study-path-resume="amituojing"]')).toBeVisible();
});

test("研读中心按静读、理解与校勘组织入口", async ({ page }) => {
  await page.goto("/xue");

  await expect(page.getByRole("heading", { level: 1, name: /读经.*不是更快地.*得到一个结论/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "离开，不等于从头再来。" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "最近研读会留在这里" })).toBeVisible();
  await expect(page.getByText(/不登录，不上传阅读轨迹/)).toBeVisible();
  await expect(page.getByRole("heading", { name: "你不必先成为专家，才能认真读经。" })).toBeVisible();
  await expect(page.getByText("佛教徒 · 日常静读", { exact: true })).toBeVisible();
  await expect(page.getByText("爱好者 · 理解脉络", { exact: true })).toBeVisible();
  await expect(page.getByText("研究者 · 可复核引用", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /不知道先读哪部/ }))
    .toHaveAttribute("href", "/xue/xuanjing");
  await expect(page.getByRole("link", { name: /读不懂.*四步读法/ }))
    .toHaveAttribute("href", "/xue/dujing");
  await expect(page.getByRole("heading", { name: "七条路径，三种进入方式。" })).toBeVisible();
  await expect(page.getByRole("link", { name: /打开三十段原典/ }))
    .toHaveAttribute("href", "/xue/meiri");
  await expect(page.getByRole("link", { name: /开始第一天/ })).toHaveAttribute("href", "/xue/xinjing");
  await expect(page.getByRole("link", { name: /打开《心经》校记书案/ }))
    .toHaveAttribute("href", "/xue/xinjing/jiaoji");
  await expect(page.getByRole("link", { name: /开始《金刚经》七日研读/ }))
    .toHaveAttribute("href", "/xue/jingangjing");
  await expect(page.getByRole("link", { name: /开始《阿弥陀经》七日净读/ }))
    .toHaveAttribute("href", "/xue/amituojing");
  await expect(page.getByRole("link", { name: /打开《法华经》七关地图/ }))
    .toHaveAttribute("href", "/xue/fahuajing");
  await expect(page.getByRole("link", { name: /打开三源档案/ })).toHaveAttribute("href", "/xue/faju");
  await expect(page.getByRole("link", { name: /打开本地研读笺/ })).toHaveAttribute("href", "/shufang");
  await expect(page.locator('header a[href="/xue"]').first()).toHaveAttribute("href", "/xue");

  await page.setViewportSize({ width: 390, height: 844 });
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(390);
});

test("心经校记把采用读法、异读见证与来源边界分层呈现", async ({ page, request }) => {
  const response = await request.get("/xue/xinjing/jiaoji");
  expect(response.ok()).toBeTruthy();
  const html = await response.text();
  const jsonLd = extractJsonLdItems(html);
  const variants = jsonLd.find(
    (item) => typeof item === "object" && item !== null
      && (item as Record<string, unknown>)["@id"]
        === "https://www.foxue.ai/xue/xinjing/jiaoji#variants",
  ) as Record<string, unknown> | undefined;
  expect(variants?.numberOfItems).toBe(5);
  expect(variants?.itemListElement).toHaveLength(5);

  await page.goto("/xue/xinjing/jiaoji");
  await expect(page.getByRole("heading", {
    level: 1,
    name: /同一部《心经》.*字旁还有一条证据链/,
  })).toBeVisible();
  await expect(page.locator('[id^="note-0848"]')).toHaveCount(5);
  await expect(page.getByText("唐【大】，〔－〕【宋】", { exact: true })).toBeVisible();
  await expect(page.getByText("奘【大】，奘奉詔【宋】【元】【明】", { exact: true })).toBeVisible();
  await expect(page.getByText("莎婆【CB】【房山-CB】，僧莎【大】，薩婆【宋】【元】【明】", { exact: true })).toBeVisible();
  await expect(page.getByText(/本页只转写当前固定 TEI 中的 5 组 CBETA 现代校注/)).toBeVisible();
  await expect(page.getByRole("link", { name: /T0251\.001\.0848c22/ }))
    .toHaveAttribute("href", "/jingzang/xinjing/001-0848c#T0251.001.0848c22");
  await expect(page.getByRole("link", { name: /七译同屏对读/ }))
    .toHaveAttribute("href", "/duidu/xinjing");

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("选经页按目的、质地与时间连接六条可核验路径", async ({ page }) => {
  await page.goto("/xue/xuanjing");

  await expect(page.getByRole("heading", { level: 1, name: /先别问哪部最好.*先问此刻为何而读/ })).toBeVisible();
  await expect(page.getByText("选择是一张可修改的阅读假设，不是终身标签。")).toBeVisible();
  await expect(page.locator("[data-scripture-route]")).toHaveCount(6);
  await expect(page.locator('[data-scripture-route="daily"]')).toContainText("每次 3–10 分钟");
  await expect(page.locator('[data-scripture-route="heart"]')).toContainText("短不等于浅");
  await expect(page.locator('[data-scripture-route="lotus"]')).toContainText("七关是进入长经的路标");
  await expect(page.getByRole("link", { name: /打开三十段原典/ })).toHaveAttribute("href", "/xue/meiri");
  await expect(page.getByRole("link", { name: /打开三源《法句》/ })).toHaveAttribute("href", "/xue/faju");
  await expect(page.getByRole("link", { name: /开始《心经》第一天/ })).toHaveAttribute("href", "/xue/xinjing");
  await expect(page.getByRole("link", { name: /开始《金刚经》核读/ })).toHaveAttribute("href", "/xue/jingangjing");
  await expect(page.getByRole("link", { name: /开始《阿弥陀经》净读/ })).toHaveAttribute("href", "/xue/amituojing");
  await expect(page.getByRole("link", { name: /打开《法华经》七关/ })).toHaveAttribute("href", "/xue/fahuajing");
  await expect(page.getByRole("link", { name: /已经选好.*学习怎样读/ })).toHaveAttribute("href", "/xue/dujing");
  await expect(page.getByRole("link", { name: /浏览十个概念入口/ })).toHaveAttribute("href", "/gainian");
  await expect(page.getByRole("link", { name: /进入异译与跨本对读/ })).toHaveAttribute("href", "/duidu");
  await expect(page.locator('[data-analytics-event="scripture_path_selected"]')).toHaveCount(6);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("读经方法页把原文、上下文、名相与复核串成可操作四步", async ({ page }) => {
  await page.goto("/xue/dujing");

  await expect(page.getByRole("heading", { level: 1, name: /读不懂.*不要急着找结论/ })).toBeVisible();
  await expect(page.getByText("佛教徒 · 读诵与受持", { exact: true })).toBeVisible();
  await expect(page.getByText("佛学爱好者 · 理解与探索", { exact: true })).toBeVisible();
  await expect(page.getByText("研究者 · 校读与论证", { exact: true })).toBeVisible();
  await expect(page.locator("[data-reading-step]")).toHaveCount(4);
  await expect(page.locator('[data-reading-step="identity"]')).toContainText("先认文本");
  await expect(page.locator('[data-reading-step="context"]')).toContainText("再读前后");
  await expect(page.locator('[data-reading-step="terms"]')).toContainText("圈出名相");
  await expect(page.locator('[data-reading-step="verify"]')).toContainText("最后复核");
  await expect(page.getByText("諸惡莫作，諸善奉行，自淨其意，是諸佛教。", { exact: true })).toBeVisible();
  await expect(page.getByText(/常见“众善奉行”与底本“诸善奉行”不同/)).toBeVisible();
  await expect(page.getByRole("link", { name: /打开原句与稳定行段/ }))
    .toHaveAttribute("href", "/jingzang/fajujing/002-0567b#T0210.002.0567b01");
  await expect(page.getByRole("link", { name: /继续汉译、巴利与英译三源研读/ }))
    .toHaveAttribute("href", "/xue/faju");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const mobileAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(mobileAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("独立书房汇集续读、选文、研读笺与研究状态且不上传私密正文", async ({ page }) => {
  const privateNote = "PRIVATE_NOTE_只应留在浏览器";
  const privateQuestion = "PRIVATE_QUESTION_不得进入网络请求";
  const now = "2026-09-16T08:00:00.000Z";
  await page.addInitScript(({ note, question, timestamp }) => {
    window.localStorage.setItem("foxue:reading-shelf:v1", JSON.stringify({
      version: 1,
      entries: [{
        id: "xinjing/001-0848c",
        slug: "xinjing",
        folioKey: "001-0848c",
        workTitle: "《般若波罗蜜多心经》",
        passageLabel: "卷一 · 0848c",
        quoteLang: "zh-Hant",
        languageLabel: "汉文",
        pageHref: "/jingzang/xinjing/001-0848c",
        resumeHref: "/jingzang/xinjing/001-0848c#foxue-resume=T0251.001.0848c06",
        locator: "T0251.001.0848c06",
        preview: "照見五蘊皆空",
        pinned: true,
        firstReadAt: timestamp,
        lastReadAt: timestamp,
      }],
    }));
    window.localStorage.setItem("foxue:study-path-activity:v1", JSON.stringify({
      version: 1,
      entries: [{
        id: "xinjing",
        activeDay: 3,
        completedDays: [1, 2],
        skippedDays: [],
        updatedAt: "2026-09-16T09:00:00.000Z",
      }],
    }));
    window.localStorage.setItem("foxue:saved-passages:v1", JSON.stringify({
      version: 1,
      passages: [{
        id: "folio:xinjing:001-0848c:T0251.001.0848c06",
        slug: "xinjing",
        folioKey: "001-0848c",
        workTitle: "《般若波罗蜜多心经》",
        passageLabel: "卷一 · 0848c",
        locator: "T0251.001.0848c06",
        quote: "照見五蘊皆空",
        quoteLang: "zh-Hant",
        sourceHref: "/jingzang/xinjing/001-0848c#T0251.001.0848c06",
        segmentIds: ["T0251.001.0848c06"],
        savedAt: timestamp,
      }],
    }));
    window.localStorage.setItem("foxue:study-notes:v1", JSON.stringify({
      version: 1,
      notes: [{
        id: "folio:xinjing:001-0848c:T0251.001.0848c06",
        workTitle: "《般若波罗蜜多心经》",
        passageLabel: "卷一 · 0848c",
        locator: "T0251.001.0848c06",
        quote: "照見五蘊皆空",
        quoteLang: "zh-Hant",
        sourceHref: "/jingzang/xinjing/001-0848c#T0251.001.0848c06",
        studyHref: "/xue/xinjing#day-3",
        kind: "verify",
        body: note,
        createdAt: timestamp,
        updatedAt: timestamp,
      }],
    }));
    window.localStorage.setItem("foxue:research-workspace:v1", JSON.stringify({
      version: 1,
      workspace: {
        question,
        scope: "只核对 T0251 当前段落与上下文。",
        provisionalFinding: "仍待补充反证。",
        assessments: [{
          passageId: "folio:xinjing:001-0848c:T0251.001.0848c06",
          status: "qualifies",
          reasoning: "只能限定当前译本的这一处表达。",
          updatedAt: timestamp,
        }],
        updatedAt: timestamp,
      },
    }));
  }, { note: privateNote, question: privateQuestion, timestamp: now });

  const requests: Array<{ url: string; body: string }> = [];
  page.on("request", (request) => {
    requests.push({ url: request.url(), body: request.postData() ?? "" });
  });

  await page.goto("/shufang");
  await expect(page).toHaveURL(/\/shufang$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.foxue.ai/shufang",
  );
  await expect(page.locator('header a[href="/shufang"]').first()).toHaveText("书房");
  await expect(page.getByRole("heading", { level: 1, name: /有一处放下.*再回来/ })).toBeVisible();
  await expect(page.locator('[data-room-ledger="reading"] strong')).toContainText("2");
  await expect(page.locator('[data-room-ledger="passages"] strong')).toContainText("1");
  await expect(page.locator('[data-room-ledger="notes"] strong')).toContainText("1");
  await expect(page.locator('[data-room-ledger="research"] strong')).toContainText(/1\s*\/\s*1/);
  await expect(page.locator("[data-study-room-next]")).toHaveAttribute("href", "/xue/xinjing#day-3");
  await expect(page.getByText(privateNote, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /打开研究证据工作台/ })).toHaveAttribute("href", "/yanjiu");

  await page.evaluate(() => {
    const shelf = JSON.parse(window.localStorage.getItem("foxue:reading-shelf:v1") ?? "{}");
    shelf.entries[0].lastReadAt = "2026-09-16T10:00:00.000Z";
    window.localStorage.setItem("foxue:reading-shelf:v1", JSON.stringify(shelf));
    window.dispatchEvent(new Event("foxue:reading-shelf-change"));
  });
  await expect(page.locator("[data-study-room-next]")).toHaveAttribute(
    "href",
    "/jingzang/xinjing/001-0848c#foxue-resume=T0251.001.0848c06",
  );

  const serializedRequests = JSON.stringify(requests);
  expect(serializedRequests).not.toContain(privateNote);
  expect(serializedRequests).not.toContain(privateQuestion);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("旧研读笺地址永久归入书房并保留选文入口", async ({ page }) => {
  await page.goto("/xue/biji");
  await expect(page).toHaveURL(/\/shufang#saved-passages$/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.foxue.ai/shufang",
  );
});

test("法句三源档案保留稳定引文与比较边界", async ({ page, request }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/xue/faju");

  await expect(page.getByRole("heading", { level: 1, name: /同一句熟悉的话.*三份原文.*各自站稳/ })).toBeVisible();
  await expect(page.getByText("《法句经》双要品", { exact: true })).toBeVisible();
  await expect(page.getByText("即言即行，罪苦自追，車轢于轍；", { exact: true })).toBeVisible();
  await expect(page.getByText("Yamakavagga", { exact: true })).toBeVisible();
  await expect(page.getByText("The Dhammapada", { exact: true })).toBeVisible();

  await expect(page.locator('a[href="/jingzang/fajujing/001-0562a#T0210.001.0562a13"]'))
    .toContainText("T0210.001.0562a13–14");
  await expect(page.locator('a[href="/jingzang/dhammapada-pali/001-dhp1-20#dhp1:1"]'))
    .toContainText("dhp1:1–6");
  await expect(page.locator('a[href="/jingzang/wikisource-en-dhp-muller/001-c01#WIKISOURCE-DHP-MULLER-1881.001.s0000000100"]'))
    .toContainText("WIKISOURCE-DHP-MULLER-1881.001.s0000000100");
  await expect(page.getByText("相近，不等于相同。", { exact: true })).toBeVisible();
  await expect(page.getByText(/不发布未经人工校勘的逐词或逐偈对齐结论/)).toBeVisible();
  await expect(page.getByText(/尚未标注外部具名佛学审校/)).toBeVisible();

  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(390);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);

  const sitemap = await request.get("/sitemap-hubs.xml");
  expect(sitemap.ok()).toBeTruthy();
  const body = await sitemap.text();
  expect(body).toContain("<loc>https://www.foxue.ai/xue</loc>");
  expect(body).toContain("<loc>https://www.foxue.ai/xue/amituojing</loc>");
  expect(body).not.toContain("<loc>https://www.foxue.ai/shufang</loc>");
  expect(body).toContain("<loc>https://www.foxue.ai/xue/faju</loc>");
  expect(body).toContain("<loc>https://www.foxue.ai/xue/jingangjing</loc>");
});

test("研读笺把个人笔记、稳定坐标与原典链接一起留在本地", async ({ page }) => {
  await page.goto("/xue/faju");

  const composer = page.getByRole("button", { name: /写研读笺/ }).first();
  await expect(composer).toBeVisible();
  await composer.click();
  const openComposer = page.locator('[id^="study-note-"]').first();
  await expect(openComposer).toBeVisible();
  expect(await openComposer.evaluate((element) => getComputedStyle(element).display)).toBe("block");
  await expect(page.getByRole("button", { name: /求证.*哪一点仍需/ }).first()).toHaveAttribute("aria-pressed", "true");

  const noteText = "需要继续核对“心为法本”与 manopubbaṅgamā 的语义范围，不能直接当作逐词对应。";
  await page.getByPlaceholder("写给未来回到这里的自己……").first().fill(noteText);
  await page.getByRole("button", { name: "保存研读笺" }).first().click();
  await expect(page.getByText("已保存在这台设备，并带上原典坐标。")).toBeVisible();

  const composerAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const composerSevere = composerAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(composerSevere).toEqual([]);

  const stored = await page.evaluate(() => window.localStorage.getItem("foxue:study-notes:v1"));
  expect(stored).toContain("T0210.001.0562a13–14");
  expect(stored).toContain(noteText);

  await page.goto("/shufang");
  await expect(page.getByRole("heading", { level: 1, name: /有一处放下.*再回来/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "我的研读笺" })).toBeVisible();
  await expect(page.getByText(noteText, { exact: true })).toBeVisible();
  await expect(page.getByText("求证 · T0210.001.0562a13–14", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /核对原典/ })).toHaveAttribute(
    "href",
    "/jingzang/fajujing/001-0562a#T0210.001.0562a13",
  );
  await expect(page.getByRole("link", { name: "回到研读现场" })).toHaveAttribute(
    "href",
    "/xue/faju#faju-chinese-1",
  );
  const exportButton = page.getByRole("button", { name: /导出全部 Markdown/ });
  await expect(exportButton).toBeEnabled();
  const downloadPromise = page.waitForEvent("download");
  await exportButton.click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^foxue-ai-study-notes-\d{4}-\d{2}-\d{2}\.md$/);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const markdown = await readFile(downloadPath ?? "", "utf8");
  expect(markdown).toContain("# foxue.ai 研读笺");
  expect(markdown).toContain("T0210.001.0562a13–14");
  expect(markdown).toContain("https://www.foxue.ai/jingzang/fajujing/001-0562a#T0210.001.0562a13");
  expect(markdown).toContain(noteText);

  await page.reload();
  await expect(page.getByText(noteText, { exact: true })).toBeVisible();

  await page.setViewportSize({ width: 390, height: 844 });
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(390);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);
});

test("任意经文卷页可从后半句生成稳定引文与本地研读笺", async ({ page }) => {
  await page.goto("/jingzang/xinjing/001-0848c");

  const selected = await page.evaluate(() => {
    const pieces = [...document.querySelectorAll<HTMLElement>("[data-study-segment-id]")];
    const repeatedId = pieces.find((piece, index) =>
      pieces.findIndex((candidate) => candidate.dataset.studySegmentId === piece.dataset.studySegmentId) < index,
    )?.dataset.studySegmentId;
    const target = [...pieces].reverse().find((piece) => piece.dataset.studySegmentId === repeatedId);
    if (!target || !repeatedId) throw new Error("Expected a stable segment split into multiple visible pieces");
    const source = document.getElementById(repeatedId)
      ?.querySelector<HTMLElement>("[data-source-text-equivalent]")?.textContent?.trim();
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return { id: repeatedId, source };
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByText("已按完整稳定行段取文")).toBeVisible();
  await expect(dock.getByText(`1 个行段 · ${selected.id}`, { exact: true })).toBeVisible();
  await expect(dock.locator("blockquote")).toHaveText(selected.source ?? "");

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await dock.getByRole("button", { name: "复制书目引文" }).click();
  await expect(dock.getByText("已复制书目引文；原文、责任者、坐标与永久链接均已带上。")).toBeVisible();
  const citation = await page.evaluate(() => navigator.clipboard.readText());
  expect(citation).toContain(`稳定坐标 ${selected.id}`);
  expect(citation).toContain(`/jingzang/xinjing/001-0848c#${selected.id}`);
  expect(citation).toContain("唐玄奘译");
  expect(citation).toContain("大正藏 T08, no. 251");

  await dock.getByRole("button", { name: /引用工作台/ }).click();
  await expect(dock.getByRole("heading", { name: "把这段带走，仍能回到原典" })).toBeVisible();
  await expect(dock.getByText("CBETA Online", { exact: true })).toBeVisible();
  await dock.getByRole("button", { name: "复制 Markdown" }).click();
  const markdownCitation = await page.evaluate(() => navigator.clipboard.readText());
  expect(markdownCitation).toContain(`- 稳定坐标：\`${selected.id}\``);
  expect(markdownCitation).toContain("[在 foxue.ai 核对原典]");
  expect(markdownCitation).toContain("权利说明：CBETA 授权条款；古典原文");

  const citationDownloadPromise = page.waitForEvent("download");
  await dock.getByRole("button", { name: "下载结构化 JSON" }).click();
  const citationDownload = await citationDownloadPromise;
  expect(citationDownload.suggestedFilename()).toMatch(/^foxue-ai-citation-xinjing-001-0848c-.+-\d{4}-\d{2}-\d{2}\.json$/);
  const citationDownloadPath = await citationDownload.path();
  expect(citationDownloadPath).not.toBeNull();
  const citationRecord = JSON.parse(await readFile(citationDownloadPath ?? "", "utf8"));
  expect(citationRecord).toMatchObject({
    format: "foxue.ai/folio-citation/v1",
    work: {
      title: "《般若波罗蜜多心经》",
      responsibility: "唐玄奘译",
      canonRef: "大正藏 T08, no. 251",
    },
    passage: {
      language: "zh-Hant",
      stableLocator: selected.id,
      quote: selected.source,
    },
    source: {
      name: "CBETA Online",
      url: "https://cbetaonline.dila.edu.tw/zh/T0251_001",
    },
  });
  expect(citationRecord.permalink).toContain(`/jingzang/xinjing/001-0848c#${selected.id}`);

  await dock.getByRole("button", { name: /写研读笺/ }).click();
  const noteText = "从后半句选文，也应回到完整稳定行段，而不是保存失去上下文的半句。";
  await dock.getByPlaceholder("写给未来回到这里的自己……").fill(noteText);
  await dock.getByRole("button", { name: "保存研读笺" }).click();
  await expect(dock.getByText("已保存在这台设备，并带上原典坐标。")).toBeVisible();

  const stored = await page.evaluate(() => JSON.parse(
    window.localStorage.getItem("foxue:study-notes:v1") ?? '{"notes":[]}',
  ));
  expect(stored.notes).toEqual(expect.arrayContaining([
    expect.objectContaining({
      locator: selected.id,
      quote: selected.source,
      quoteLang: "zh-Hant",
      sourceHref: `/jingzang/xinjing/001-0848c#${selected.id}`,
      studyHref: `/jingzang/xinjing/001-0848c#${selected.id}`,
      body: noteText,
    }),
  ]));

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);

  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? pageWidth);

  await page.goto("/shufang");
  await expect(page.getByText(noteText, { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /核对原典/ })).toHaveAttribute(
    "href",
    `/jingzang/xinjing/001-0848c#${selected.id}`,
  );
});

test(passageQuestionAnalyticsTestTitle, async ({ page }) => {
  const path = "/jingzang/xinjing/001-0848c";
  const locator = "T0251.001.0848c07";
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });
  await page.goto(path);

  const source = await page.evaluate((stableLocator) => {
    const target = document.getElementById(stableLocator);
    const sourceText = target
      ?.querySelector<HTMLElement>("[data-source-text-equivalent]")
      ?.textContent
      ?.trim();
    if (!target || !sourceText) throw new Error(`Missing stable source ${stableLocator}`);
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return sourceText;
  }, locator);

  const dock = await waitForFolioStudyDock(page);
  const askPassage = dock.getByRole("button", { name: "问这段" });
  await askPassage.click();
  await page.waitForURL("/wenjing");

  const sourceContext = page.locator("[data-question-source-context]");
  await expect(sourceContext).toBeVisible();
  await expect(sourceContext.getByRole("heading", { name: "已锁定原典，不会暗中换经" })).toBeVisible();
  await expect(sourceContext.locator("blockquote")).toHaveText(source);
  await expect(sourceContext.getByText(locator, { exact: true })).toBeVisible();
  await expect(sourceContext.getByText("《般若波罗蜜多心经》", { exact: true })).toBeVisible();
  await expect(sourceContext.getByText("唐玄奘译", { exact: true })).toBeVisible();
  await expect(sourceContext.getByText(/大正藏 T08, no\. 251 · CBETA Online/)).toBeVisible();
  await expect(sourceContext.getByRole("link", { name: "回到所选原文" })).toHaveAttribute(
    "href",
    `${path}#${locator}`,
  );
  await expect(page.getByLabel("输入佛学问题")).toHaveValue("这段经文是什么意思？");
  await expect(page.getByText("问题与所选原文只保存在当前浏览器标签页，不写入网址或发送给服务器。")).toBeVisible();
  await expect(page.getByRole("heading", { name: /“空”不是虚无/ })).toBeVisible();
  await expect(page.locator(".evidence-card").first().locator("blockquote")).toHaveText(source);
  await expect(page.locator(".evidence-card").first().getByText(locator, { exact: true })).toBeVisible();

  await page.getByLabel("输入佛学问题").fill("无住是什么意思？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByRole("heading", { name: "无住不是消极不做，而是不以占有心行动" })).toBeVisible();
  await expect(sourceContext.locator("blockquote")).toHaveText(source);
  await expect(page.locator(".evidence-card").first().getByText(locator, { exact: true })).toHaveCount(0);
  await expect(page.locator(".evidence-card").first().locator("blockquote")).not.toHaveText(source);

  const storedContext = await page.evaluate(() => JSON.parse(
    window.sessionStorage.getItem("foxue:question-source-context:v1") ?? "null",
  ));
  expect(storedContext).toMatchObject({
    version: 1,
    id: expect.stringMatching(/^folio:/),
    workTitle: "《般若波罗蜜多心经》",
    locator,
    quote: source,
    quoteLang: "zh-Hant",
    sourceHref: `${path}#${locator}`,
    sourceName: "CBETA Online",
    responsibility: "唐玄奘译",
    canonRef: "大正藏 T08, no. 251",
    segmentCount: 1,
  });

  const startedAnalytics = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => call[0] === "event" && call[1] === "passage_question_started");
  });
  expect(startedAnalytics).toEqual([[
    "event",
    "passage_question_started",
    {
      source_id: expect.stringMatching(/^folio:/),
      segment_count: 1,
      source_language: "zh-Hant",
    },
  ]]);
  expect(JSON.stringify(startedAnalytics)).not.toContain(source);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await sourceContext.getByRole("button", { name: "解除选段" }).click();
  await expect(sourceContext).toHaveCount(0);
  expect(await page.evaluate(() => window.sessionStorage.getItem("foxue:question-source-context:v1"))).toBeNull();
  await expect(page.getByLabel("输入佛学问题")).toHaveValue("无住是什么意思？");
  expect(await page.evaluate(() => window.sessionStorage.getItem("foxue:pending-question"))).toBe("无住是什么意思？");
  await expect(page.getByRole("heading", { name: "无住不是消极不做，而是不以占有心行动" })).toBeVisible();
  const removedAnalytics = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => call[0] === "event" && call[1] === "passage_question_context_removed");
  });
  expect(removedAnalytics).toHaveLength(1);
  expect(JSON.stringify(removedAnalytics)).not.toContain(source);
});

test("问这段超出审核解释范围时保留原文并明确停下", async ({ page }) => {
  const path = "/jingzang/amituojing/001-0346c";
  const locator = "T0366.001.0346c10";
  await page.goto(path);

  const source = await page.evaluate((stableLocator) => {
    const target = document.getElementById(stableLocator);
    const sourceText = target
      ?.querySelector<HTMLElement>("[data-source-text-equivalent]")
      ?.textContent
      ?.trim();
    if (!target || !sourceText) throw new Error(`Missing stable source ${stableLocator}`);
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return sourceText;
  }, locator);

  const dock = await waitForFolioStudyDock(page);
  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL("/wenjing");

  await expect(page.getByRole("heading", { name: "原文已锁定，解释证据仍不足" })).toBeVisible();
  await expect(page.getByText("这里没有补写经义，也没有把平台推断标成佛说。")).toBeVisible();
  const firstEvidence = page.locator(".evidence-card").first();
  await expect(firstEvidence.locator("blockquote")).toHaveText(source);
  await expect(firstEvidence.getByText(locator, { exact: true })).toBeVisible();
  await expect(firstEvidence.getByRole("link", { name: /打开.*原文/ })).toHaveAttribute(
    "href",
    `${path}#${locator}`,
  );

  const sourceContext = page.locator("[data-question-source-context]");
  await sourceContext.getByRole("button", { name: "解除选段" }).click();
  await expect(sourceContext).toHaveCount(0);
  await expect(page.getByLabel("输入佛学问题")).toHaveValue("");
  await expect(page.getByRole("heading", { name: "从一个真实问题开始" })).toBeVisible();
  expect(await page.evaluate(() => window.sessionStorage.getItem("foxue:pending-question"))).toBeNull();
  expect(await page.evaluate(() => window.sessionStorage.getItem("foxue:question-mode"))).toBeNull();
});

test("问经拒绝伪造的外部原典上下文", async ({ page }) => {
  await page.addInitScript(() => {
    window.sessionStorage.setItem("foxue:pending-question", "这段经文是什么意思？");
    window.sessionStorage.setItem("foxue:question-mode", "passage");
    window.sessionStorage.setItem("foxue:question-source-context:v1", JSON.stringify({
      version: 1,
      id: "folio:forged",
      workTitle: "伪造文本",
      passageLabel: "伪造段落",
      locator: "forged:1",
      quote: "伪造原文",
      quoteLang: "zh-Hans",
      sourceHref: "https://example.com/not-a-scripture#forged",
      sourceName: "未知来源",
      responsibility: "未知责任者",
      canonRef: "未知目录号",
      segmentCount: 1,
    }));
  });
  await page.goto("/wenjing");

  await expect(page.locator("[data-question-source-context]")).toHaveCount(0);
  await expect(page.getByText("伪造原文", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "回到所选原文" })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "当前经藏样本尚不足以可靠回答这个问题" })).toBeVisible();
});

test(savedPassagesAnalyticsTestTitle, async ({ page }) => {
  const path = "/jingzang/xinjing/001-0848c";
  const locator = "T0251.001.0848c06";
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });
  await page.goto(path);

  const selectPassage = async () => page.evaluate((stableLocator) => {
    const target = document.getElementById(stableLocator);
    const source = target?.querySelector<HTMLElement>("[data-source-text-equivalent]")?.textContent?.trim();
    if (!target || !source) throw new Error(`Missing stable source ${stableLocator}`);
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return source;
  }, locator);

  const source = await selectPassage();
  const dock = await waitForFolioStudyDock(page);
  const saveButton = dock.getByRole("button", { name: "收藏选文" });
  await expect(saveButton).toHaveAttribute("aria-pressed", "false");
  await saveButton.click();
  await expect(dock.getByRole("button", { name: "已收藏选文" })).toHaveAttribute("aria-pressed", "true");
  await expect(dock.getByText("已收藏到本地选文；下次回到本页仍会标出这些稳定行段。")).toBeVisible();

  const stored = await page.evaluate(() => JSON.parse(
    window.localStorage.getItem("foxue:saved-passages:v1") ?? '{"passages":[]}',
  ));
  expect(stored).toMatchObject({
    version: 1,
    passages: [expect.objectContaining({
      slug: "xinjing",
      folioKey: "001-0848c",
      workTitle: "《般若波罗蜜多心经》",
      locator,
      quote: source,
      quoteLang: "zh-Hant",
      sourceHref: `${path}#${locator}`,
      segmentIds: [locator],
    })],
  });
  await expect(page.locator(`[data-study-segment-id="${locator}"][data-saved-passage="true"]`).first()).toBeVisible();

  const savedAnalytics = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => call[0] === "event" && call[1] === "saved_passage_toggled");
  });
  expect(savedAnalytics).toEqual([[
    "event",
    "saved_passage_toggled",
    {
      source_id: expect.stringMatching(/^folio:/),
      segment_count: 1,
      saved: true,
    },
  ]]);
  expect(JSON.stringify(savedAnalytics)).not.toContain(source);

  await dock.getByRole("button", { name: "关闭选文研读工具" }).click();
  await page.reload();
  await expect(page.locator(`[data-study-segment-id="${locator}"][data-saved-passage="true"]`).first()).toBeVisible();
  await expect(page.getByText("本页已有 1 则本地选文。")).toBeVisible();

  await page.goto("/shufang#saved-passages");
  const passageCollection = page.getByRole("region", { name: "我的选文" });
  await expect(passageCollection).toBeVisible();
  await expect(passageCollection.locator("blockquote")).toHaveText(source);
  await expect(passageCollection.getByText(locator, { exact: true })).toBeVisible();
  await expect(passageCollection.getByRole("link", { name: /回到原典/ })).toHaveAttribute(
    "href",
    `${path}#${locator}`,
  );

  await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await passageCollection.getByRole("button", { name: "复制 Markdown" }).click();
  const copied = await page.evaluate(() => navigator.clipboard.readText());
  expect(copied).toContain(`- 稳定坐标：${locator}`);
  expect(copied).toContain(`https://www.foxue.ai${path}#${locator}`);
  expect(copied).toContain(`> ${source}`);

  const downloadPromise = page.waitForEvent("download");
  await passageCollection.getByRole("button", { name: "导出全部选文" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/^foxue-ai-saved-passages-\d{4}-\d{2}-\d{2}\.md$/);
  const downloadPath = await download.path();
  expect(downloadPath).not.toBeNull();
  const markdown = await readFile(downloadPath ?? "", "utf8");
  expect(markdown).toContain("# foxue.ai 本地选文");
  expect(markdown).toContain(locator);
  expect(markdown).toContain(source);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await passageCollection.getByRole("link", { name: /回到原典/ }).click();
  await page.waitForURL(`${path}#${locator}`);
  await selectPassage();
  const reopenedDock = await waitForFolioStudyDock(page);
  const removeButton = reopenedDock.getByRole("button", { name: "已收藏选文" });
  await expect(removeButton).toHaveAttribute("aria-pressed", "true");
  await removeButton.click();
  await expect(reopenedDock.getByRole("button", { name: "收藏选文" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.locator(`[data-study-segment-id="${locator}"][data-saved-passage="true"]`)).toHaveCount(0);
  expect(await page.evaluate(() => JSON.parse(
    window.localStorage.getItem("foxue:saved-passages:v1") ?? '{"passages":[]}',
  ))).toEqual({ version: 1, passages: [] });

  const toggles = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => call[0] === "event" && call[1] === "saved_passage_toggled");
  });
  expect(toggles.map((call: unknown[]) => (call[2] as { saved: boolean }).saved)).toEqual([true, false]);
  expect(JSON.stringify(toggles)).not.toContain(source);
});

test(readingShelfAnalyticsTestTitle, async ({ page }) => {
  const path = "/jingzang/xinjing/001-0848c";
  const locator = "T0251.001.0848c08";
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });
  await page.goto(path);
  expect(await page.evaluate(() => window.localStorage.getItem("foxue:analytics-consent"))).toBe("granted");

  await expect(page.getByText("本页会留在“最近研读”")).toBeVisible();
  await expect(page.getByText(/只存此浏览器，可从稳定原文位置接着读/)).toBeVisible();

  const source = await page.locator(`[data-study-segment-id="${locator}"][id]`)
    .filter({ has: page.locator("[data-source-text-equivalent]") })
    .evaluate((element) => {
      const top = element.getBoundingClientRect().top + window.scrollY - window.innerHeight * 0.22;
      window.scrollTo({ top, behavior: "instant" });
      return element.querySelector<HTMLElement>("[data-source-text-equivalent]")?.textContent?.trim();
    });

  expect(source).toBeTruthy();
  await expect.poll(async () => page.evaluate(() => {
    const snapshot = JSON.parse(
      window.localStorage.getItem("foxue:reading-shelf:v1") ?? '{"entries":[]}',
    );
    return snapshot.entries.find((entry: { id: string }) => entry.id === "xinjing/001-0848c");
  })).toMatchObject({
    id: "xinjing/001-0848c",
    slug: "xinjing",
    folioKey: "001-0848c",
    quoteLang: "zh-Hant",
    languageLabel: "汉文",
    pageHref: path,
    resumeHref: `${path}#foxue-resume=${locator}`,
    locator,
    preview: source,
    pinned: false,
  });

  const saveButton = page.getByRole("button", { name: "存入书房" });
  await saveButton.click();
  await expect(page.getByRole("button", { name: "已存书房" })).toHaveAttribute("aria-pressed", "true");

  await page.goto("/shufang#reading-shelf");
  await expect(page.getByRole("heading", { name: "离开，不等于从头再来。" })).toBeVisible();
  await expect(page.getByText("已收藏", { exact: true })).toBeVisible();
  const readingShelf = page.getByRole("region", { name: "离开，不等于从头再来。" });
  await expect(readingShelf.getByText(locator, { exact: true })).toBeVisible();
  await expect(page.locator("blockquote").filter({ hasText: source ?? "" })).toHaveAttribute("lang", "zh-Hant");
  await expect(page.getByRole("link", { name: /回到原文位置/ }).first()).toHaveAttribute(
    "href",
    `${path}#foxue-resume=${locator}`,
  );

  await page.goto("/");
  await expect(page.getByRole("heading", { name: /般若波罗蜜多心经/ })).toBeVisible();
  const resumeLink = page.getByRole("link", { name: /回到上次读到的地方/ });
  await expect(resumeLink).toHaveAttribute("href", `${path}#foxue-resume=${locator}`);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);

  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(page.viewportSize()?.width ?? pageWidth);

  await resumeLink.click();
  await page.waitForURL(new RegExp(`${path}#foxue-resume=${locator.replaceAll(".", "\\.")}$`));
  const resumeTarget = page.locator(`[data-study-segment-id="${locator}"][id]`).filter({
    has: page.locator("[data-source-text-equivalent]"),
  });
  await expect(resumeTarget).toHaveAttribute("data-reading-resume-target", "true");
  await expect(resumeTarget).toBeInViewport();

  await page.goto("/shufang#reading-shelf");
  await page.getByRole("button", { name: /^从书房移除/ }).first().click();
  const shelfAnalyticsEvents = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => (
      call[0] === "event" && String(call[1]).startsWith("reading_shelf_")
    ));
  });
  expect(shelfAnalyticsEvents).toEqual([]);
});

test("书房完整呈现所有保留收藏而不是只显示前六条", async ({ page }) => {
  await page.addInitScript(() => {
    const entries = Array.from({ length: 7 }, (_, index) => {
      const number = index + 1;
      const timestamp = new Date(Date.UTC(2026, 7, 20, 0, number)).toISOString();
      return {
        id: `saved-work-${number}/001-page`,
        slug: `saved-work-${number}`,
        folioKey: "001-page",
        workTitle: `《保留收藏 ${number}》`,
        passageLabel: `第 ${number} 页`,
        quoteLang: "zh-Hant",
        languageLabel: "汉文",
        pageHref: `/jingzang/saved-work-${number}/001-page`,
        resumeHref: `/jingzang/saved-work-${number}/001-page#foxue-resume=line-${number}`,
        locator: `line-${number}`,
        preview: `第 ${number} 条保留收藏的原文快照。`,
        pinned: true,
        firstReadAt: timestamp,
        lastReadAt: timestamp,
      };
    });
    window.localStorage.setItem("foxue:reading-shelf:v1", JSON.stringify({ version: 1, entries }));
  });

  await page.goto("/shufang#reading-shelf");
  const shelf = page.getByRole("region", { name: "离开，不等于从头再来。" });
  await expect(shelf.getByRole("heading", { name: "《保留收藏 1》", exact: true })).toBeVisible();
  await expect(shelf.getByRole("heading", { name: "《保留收藏 7》", exact: true })).toBeVisible();
  await expect(shelf.getByRole("button", { name: /^从书房移除/ })).toHaveCount(7);
  await expect(shelf.getByRole("button", { name: "取消收藏 《保留收藏 1》" })).toBeVisible();
  await shelf.getByRole("button", { name: "取消收藏 《保留收藏 1》" }).click();
  await expect(shelf.getByRole("status")).toHaveText("已取消收藏 《保留收藏 1》");
});

test("书房停留期间相对阅读时间会继续更新", async ({ page }) => {
  await page.clock.install({ time: new Date("2026-08-28T00:00:30.000Z") });
  await page.addInitScript(() => {
    const timestamp = "2026-08-28T00:00:00.000Z";
    window.localStorage.setItem("foxue:reading-shelf:v1", JSON.stringify({
      version: 1,
      entries: [{
        id: "clock-test/001-page",
        slug: "clock-test",
        folioKey: "001-page",
        workTitle: "《时间边界测试》",
        passageLabel: "第 1 页",
        quoteLang: "zh-Hant",
        languageLabel: "汉文",
        pageHref: "/jingzang/clock-test/001-page",
        resumeHref: "/jingzang/clock-test/001-page#foxue-resume=line-1",
        locator: "line-1",
        preview: "相对时间应在页面停留期间更新。",
        pinned: true,
        firstReadAt: timestamp,
        lastReadAt: timestamp,
      }],
    }));
  });

  await page.goto("/shufang#reading-shelf");
  const relativeTime = page.getByText("汉文 · 刚刚读过", { exact: true });
  await expect(relativeTime).toBeVisible();
  expect(await relativeTime.evaluate((element) => element.closest("[aria-live]")?.getAttribute("aria-live") ?? null))
    .toBeNull();
  await page.clock.fastForward(31_000);
  await expect(page.getByText("汉文 · 1 分钟前", { exact: true })).toBeVisible();
});

test("多语种卷页保存原文语种与稳定坐标", async ({ page }) => {
  await page.goto("/jingzang/dhammapada-pali/001-dhp1-20");

  const selected = await page.evaluate(() => {
    const target = document.querySelector<HTMLElement>("[data-study-segment-id]");
    const id = target?.dataset.studySegmentId;
    if (!target || !id) throw new Error("Expected a selectable Pali segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return id;
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.locator("blockquote")).toHaveAttribute("lang", "pi");
  await dock.getByRole("button", { name: /写研读笺/ }).click();
  await dock.getByPlaceholder("写给未来回到这里的自己……").fill("保留巴利原文语种，稍后再与汉译核对。");
  await dock.getByRole("button", { name: "保存研读笺" }).click();

  const storedNote = await page.evaluate(() => {
    const snapshot = JSON.parse(window.localStorage.getItem("foxue:study-notes:v1") ?? '{"notes":[]}');
    return snapshot.notes[0];
  });
  expect(storedNote).toEqual(expect.objectContaining({
    locator: selected,
    quoteLang: "pi",
    sourceHref: `/jingzang/dhammapada-pali/001-dhp1-20#${selected}`,
  }));

  const storedReading = await page.evaluate(() => {
    const snapshot = JSON.parse(
      window.localStorage.getItem("foxue:reading-shelf:v1") ?? '{"entries":[]}',
    );
    return snapshot.entries.find((entry: { id: string }) => entry.id === "dhammapada-pali/001-dhp1-20");
  });
  expect(storedReading).toEqual(expect.objectContaining({
    quoteLang: "pi",
    languageLabel: "巴利文",
    pageHref: "/jingzang/dhammapada-pali/001-dhp1-20",
  }));
});

test("旧锚点与规范锚点同名时仍从规范行段取文", async ({ page }) => {
  await page.goto("/jingzang/xinjing/001-0848c");

  const selected = await page.evaluate(() => {
    const id = "T0251.001.0848c08";
    const matchingIds = document.querySelectorAll(`#${CSS.escape(id)}`);
    const target = [...document.querySelectorAll<HTMLElement>("[data-study-segment-id]")].find((element) =>
      element.dataset.studySegmentId === id
      && element.querySelector("[data-source-text-equivalent]"),
    );
    const source = target?.querySelector<HTMLElement>("[data-source-text-equivalent]")?.textContent?.trim();
    if (!target || !source || matchingIds.length < 2) {
      throw new Error("Expected colliding legacy and canonical anchors for the stable line");
    }
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return { id, source };
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByText(`1 个行段 · ${selected.id}`, { exact: true })).toBeVisible();
  await expect(dock.locator("blockquote")).toHaveText(selected.source);
});

test("心经分享链接直接打开指定日并保持单一 canonical", async ({ page, request }) => {
  await page.goto("/xue/xinjing#day-5");
  await expect(page.getByRole("heading", { level: 2, name: "无所得，心无罣碍" })).toBeVisible();
  await expect(page.getByText("T0251.001.0848c13–15").first()).toBeVisible();
  await expect.poll(
    () => page.locator("#day-5").evaluate((element) => element.getBoundingClientRect().top),
  ).toBeLessThan(80);

  const response = await request.get("/xue/xinjing?day=5&utm_source=share");
  const html = await response.text();
  expect(normalizeUrl(extractHeadValue(html, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)))
    .toBe("https://www.foxue.ai/xue/xinjing");
  expect(html).toContain('\"@type\":\"LearningResource\"');
  expect(html).toContain("#day-7");
});

test("问经结果同时展示结论、范围和原典证据", async ({ page }) => {
  await page.goto("/wenjing");
  const question = "佛教里的空是什么意思？";
  await page.getByLabel("输入佛学问题").fill(question);
  await page.getByRole("button", { name: "查找证据" }).click();

  await expect(page.getByText("有充分来源").first()).toBeVisible();
  await expect(page.getByRole("heading", { name: /“空”不是虚无/ })).toBeVisible();
  await expect(page.getByText("范围与提醒")).toBeVisible();
  await expect(page.getByRole("heading", { name: "证据", exact: true })).toBeVisible();
  const sourceLink = page.getByRole("link", { name: /打开心经原文/ }).first();
  await expect(sourceLink).toBeVisible();
  await expect(sourceLink).toHaveAttribute("href", /\/jingzang\/xinjing\/001-0848c#/);
  expect(new URL(page.url()).search).toBe("");
  expect(page.url()).not.toContain(encodeURIComponent(question));
});

test("首页核对原句入口以标签页存储传递内容且不泄露到网址", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("tab", { name: "核对原句" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("色即是空，空即是色");
  await page.getByRole("button", { name: "核对出处" }).click();

  await page.waitForURL(/\/hedui$/);
  await expect(page.getByText("原句可核验", { exact: true })).toBeVisible();
  await expect(page.getByText("T0251.001.0848c07", { exact: true })).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
  expect(page.url()).not.toContain(encodeURIComponent("色即是空"));
});

test("说法核对明确区分原句、近似转述与当前证据不足", async ({ page }) => {
  await page.goto("/hedui");
  const input = page.getByLabel("输入要核对的佛学说法");

  await input.fill("诸恶莫作，诸善奉行，自净其意，是诸佛教");
  await page.getByRole("button", { name: "核对原句" }).click();
  await expect(page.getByText("原句可核验", { exact: true })).toBeVisible();
  await expect(page.getByText("T0210.002.0567b01", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "打开原句" })).toHaveAttribute(
    "href",
    "/jingzang/fajujing/002-0567b#T0210.002.0567b01",
  );

  await input.fill("无所住而生心");
  await page.getByRole("button", { name: "核对原句" }).click();
  await expect(page.getByText("找到近似原句", { exact: true })).toBeVisible();
  await expect(page.getByText(/底本原句多了“应”与“其”二字/)).toBeVisible();
  await expect(page.getByText("T0235.001.0749c22", { exact: true })).toBeVisible();

  await input.fill("佛说：不执着但要发心");
  await page.getByRole("button", { name: "核对原句" }).click();
  await expect(page.getByText("找到近似原句", { exact: true })).toBeVisible();
  await expect(page.getByText(/现代概括，不是底本原句/)).toBeVisible();

  const unsupported = "前世五百次的回眸，才换来今生的擦肩而过";
  await input.fill(unsupported);
  await page.getByRole("button", { name: "核对原句" }).click();
  await expect(page.getByText("当前证据不足", { exact: true })).toBeVisible();
  await expect(page.getByRole("heading", { name: "不要先把它标成“佛说”。" })).toBeVisible();
  await expect(page.getByText(/不能说：整部汉译、巴利、藏文或梵文佛典/)).toBeVisible();
  expect(new URL(page.url()).search).toBe("");

  await input.fill("色即是空，所以物质根本不存在");
  await page.getByRole("button", { name: "核对原句" }).click();
  await expect(page.getByText("当前证据不足", { exact: true })).toBeVisible();
});

test("说法核对忽略旧查询参数并通过可访问性检查", async ({ page }) => {
  await page.goto("/hedui?q=这是不应进入页面的私密说法");

  await expect(page.getByLabel("输入要核对的佛学说法")).toHaveValue("");
  await expect(page.getByText("这是不应进入页面的私密说法")).toHaveCount(0);

  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);
});

test("说法核对的五条证据链接均打开包含句首锚点的正确版页", async ({ request }) => {
  const targets = [
    ["/jingzang/xinjing/001-0848c", "T0251.001.0848c07"],
    ["/jingzang/jingangjing/001-0749c", "T0235.001.0749c22"],
    ["/jingzang/jingangjing/001-0752b", "T0235.001.0752b28"],
    ["/jingzang/fajujing/002-0567b", "T0210.002.0567b01"],
    ["/jingzang/xinjing/001-0848c", "T0251.001.0848c14"],
  ] as const;

  for (const [path, locator] of targets) {
    const response = await request.get(path);
    expect(response.ok(), `${path} 应可访问`).toBeTruthy();
    expect(await response.text()).toContain(`id="${locator}"`);
  }
});

test("空概念 Hub 区分传统边界并提供稳定原典入口", async ({ page, request }) => {
  await page.goto("/gainian/kong");

  await expect(page.getByRole("heading", { level: 1, name: /空.*不是一个.*脱离语境的答案/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "同一个汉字，不抹平三种文本层次。" })).toBeVisible();
  await expect(page.getByText("suñña · suññatā", { exact: true })).toBeVisible();
  await expect(page.getByText("中观 · 唯识 · 禅等", { exact: true })).toBeVisible();
  await expect(page.getByText("空 = 什么都不存在", { exact: true })).toBeVisible();

  const originalLinks = page.getByRole("link", { name: "站内稳定原文" });
  await expect(originalLinks).toHaveCount(4);
  await expect(originalLinks.nth(0)).toHaveAttribute(
    "href",
    "/jingzang/samyutta-nikaya-sn35/068-sn35-85-0001-0013#sn35.85:1.4",
  );
  await expect(originalLinks.nth(1)).toHaveAttribute(
    "href",
    "/jingzang/majjhima-nikaya-mn121/001-mn121-0001-0102#mn121:4.10",
  );
  await expect(originalLinks.nth(2)).toHaveAttribute(
    "href",
    "/jingzang/xinjing/001-0848c#T0251.001.0848c07",
  );

  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  const severe = accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  );
  expect(severe).toEqual([]);

  const sitemap = await request.get("/sitemap-hubs.xml");
  expect(sitemap.ok()).toBeTruthy();
  expect(await sitemap.text()).toContain("/gainian/kong");
});

test("主题层入口页列出当前概念 Hub 并提供稳定链接", async ({ page, request }) => {
  await page.goto("/gainian");

  await expect(page.getByRole("heading", { level: 1, name: /先进入主题层/ })).toBeVisible();
  await expect(page.locator(".task-card")).toHaveCount(10);
  await expect(page.locator('a[href="/gainian/kong"]')).toContainText("空");
  await expect(page.locator('a[href="/gainian/wuchang"]')).toContainText("无常");
  await expect(page.locator('a[href="/gainian/wuwo"]')).toContainText("无我");
  await expect(page.locator('a[href="/gainian/wuzhu"]')).toContainText("无住");
  await expect(page.locator('a[href="/gainian/guanxin"]')).toContainText("观心");
  await expect(page.locator('a[href="/gainian/yuanqi"]')).toContainText("缘起");
  await expect(page.locator('a[href="/gainian/sidi"]')).toContainText("四圣谛");
  await expect(page.locator('a[href="/gainian/bazhengdao"]')).toContainText("八正道");
  await expect(page.locator('a[href="/gainian/wuyun"]')).toContainText("五蕴");
  await expect(page.locator('a[href="/gainian/ku"]')).toContainText("苦");

  const sitemap = await request.get("/sitemap-hubs.xml");
  expect(sitemap.ok()).toBeTruthy();
  const body = await sitemap.text();
  expect(body).toContain("/gainian");
  expect(body).toContain("/gainian/wuchang");
  expect(body).toContain("/gainian/wuwo");
  expect(body).toContain("/gainian/wuzhu");
  expect(body).toContain("/gainian/guanxin");
  expect(body).toContain("/gainian/yuanqi");
  expect(body).toContain("/gainian/sidi");
  expect(body).toContain("/gainian/bazhengdao");
  expect(body).toContain("/gainian/wuyun");
  expect(body).toContain("/gainian/ku");
});

test("新增概念 Hub 给出边界与稳定原典入口", async ({ page }) => {
  await page.goto("/gainian/wuchang");
  await expect(page.getByRole("heading", { level: 1, name: /无常.*不是一句/ })).toBeVisible();
  await expect(page.getByText("未曾有一事，不被無常吞。")).toBeVisible();
  await expect(page.getByText("无常 = 悲观或倒霉预言", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/taisho-t0801/001-0745b#T0801.001.0745b24",
  );

  await page.goto("/gainian/wuwo");
  await expect(page.getByRole("heading", { level: 1, name: /无我.*不是把经验/ })).toBeVisible();
  await expect(page.getByText("汝等當知，色不是我，若是我者，色不應病及受苦惱。", { exact: false })).toBeVisible();
  await expect(page.getByText("无我 = 什么都不存在", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/taisho-t0102/001-0499c#T0102.001.0499c10",
  );

  await page.goto("/gainian/wuzhu");
  await expect(page.getByRole("heading", { level: 1, name: /无住.*不是退场/ })).toBeVisible();
  await expect(page.getByText("应无所住而生其心。", { exact: true })).toBeVisible();
  await expect(page.getByText("无住 = 什么都不要做", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/jingangjing/001-0749c#T0235.001.0749c22",
  );

  await page.goto("/gainian/guanxin");
  await expect(page.getByRole("heading", { level: 1, name: /观心.*不是压住情绪/ })).toBeVisible();
  await expect(page.getByText("心为法本，心尊心使；中心念恶，即言即行，罪苦自追，车轹于辙。")).toBeVisible();
  await expect(page.getByText("痛苦都是自己想出来的", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/fajujing/001-0559a#T0210.001.0562a13",
  );

  await page.goto("/gainian/yuanqi");
  await expect(page.getByRole("heading", { level: 1, name: /缘起.*不是宿命/ })).toBeVisible();
  await expect(page.getByText("缘起 = 宿命论", { exact: true })).toBeVisible();
  await expect(page.getByText("paṭiccasamuppāda", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" })).toHaveCount(4);
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/zaahanjing/010-0067a#T0099.010.0067a05",
  );

  await page.goto("/gainian/sidi");
  await expect(page.getByRole("heading", { level: 1, name: /四圣谛.*不是四句.*悲观结论/ })).toBeVisible();
  await expect(page.getByText("四圣谛 = 人生只有痛苦", { exact: true })).toBeVisible();
  await expect(page.getByText("知 · 遍知", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "站内稳定原文" })).toHaveCount(4);
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/zaahanjing/015-0104b#T0099.015.0104b15",
  );

  await page.goto("/gainian/bazhengdao");
  await expect(page.getByRole("heading", { level: 1, name: /八正道.*不是八条.*彼此孤立的清单/ })).toBeVisible();
  await expect(page.getByText("八正道 = 八项独立打卡", { exact: true })).toBeVisible();
  await expect(page.getByText("正思惟 · 正志", { exact: true })).toBeVisible();
  await expect(page.locator(".term-register article")).toHaveCount(8);
  await expect(page.getByRole("link", { name: "站内稳定原文" })).toHaveCount(5);
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/zaahanjing/028-0199a#T0099.028.0199a10",
  );

  await page.goto("/gainian/wuyun");
  await expect(page.getByRole("heading", { level: 1, name: /五蕴.*不是五个.*灵魂部件/ })).toBeVisible();
  await expect(page.getByText("五蕴 = 五个灵魂部件", { exact: true })).toBeVisible();
  await expect(page.getByText("pañcakkhandhā · pañcupādānakkhandhā", { exact: true })).toBeVisible();
  await expect(page.locator(".term-register article")).toHaveCount(5);
  await expect(page.getByRole("link", { name: "站内稳定原文" })).toHaveCount(5);
  await expect(page.getByRole("link", { name: "站内稳定原文" }).first()).toHaveAttribute(
    "href",
    "/jingzang/xinjing/001-0848c#T0251.001.0848c06",
  );

  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.goto("/gainian/ku");
  await expect(page.getByRole("heading", { level: 1, name: /苦.*不是对人生的.*悲观总判决/ })).toBeVisible();
  await expect(page.getByText("第二支箭说明心理痛苦都是自己选的", { exact: true })).toBeVisible();
  await expect(page.getByText("苦苦 · 行苦 · 坏苦", { exact: true })).toBeVisible();
  await expect(page.locator(".term-register article")).toHaveCount(4);
  await expect(page.getByRole("link", { name: "站内稳定原文" })).toHaveCount(4);
  await expect(page.getByRole("link", { name: "站内稳定原文" }).nth(1)).toHaveAttribute(
    "href",
    "/jingzang/samyutta-nikaya-sn56/011-sn56-11-0001-0060#sn56.11:4.2",
  );

  const sufferingViewport = page.viewportSize();
  const sufferingPageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(sufferingPageWidth).toBeLessThanOrEqual(sufferingViewport?.width ?? sufferingPageWidth);
  const sufferingAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(sufferingAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test("首页搜索建议与问经结果都能进入相关概念 Hub", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("空");
  const searchHubLink = page.getByRole("link", { name: "进入概念页", exact: true });
  await expect(searchHubLink).toBeVisible();
  await searchHubLink.click();
  await page.waitForURL(/\/gainian\/kong$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("佛教里的空是什么意思？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const askHubLink = page.getByRole("link", { name: /进入“空”概念 Hub/ });
  await expect(askHubLink).toBeVisible();
  await askHubLink.click();
  await page.waitForURL(/\/gainian\/kong$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("无常");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/wuchang$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("无常是不是悲观？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const impermanenceHubLink = page.getByRole("link", { name: /进入“无常”概念 Hub/ });
  await expect(impermanenceHubLink).toBeVisible();
  await impermanenceHubLink.click();
  await page.waitForURL(/\/gainian\/wuchang$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("无我");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/wuwo$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("无我是不是否定‘我’的存在？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const nonSelfHubLink = page.getByRole("link", { name: /进入“无我”概念 Hub/ });
  await expect(nonSelfHubLink).toBeVisible();
  await nonSelfHubLink.click();
  await page.waitForURL(/\/gainian\/wuwo$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("无住");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/wuzhu$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("无住是不是消极？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const nonAbidingHubLink = page.getByRole("link", { name: /进入“无住”概念 Hub/ });
  await expect(nonAbidingHubLink).toBeVisible();
  await nonAbidingHubLink.click();
  await page.waitForURL(/\/gainian\/wuzhu$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("烦恼生起时，怎样观察自己的心？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const mindHubLink = page.getByRole("link", { name: /进入“观心”概念 Hub/ });
  await expect(mindHubLink).toBeVisible();
  await mindHubLink.click();
  await page.waitForURL(/\/gainian\/guanxin$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("十二因缘");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/yuanqi$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("缘起是不是说一切都注定了？");
  await page.getByRole("button", { name: "查找证据" }).click();
  const dependentOriginationHubLink = page.getByRole("link", { name: /进入“缘起”概念 Hub/ });
  await expect(dependentOriginationHubLink).toBeVisible();
  await dependentOriginationHubLink.click();
  await page.waitForURL(/\/gainian\/yuanqi$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("苦集灭道");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/sidi$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("四圣谛是不是说人生只有痛苦？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/四圣谛不是四句悲观结论/)).toBeVisible();
  await expect(page.locator(".evidence-card")).toHaveCount(4);
  const fourTruthsHubLink = page.getByRole("link", { name: /进入“四圣谛”概念 Hub/ });
  await expect(fourTruthsHubLink).toBeVisible();
  await fourTruthsHubLink.click();
  await page.waitForURL(/\/gainian\/sidi$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("八支圣道");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/bazhengdao$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("八正道是八条独立规则吗？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
  await expect(page.locator(".evidence-card")).toHaveCount(4);
  const eightfoldPathHubLink = page.getByRole("link", { name: /进入“八正道”概念 Hub/ });
  await expect(eightfoldPathHubLink).toBeVisible();
  await eightfoldPathHubLink.click();
  await page.waitForURL(/\/gainian\/bazhengdao$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("五取蕴");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/wuyun$/);

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("《心经》中的五蕴是什么？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/五蕴不是五个灵魂部件/)).toBeVisible();
  await expect(page.locator(".evidence-card")).toHaveCount(4);
  const fiveAggregatesHubLink = page.getByRole("link", { name: /进入“五蕴”概念 Hub/ });
  await expect(fiveAggregatesHubLink).toBeVisible();
  await fiveAggregatesHubLink.click();
  await page.waitForURL(/\/gainian\/wuyun$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("三苦");
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/gainian\/ku$/);

  await page.goto("/");
  await page.getByRole("tab", { name: "查术语" }).click();
  await page.getByLabel("输入佛学问题、经名、句子或术语").fill("What is adukkhamasukha?");
  await expect(page.locator(".search-concept-hit")).toHaveCount(0);
  await page.getByRole("button", { name: "回到原典" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText("当前经藏样本尚不足以可靠回答这个问题", { exact: true })).toBeVisible();

  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("佛教说人生是苦，是在否定人生吗？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/苦不是对人生的悲观总判决/)).toBeVisible();
  await expect(page.locator(".evidence-card")).toHaveCount(4);
  const sufferingHubLink = page.getByRole("link", { name: /进入“苦”概念 Hub/ });
  await expect(sufferingHubLink).toHaveAttribute("href", "/gainian/ku");
});

test("五蕴问经兼容英文大小写并保留五蕴皆空的空义优先级", async ({ page }) => {
  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("What are the Five Aggregates?");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/五蕴不是五个灵魂部件/)).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“五蕴”概念 Hub/ })).toHaveAttribute(
    "href",
    "/gainian/wuyun",
  );

  await page.getByLabel("输入佛学问题").fill("五蕴皆空是什么意思？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/“空”不是虚无/)).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“空”概念 Hub/ })).toHaveAttribute(
    "href",
    "/gainian/kong",
  );
});

test("苦问经兼容英文并保留四谛与现实痛苦的既有路由", async ({ page }) => {
  await page.goto("/wenjing");
  await page.getByLabel("输入佛学问题").fill("What is Dukkha?");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/苦不是对人生的悲观总判决/)).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“苦”概念 Hub/ })).toHaveAttribute(
    "href",
    "/gainian/ku",
  );

  await page.getByLabel("输入佛学问题").fill("四圣谛是不是说人生只有痛苦？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/四圣谛不是四句悲观结论/)).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“四圣谛”概念 Hub/ })).toHaveAttribute(
    "href",
    "/gainian/sidi",
  );

  await page.getByLabel("输入佛学问题").fill("痛苦都是自己想出来的吗？");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText(/先看清心如何带动语言与行动/)).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“观心”概念 Hub/ })).toHaveAttribute(
    "href",
    "/gainian/guanxin",
  );

  await page.getByLabel("输入佛学问题").fill("What is adukkhamasukha?");
  await page.getByRole("button", { name: "查找证据" }).click();
  await expect(page.getByText("当前经藏样本尚不足以可靠回答这个问题", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: /进入“苦”概念 Hub/ })).toHaveCount(0);
});

test("旧查询参数不会被读取或显示", async ({ page }) => {
  await page.goto("/wenjing?q=这是不应进入页面的私密问题");

  await expect(page.getByLabel("输入佛学问题")).toHaveValue("");
  await expect(page.getByText("这是不应进入页面的私密问题")).toHaveCount(0);
});

test("经藏目录把检索与经典直达放在常见桌面首屏", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto("/jingzang");
  const quickEntry = page.getByRole("navigation", { name: "经典直达" });
  const quickLinks = [
    { name: "心经", href: "/jingzang/xinjing", contentId: "大正藏 T08, no. 251" },
    { name: "金刚经", href: "/jingzang/jingangjing", contentId: "大正藏 T08, no. 235" },
    { name: "法句经", href: "/jingzang/fajujing", contentId: "大正藏 T04, no. 210" },
    { name: "长阿含经", href: "/jingzang/changahanjing", contentId: "大正藏 T01, no. 1" },
  ];
  for (const item of quickLinks) {
    const link = quickEntry.getByRole("link", { name: item.name });
    await expect(link).toHaveAttribute("href", item.href);
    await expect(link).toHaveAttribute("data-analytics-content-id", item.contentId);
  }

  const searchBounds = await page.getByPlaceholder("输入经名、D／T 编号、EWTS 题名或译者").boundingBox();
  expect(searchBounds?.y).toBeLessThan(800);
});

test("同一作品的异译与译本可从作品页和经卷页直接发现", async ({ page }) => {
  await page.goto("/jingzang/jingangjing");
  const catalogNavigator = page.locator('[data-work-expression-navigator]');
  await expect(catalogNavigator).toHaveAttribute("data-work-expression-count", "7");
  await expect(catalogNavigator).toHaveAttribute("data-work-expression-variant", "catalog");
  await expect(catalogNavigator.getByRole("heading", { name: "同一作品，保留不同表达。" })).toBeVisible();
  await expect(catalogNavigator.locator("details")).not.toHaveAttribute("open", "");
  await catalogNavigator.getByText("查看全部").click();
  await expect(catalogNavigator.getByText("gbcr:work:vajracchedika-prajnaparamita")).toBeVisible();

  const gemmellLink = catalogNavigator.getByRole("link", { name: /金刚经 · Gemmell 英译/ });
  await expect(gemmellLink).toHaveAttribute("href", "/jingzang/gutenberg-en-diamond-gemmell");
  await expect(gemmellLink).toHaveAttribute("data-analytics-event", "scripture_expression_opened");
  await expect(gemmellLink).toHaveAttribute(
    "data-analytics-content-id",
    "Project Gutenberg eBook 64623 · Gemmell English translation · 1912",
  );
  const comparisonEntry = catalogNavigator.getByRole("link", { name: "七种表达主题对读" });
  await expect(comparisonEntry).toHaveAttribute("href", "/duidu/jingangjing");
  await expect(comparisonEntry).toHaveAttribute("data-analytics-event", "scripture_comparison_opened");
  await expect(catalogNavigator.getByRole("link")).toHaveCount(7);

  await page.goto("/jingzang/jingangjing/001-0748c");
  const readerNavigator = page.locator('[data-work-expression-variant="reader"]');
  await expect(readerNavigator).toHaveAttribute("data-work-expression-count", "7");
  await readerNavigator.getByText("查看全部").click();
  await expect(readerNavigator.getByRole("link", { name: /金刚经 · Gemmell 英译/ })).toBeVisible();

  await page.goto("/jingzang/derge-kangyur-d0017");
  await expect(page.locator('[data-work-expression-navigator]')).toHaveCount(0);

  await page.goto("/jingzang/nanchuan-digha-01");
  await expect(page.locator('[data-work-expression-navigator]')).toHaveCount(0);
});

test("心经七译可同屏切换并各自回到稳定原典且不伪造逐句对齐", async ({ page }) => {
  await page.goto("/jingzang/xinjing");
  const navigator = page.locator('[data-work-expression-navigator]');
  await navigator.getByText("查看全部").click();
  const comparisonEntry = navigator.getByRole("link", { name: "七译同屏对读" });
  await expect(comparisonEntry).toHaveAttribute("href", "/duidu/xinjing");
  await expect(comparisonEntry).toHaveAttribute("data-analytics-event", "scripture_comparison_opened");

  await comparisonEntry.click();
  await expect(page).toHaveURL(/\/duidu\/xinjing$/);
  await expect(page.getByRole("heading", { name: /七译同题.*不抹平差异/ })).toBeVisible();
  await expect(page.getByText("并排不是对齐", { exact: true })).toBeVisible();
  await expect(page.getByText("行高、位置相近或共用词语，都不构成段落对应关系。", { exact: false })).toBeVisible();

  const comparison = page.locator("[data-heart-sutra-comparison]");
  const left = comparison.locator('[data-comparison-side="left"]');
  const right = comparison.locator('[data-comparison-side="right"]');
  await expect(left).toHaveAttribute("data-comparison-edition", "xinjing");
  await expect(right).toHaveAttribute("data-comparison-edition", "taisho-t0250");
  await expect(left.getByText("大正藏 T08, no. 251", { exact: true })).toBeVisible();
  await expect(right.getByText("大正藏 T08, no. 250", { exact: true })).toBeVisible();
  await expect(page.getByText("它说明保存范围，不用于比较译文长短。", { exact: false })).toBeVisible();
  await expect(left.getByRole("link", { name: "跳到经文正文" })).toHaveAttribute(
    "href",
    "#comparison-left-T0251.001.0848c06",
  );
  await expect(left.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(72);
  await expect(right.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(23);

  const firstLeftLocator = left.locator('a[data-analytics-event="comparison_segment_opened"]').first();
  await expect(firstLeftLocator).toHaveAttribute("href", /\/jingzang\/xinjing\/001-0848a#T0251\.001\.0848a/);
  await expect(firstLeftLocator).toHaveAttribute("data-analytics-content-id", /^T0251\.001\.0848a/);

  await page.getByLabel("乙本：右侧文本表达").selectOption("taisho-t0257");
  await expect(right).toHaveAttribute("data-comparison-edition", "taisho-t0257");
  await expect(right.getByText("大正藏 T08, no. 257", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/left=xinjing&right=taisho-t0257/);

  await page.getByRole("button", { name: "交换甲本与乙本" }).click();
  await expect(left).toHaveAttribute("data-comparison-edition", "taisho-t0257");
  await expect(right).toHaveAttribute("data-comparison-edition", "xinjing");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("阿弥陀经双译按七个修学关口并读且引用可复用", async ({ page }) => {
  await page.goto("/duidu/amituojing");
  await expect(page.getByRole("heading", { level: 1, name: /同向净土.*不等于同一句/ })).toBeVisible();
  await expect(page.getByText("相关不等于对齐", { exact: true })).toBeVisible();
  await expect(page.getByText("不制造自动逐句对齐", { exact: false })).toBeVisible();

  const comparison = page.locator("[data-amituojing-comparison]");
  const loci = comparison.locator("[data-comparison-locus]");
  await expect(loci).toHaveCount(7);
  await expect(comparison.locator("[data-comparison-edition]")).toHaveCount(14);

  const firstLocus = loci.first();
  const primary = firstLocus.locator('[data-comparison-side="primary"]');
  const parallel = firstLocus.locator('[data-comparison-side="parallel"]');
  await expect(primary).toHaveAttribute("data-comparison-edition", "amituojing");
  await expect(parallel).toHaveAttribute("data-comparison-edition", "taisho-t0367");
  await expect(primary.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(3);
  await expect(parallel.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(6);
  await expect(primary.locator('a[data-analytics-event="comparison_segment_opened"]').first()).toHaveAttribute(
    "href",
    "/jingzang/amituojing/001-0346c#T0366.001.0346c10",
  );

  const holdingLocus = comparison.locator('[data-comparison-locus="day-6"]');
  await expect(holdingLocus.getByText("阿彌陀佛，執持名號，若一日、若二日、若三", { exact: true })).toBeVisible();
  await expect(holdingLocus.getByText("號、極樂世界功德莊嚴，聞已思惟，若一日夜，", { exact: true })).toBeVisible();
  await expect(holdingLocus.getByText("或二、或三、或四、或五、或六、或七，繫念不亂。是", { exact: true })).toBeVisible();

  await firstLocus.getByRole("button", { name: "复制本关口引用" }).click();
  await expect(firstLocus.getByRole("status")).toContainText(/已复制|未允许复制/);
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.foxue.ai/duidu/amituojing",
  );

  await page.evaluate(() => window.scrollTo(0, 0));
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("金刚经七种表达按阅读关口对读且每段可返回底本", async ({ page }) => {
  await page.goto("/duidu/jingangjing");
  await expect(page.getByRole("heading", { name: /不是把诸译.*排成同一句/ })).toBeVisible();
  await expect(page.getByText("关系不冒充对齐", { exact: true })).toBeVisible();
  await expect(page.getByText("主题同现不等于逐句对齐", { exact: false })).toBeVisible();

  const comparison = page.locator("[data-diamond-sutra-comparison]");
  const left = comparison.locator('[data-comparison-side="left"]');
  const right = comparison.locator('[data-comparison-side="right"]');
  await expect(left).toHaveAttribute("data-comparison-edition", "jingangjing");
  await expect(right).toHaveAttribute("data-comparison-edition", "taisho-t0239");
  await expect(left).toHaveAttribute("data-passage-locus", "question");
  await expect(right).toHaveAttribute("data-passage-locus", "question");
  await expect(left.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(5);
  await expect(right.locator('a[data-analytics-event="comparison_segment_opened"]')).toHaveCount(4);

  const firstLocator = left.locator('a[data-analytics-event="comparison_segment_opened"]').first();
  await expect(firstLocator).toHaveAttribute(
    "href",
    "/jingzang/jingangjing/001-0748c#T0235.001.0748c27",
  );
  await expect(firstLocator).toHaveAttribute("data-analytics-content-id", "T0235.001.0748c27");

  await page.getByRole("button", { name: /最后一偈，各译真的一样吗/ }).click();
  await expect(left).toHaveAttribute("data-passage-locus", "conditioned");
  await expect(left.getByText("「一切有為法，如夢、幻、泡、影，", { exact: true })).toBeVisible();
  await expect(right.getByText("「一切有為法，如星、翳、燈、幻，", { exact: true })).toBeVisible();
  await expect(page).toHaveURL(/locus=conditioned/);

  await page.getByLabel("乙本：右侧文本表达").selectOption("gutenberg-en-diamond-gemmell");
  await expect(right).toHaveAttribute("data-comparison-edition", "gutenberg-en-diamond-gemmell");
  await expect(right.getByText(/phenomena of life may be likened unto a dream/)).toBeVisible();
  await expect(right.locator("ol")).toHaveAttribute("lang", "en");
  await expect(page).toHaveURL(/right=gutenberg-en-diamond-gemmell&locus=conditioned/);

  await page.getByRole("button", { name: "交换甲本与乙本" }).click();
  await expect(left).toHaveAttribute("data-comparison-edition", "gutenberg-en-diamond-gemmell");
  await expect(right).toHaveAttribute("data-comparison-edition", "jingangjing");

  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
});

test("金刚经主题对读深链恢复版本与阅读关口且 canonical 不带状态参数", async ({ page }) => {
  await page.goto("/duidu/jingangjing?left=taisho-t0238&right=taisho-t0236a&locus=raft");
  const comparison = page.locator("[data-diamond-sutra-comparison]");
  await expect(comparison.locator('[data-comparison-side="left"]')).toHaveAttribute(
    "data-comparison-edition",
    "taisho-t0238",
  );
  await expect(comparison.locator('[data-comparison-side="right"]')).toHaveAttribute(
    "data-comparison-edition",
    "taisho-t0236a",
  );
  await expect(comparison.locator('[data-comparison-side="left"]')).toHaveAttribute(
    "data-passage-locus",
    "raft",
  );
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute(
    "href",
    "https://www.foxue.ai/duidu/jingangjing",
  );
});

test(selectionResearchEntryAnalyticsTestTitle, async ({ page }) => {
  const path = "/jingzang/jingangjing/001-0749c";
  const locator = "T0235.001.0749c22";
  const lastLocator = "T0235.001.0749c23";
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });
  await page.goto(path);

  const source = await page.evaluate(({ firstLocator, finalLocator }) => {
    const target = document.getElementById(firstLocator);
    const finalTarget = document.getElementById(finalLocator);
    const sourceText = [target, finalTarget].map((element) =>
      element?.querySelector<HTMLElement>("[data-source-text-equivalent]")?.textContent?.trim(),
    ).filter(Boolean).join("\n");
    if (!target || !finalTarget || !sourceText) {
      throw new Error(`Missing stable source range ${firstLocator}–${finalLocator}`);
    }
    const range = document.createRange();
    range.setStartBefore(target);
    range.setEndAfter(finalTarget);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
    return sourceText;
  }, { firstLocator: locator, finalLocator: lastLocator });

  const dock = await waitForFolioStudyDock(page);
  const entries = dock.locator("[data-selection-research-entries]");
  await expect(entries.getByText("从原文进入已审核研读入口", { exact: true })).toBeVisible();
  await expect(entries.getByText("同作品表达不等于本段已经逐句对齐。", { exact: false })).toBeVisible();

  const conceptLink = entries.getByRole("link", { name: "解释术语：无住" });
  await expect(conceptLink).toHaveAttribute("href", "/gainian/wuzhu");
  await expect(conceptLink).toHaveAttribute("data-analytics-event", "concept_opened");
  await expect(conceptLink).toHaveAttribute("data-analytics-location", "folio_selection");
  await expect(entries.getByRole("link", { name: /解释术语：空/ })).toHaveCount(0);

  const expressionsLink = entries.getByRole("link", { name: "查看异译／表达（7）" });
  await expect(expressionsLink).toHaveAttribute("href", "#work-expressions-jingangjing");
  const entriesAccessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(entriesAccessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await expressionsLink.click();
  await expect(dock).toHaveCount(0);
  await expect(page).toHaveURL(`${path}#work-expressions-jingangjing`);
  const navigator = page.locator("#work-expressions-jingangjing");
  await expect(navigator.locator("details")).toHaveAttribute("open", "");
  await expect(navigator.getByRole("link", { name: /金刚经 · Gemmell 英译/ })).toBeVisible();

  const analytics = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) =>
      call[0] === "event" && call[1] === "scripture_expression_navigator_opened",
    );
  });
  expect(analytics).toEqual([[
    "event",
    "scripture_expression_navigator_opened",
    {
      content_id: "jingangjing",
      expression_count: 7,
      entry_point: "folio_selection",
    },
  ]]);
  expect(JSON.stringify(analytics)).not.toContain(source);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/jingzang/jingangjing/001-0749a");
  await page.evaluate(() => {
    const target = document.getElementById("T0235.001.0749a16");
    if (!target) throw new Error("Missing spatial use of 虛空");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  const unsupportedDock = await waitForFolioStudyDock(page);
  await expect(unsupportedDock.getByRole("link", { name: /解释术语：/ })).toHaveCount(0);
  await expect(unsupportedDock.getByRole("link", { name: "查看异译／表达（7）" })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);

  await page.goto("/jingzang/taisho-t0208/002-0537a");
  await page.evaluate(() => {
    const target = document.getElementById("T0208.002.0537a09");
    if (!target) throw new Error("Missing spatial use of 無住");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  const spatialNoAbidingDock = await waitForFolioStudyDock(page);
  await expect(spatialNoAbidingDock.getByRole("link", { name: "解释术语：无住" })).toHaveCount(0);

  await page.goto("/jingzang/fajujing/001-0559a");
  await page.evaluate(() => {
    const target = document.getElementById("T0210.001.0559a10");
    if (!target) throw new Error("Missing grammatical use of 我所");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  const grammaticalDock = await waitForFolioStudyDock(page);
  await expect(grammaticalDock.getByRole("link", { name: "解释术语：无我" })).toHaveCount(0);

  await page.goto("/jingzang/zaahanjing/001-0002a");
  await page.evaluate(() => {
    const target = document.getElementById("T0099.001.0002a04");
    if (!target) throw new Error("Missing doctrinal use of 非我所");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });
  const nonSelfDock = await waitForFolioStudyDock(page);
  await expect(nonSelfDock.getByRole("link", { name: "解释术语：无我" })).toHaveAttribute(
    "href",
    "/gainian/wuwo",
  );
});

test("杂阿含缘起句可从选文进入受控概念页", async ({ page }) => {
  await page.goto("/jingzang/zaahanjing/010-0067a");
  await page.evaluate(() => {
    const target = document.getElementById("T0099.010.0067a05");
    if (!target) throw new Error("Missing dependent origination source line");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  const conceptLink = dock.getByRole("link", { name: "解释术语：缘起" });
  await expect(conceptLink).toHaveAttribute("href", "/gainian/yuanqi");
  await expect(conceptLink).toHaveAttribute("data-analytics-location", "folio_selection");
});

test("汉巴四谛任务句均可从选文进入受控概念页并带原文问经", async ({ page }) => {
  await page.goto("/jingzang/zaahanjing/015-0104b");
  await page.evaluate(() => {
    const target = document.getElementById("T0099.015.0104b16");
    if (!target) throw new Error("Missing four noble truths source line");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  const conceptLink = dock.getByRole("link", { name: "解释术语：四圣谛" });
  await expect(conceptLink).toHaveAttribute("href", "/gainian/sidi");
  await expect(conceptLink).toHaveAttribute("data-analytics-location", "folio_selection");

  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/四圣谛不是四句悲观结论/)).toBeVisible();
  await expect(
    page.locator("[data-question-source-context]").getByText("T0099.015.0104b16", { exact: true }),
  ).toBeVisible();

  await page.goto("/jingzang/samyutta-nikaya-sn56/011-sn56-11-0001-0060");
  await page.evaluate(() => {
    const target = document.getElementById("sn56.11:5.2");
    if (!target) throw new Error("Missing Pali four noble truths task segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const paliDock = await waitForFolioStudyDock(page);
  await expect(paliDock.getByRole("link", { name: "解释术语：四圣谛" })).toHaveAttribute(
    "href",
    "/gainian/sidi",
  );
  await paliDock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/四圣谛不是四句悲观结论/)).toBeVisible();
  await expect(
    page.locator("[data-question-source-context]").getByText("sn56.11:5.2", { exact: true }),
  ).toBeVisible();
});

test("汉巴八正道定义均可从选文进入受控概念页并带原文问经", async ({ page }) => {
  await page.goto("/jingzang/zaahanjing/028-0199a");
  await page.evaluate(() => {
    const target = document.getElementById("T0099.028.0199a11");
    if (!target) throw new Error("Missing Chinese eightfold path source line");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  const conceptLink = dock.getByRole("link", { name: "解释术语：八正道" });
  await expect(conceptLink).toHaveAttribute("href", "/gainian/bazhengdao");
  await expect(conceptLink).toHaveAttribute("data-analytics-location", "folio_selection");

  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
  await expect(
    page.locator("[data-question-source-context]").getByText("T0099.028.0199a11", { exact: true }),
  ).toBeVisible();

  await page.goto("/jingzang/samyutta-nikaya-sn45/008-sn45-8-0001-0044");
  await page.evaluate(() => {
    const target = document.getElementById("sn45.8:5.1");
    if (!target) throw new Error("Missing Pali eightfold path source segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const paliDock = await waitForFolioStudyDock(page);
  await expect(paliDock.getByRole("link", { name: "解释术语：八正道" })).toHaveAttribute(
    "href",
    "/gainian/bazhengdao",
  );
  await paliDock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
  await expect(
    page.locator("[data-question-source-context]").getByText("sn45.8:5.1", { exact: true }),
  ).toBeVisible();
});

test("SN 45.8 定义正文与八支实际变格均可进入八正道概念页并带原文问经", async ({ page }) => {
  for (const segmentId of ["sn45.8:3.2", "sn45.8:8.2", "sn45.8:7.2", "sn45.8:10.6"]) {
    await page.goto("/jingzang/samyutta-nikaya-sn45/008-sn45-8-0001-0044");
    await page.evaluate((id) => {
      const target = document.getElementById(id);
      if (!target) throw new Error(`Missing inflected eightfold path segment: ${id}`);
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    }, segmentId);

    const dock = await waitForFolioStudyDock(page);
    await expect(dock.getByRole("link", { name: "解释术语：八正道" })).toHaveAttribute(
      "href",
      "/gainian/bazhengdao",
    );
    await dock.getByRole("button", { name: "问这段" }).click();
    await page.waitForURL(/\/wenjing$/);
    await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
    await expect(
      page.locator("[data-question-source-context]").getByText(segmentId, { exact: true }),
    ).toBeVisible();
  }
});

test("汉巴八正道名称行均提供概念入口", async ({ page }) => {
  await page.goto("/jingzang/zaahanjing/028-0199a");
  await page.evaluate(() => {
    const target = document.getElementById("T0099.028.0199a10");
    if (!target) throw new Error("Missing Chinese eightfold path naming line");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const chineseDock = await waitForFolioStudyDock(page);
  await expect(chineseDock.getByRole("link", { name: "解释术语：八正道" })).toHaveAttribute(
    "href",
    "/gainian/bazhengdao",
  );

  await page.goto("/jingzang/samyutta-nikaya-sn45/008-sn45-8-0001-0044");
  await page.evaluate(() => {
    const target = document.getElementById("sn45.8:2.1");
    if (!target) throw new Error("Missing Pali eightfold path naming segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const paliDock = await waitForFolioStudyDock(page);
  await expect(paliDock.getByRole("link", { name: "解释术语：八正道" })).toHaveAttribute(
    "href",
    "/gainian/bazhengdao",
  );

  await page.evaluate(() => {
    const target = document.getElementById("sn45.8:1.2");
    if (!target) throw new Error("Missing accusative Pali eightfold path introduction");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const paliIntroductionDock = await waitForFolioStudyDock(page);
  await expect(
    paliIntroductionDock.getByRole("link", { name: "解释术语：八正道" }),
  ).toHaveAttribute("href", "/gainian/bazhengdao");
  await paliIntroductionDock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
  await expect(
    page.locator("[data-question-source-context]").getByText("sn45.8:1.2", { exact: true }),
  ).toBeVisible();
});

test("中英八正道明确别名的选文入口与问经答案保持一致", async ({ page }) => {
  const cases = [
    {
      href: "/jingzang/suttacentral-benshi-jing-t0765/127-t765-127-0001-0030",
      segmentId: "t765.127:1.11",
    },
    {
      href: "/jingzang/suttacentral-en-kp/004-kp4-0001-0022",
      segmentId: "kp4:8.2",
    },
    {
      href: "/jingzang/suttacentral-t1548/025-t1548-4-0121-0240",
      segmentId: "t1548.4:123.0",
    },
  ];

  for (const item of cases) {
    await page.goto(item.href);
    await page.evaluate((segmentId) => {
      const target = document.getElementById(segmentId);
      if (!target) throw new Error(`Missing explicit eightfold path alias: ${segmentId}`);
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    }, item.segmentId);

    const dock = await waitForFolioStudyDock(page);
    await expect(dock.getByRole("link", { name: "解释术语：八正道" })).toHaveAttribute(
      "href",
      "/gainian/bazhengdao",
    );
    await dock.getByRole("button", { name: "问这段" }).click();
    await page.waitForURL(/\/wenjing$/);
    await expect(page.getByText(/八正道不是八条孤立规则/)).toBeVisible();
    await expect(
      page.locator("[data-question-source-context]").getByText(item.segmentId, { exact: true }),
    ).toBeVisible();
  }
});

test("汉巴五蕴名目与定义段均可从选文进入五蕴页并带原文问经", async ({ page }) => {
  const cases = [
    {
      href: "/jingzang/xinjing/001-0848c",
      segmentId: "T0251.001.0848c06",
    },
    {
      href: "/jingzang/taisho-t0102/001-0499c",
      segmentId: "T0102.001.0499c23",
    },
    {
      href: "/jingzang/samyutta-nikaya-sn22/048-sn22-48-0001-0021",
      segmentId: "sn22.48:1.4",
    },
    {
      href: "/jingzang/samyutta-nikaya-sn22/079-sn22-79-0001-0120",
      segmentId: "sn22.79:3.2",
    },
  ];

  for (const item of cases) {
    await page.goto(item.href);
    await page.evaluate((segmentId) => {
      const target = document.getElementById(segmentId);
      if (!target) throw new Error(`Missing five aggregates source segment: ${segmentId}`);
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    }, item.segmentId);

    const dock = await waitForFolioStudyDock(page);
    await expect(dock.getByRole("link", { name: "解释术语：五蕴" })).toHaveAttribute(
      "href",
      "/gainian/wuyun",
    );
    await dock.getByRole("button", { name: "问这段" }).click();
    await page.waitForURL(/\/wenjing$/);
    await expect(page.getByText(/五蕴不是五个灵魂部件/)).toBeVisible();
    await expect(
      page.locator("[data-question-source-context]").getByText(item.segmentId, { exact: true }),
    ).toBeVisible();
  }
});

test("其他经中的单个 rūpa 不会被误标成整套五蕴", async ({ page }) => {
  await page.goto("/jingzang/samyutta-nikaya-sn22/059-sn22-59-0001-0059");
  await page.evaluate(() => {
    const target = document.getElementById("sn22.59:2.1");
    if (!target) throw new Error("Missing standalone rupa segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByRole("link", { name: "解释术语：五蕴" })).toHaveCount(0);
  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/五蕴不是五个灵魂部件/)).toHaveCount(0);
  await expect(
    page.locator("[data-question-source-context]").getByText("sn22.59:2.1", { exact: true }),
  ).toBeVisible();
});

test("三苦与两箭原段可进入苦专题并保留选文上下文", async ({ page }) => {
  const cases = [
    {
      href: "/jingzang/samyutta-nikaya-sn38/014-sn38-14-0001-0017",
      segmentId: "sn38.14:1.4",
    },
    {
      href: "/jingzang/samyutta-nikaya-sn36/006-sn36-6-0001-0063",
      segmentId: "sn36.6:1.6",
    },
  ];

  for (const item of cases) {
    await page.goto(item.href);
    await page.evaluate((segmentId) => {
      const target = document.getElementById(segmentId);
      if (!target) throw new Error(`Missing suffering source segment: ${segmentId}`);
      const range = document.createRange();
      range.selectNodeContents(target);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
      document.dispatchEvent(new Event("selectionchange"));
    }, item.segmentId);

    const dock = await waitForFolioStudyDock(page);
    await expect(dock.getByRole("link", { name: "解释术语：苦" })).toHaveAttribute(
      "href",
      "/gainian/ku",
    );
    await dock.getByRole("button", { name: "问这段" }).click();
    await page.waitForURL(/\/wenjing$/);
    await expect(page.getByText(/苦不是对人生的悲观总判决/)).toBeVisible();
    await expect(
      page.locator("[data-question-source-context]").getByText(item.segmentId, { exact: true }),
    ).toBeVisible();
  }
});

test("其他经中的单个 dukkha 不会被误标成整套苦专题", async ({ page }) => {
  await page.goto("/jingzang/samyutta-nikaya-sn22/059-sn22-59-0001-0059");
  await page.evaluate(() => {
    const target = document.getElementById("sn22.59:6.5");
    if (!target) throw new Error("Missing standalone dukkha segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByRole("link", { name: "解释术语：苦" })).toHaveCount(0);
  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/苦不是对人生的悲观总判决/)).toHaveCount(0);
  await expect(
    page.locator("[data-question-source-context]").getByText("sn22.59:6.5", { exact: true }),
  ).toBeVisible();
});

test("非八正道经中的初禅公式不会被误标为八正道", async ({ page }) => {
  await page.goto("/jingzang/anguttara-nikaya-an9/046-an9-45-0001-0012");
  await page.evaluate(() => {
    const target = document.getElementById("an9.45:2.1");
    if (!target) throw new Error("Missing generic first-jhana segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByRole("link", { name: "解释术语：八正道" })).toHaveCount(0);

  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/八正道不是八条孤立规则/)).toHaveCount(0);
  await expect(
    page.locator("[data-question-source-context]").getByText("an9.45:2.1", { exact: true }),
  ).toBeVisible();
});

test("其他分类法中的八支词不会被当作整条八正道的直接证据", async ({ page }) => {
  await page.goto("/jingzang/digha-nikaya-dn33/004-dn33-0361-0480");
  await page.evaluate(() => {
    const target = document.getElementById("dn33:1.11.139");
    if (!target) throw new Error("Missing DN 33 four-dhamma taxonomy segment");
    const range = document.createRange();
    range.selectNodeContents(target);
    const selection = window.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    document.dispatchEvent(new Event("selectionchange"));
  });

  const dock = await waitForFolioStudyDock(page);
  await expect(dock.getByRole("link", { name: "解释术语：八正道" })).toHaveCount(0);
  await dock.getByRole("button", { name: "问这段" }).click();
  await page.waitForURL(/\/wenjing$/);
  await expect(page.getByText(/八正道不是八条孤立规则/)).toHaveCount(0);
  await expect(
    page.locator("[data-question-source-context]").getByText("dn33:1.11.139", { exact: true }),
  ).toBeVisible();
});

test("经藏目录以服务端分页支持元数据检索与语种筛选", async ({ page, request }) => {
  await page.goto("/jingzang");
  await expect(page.getByText(/4144 个完整文本/)).toBeVisible();
  await expect(page.locator(".sutra-row")).toHaveCount(60);
  await expect(page.getByRole("link", { name: "第 66 页" })).toHaveAttribute("href", "/jingzang/page/66");

  const search = page.getByPlaceholder("输入经名、D／T 编号、EWTS 题名或译者");
  await search.fill("'dul ba gzhi/");
  await page.getByRole("button", { name: "检索" }).click();
  await page.waitForURL(/\/jingzang\/sousuo\?q=/);
  await expect(page.getByText(/找到 1 个文本表达/)).toBeVisible();
  await expect(page.getByRole("link", { name: "阅读德格《甘珠尔》D1" })).toBeVisible();

  await page.goto("/jingzang");
  await page.getByRole("link", { name: "藏文" }).click();
  await page.waitForURL(/\/jingzang\/sousuo\?language=tibetan/);
  await expect(page.getByText(/找到 1122 个文本表达/)).toBeVisible();
  await expect(page.locator(".sutra-row")).toHaveCount(60);

  await page.goto("/jingzang");
  await page.getByRole("link", { name: "英文" }).click();
  await page.waitForURL(/\/jingzang\/sousuo\?language=english/);
  await expect(page.getByText(/找到 259 个文本表达/)).toBeVisible();
  await expect(page.getByRole("link", { name: /法句经（Sujato 英译）/ })).toBeVisible();

  await page.goto("/jingzang/page/2");
  await expect(page.getByRole("heading", { level: 1, name: /经藏目录.*第 2 页/ })).toBeVisible();
  await expect(page.locator(".sutra-row")).toHaveCount(60);
  await expect(page.locator(".sutra-row__index").first()).toHaveText("61");

  const response = await request.get("/jingzang");
  const html = await response.text();
  expect(Buffer.byteLength(html)).toBeLessThan(400_000);
});

test("卷页具有独立标题、H1、规范网址与分享元数据", async ({ page }) => {
  const path = "/jingzang/fajujing/001-0559a";
  await page.goto(path);

  await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("法句经");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("大正藏 0559a");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://www.foxue.ai${path}`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://www.foxue.ai${path}`);
  await expect(page.locator('meta[property="og:title"]')).toHaveAttribute("content", /法句经/);
  await expect(page.locator('meta[name="twitter:title"]')).toHaveAttribute("content", /法句经/);
  await expect(page).toHaveTitle(/法句经.*｜foxue\.ai$/);
  expect((await page.title()).length).toBeLessThanOrEqual(60);
});

test("南传汉译卷页使用南傳标签且 JSON-LD 记为汉文", async ({ page, request }) => {
  const path = "/jingzang/nanchuan-digha-01/001-0001a";
  await page.goto(path);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("南傳 0001a");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("大正藏");
  await expect(page.getByText("汉文", { exact: true }).first()).toBeVisible();

  const html = await (await request.get("/jingzang/nanchuan-digha-01")).text();
  const graph = extractJsonLdItems(html);
  expect(graph.some((item) => item && typeof item === "object" && (item as { inLanguage?: string }).inLanguage === "zh-Hant")).toBeTruthy();
});

test("赵城与房山汉译卷页不使用大正藏标签", async ({ page }) => {
  await page.goto("/jingzang/zhaochen-sanghata-a1504/002-0353b");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("趙城金藏 0353b");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("大正藏");

  await page.goto("/jingzang/fangshan-yinguo-benqi/001-0476a");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("房山石經 0476a");
  await expect(page.getByRole("heading", { level: 1 })).not.toContainText("大正藏");
});

test("经目页标题不重复品牌后缀并保持自指元数据", async ({ page }) => {
  const path = "/jingzang/xinjing";
  await page.goto(path);

  await expect(page.getByRole("heading", { level: 1 })).toContainText("般若波罗蜜多心经");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", `https://www.foxue.ai${path}`);
  await expect(page.locator('meta[property="og:url"]')).toHaveAttribute("content", `https://www.foxue.ai${path}`);
  await expect(page).toHaveTitle("般若波罗蜜多心经原文与目录｜foxue.ai");
});

test("广告汉文佛说经目页收录可检索原文且不以 CBETA 为作者", async ({ page }) => {
  await page.goto("/jingzang/xinjing");
  await expect(page.locator("#yuanwen")).toContainText("觀自在菩薩");
  await expect(page.locator("#yuanwen")).toContainText("色不異空");
  const xinjingWork = extractJsonLdItems(await page.content()).find((item) => (
    item && typeof item === "object" && (item as { "@id"?: string })["@id"] === "https://www.foxue.ai/jingzang/xinjing#work"
  )) as { author?: unknown; translator?: { name?: string } } | undefined;
  expect(xinjingWork?.author).toBeUndefined();
  expect(xinjingWork?.translator?.name).toContain("玄奘");

  await page.goto("/jingzang/jingangjing");
  await expect(page.locator("#yuanwen")).toContainText("如是我聞");
  const jingangWork = extractJsonLdItems(await page.content()).find((item) => (
    item && typeof item === "object" && (item as { "@id"?: string })["@id"] === "https://www.foxue.ai/jingzang/jingangjing#work"
  )) as { author?: unknown } | undefined;
  expect(jingangWork?.author).toBeUndefined();

  await page.goto("/jingzang/fajujing");
  await expect(page.locator("#yuanwen")).toContainText("諸惡莫作");
  await expect(page.locator("#yuanwen")).toContainText("心為法本");

  await page.goto("/jingzang/daboruo-jing");
  await expect(page.locator("#yuanwen")).toContainText("如是我聞");
  await expect(page.locator("#yuanwen")).toContainText("开卷原文");
  await expect(page.locator("#yuanwen")).not.toContainText("完整原文 · 本页阅读");
});

test("经文分册页不会预取沉重的经藏目录 RSC", async ({ page }) => {
  const prefetchedRscPaths: string[] = [];

  page.on("request", (request) => {
    const url = new URL(request.url());
    if (url.searchParams.has("_rsc")) {
      prefetchedRscPaths.push(url.pathname);
    }
  });

  await page.goto("/jingzang/xinjing/001-0848c");
  await expect(page.getByRole("link", { name: /返回文本目录/ })).toBeVisible();
  await page.waitForTimeout(1500);

  expect(prefetchedRscPaths.filter((pathname) => pathname === "/jingzang")).toEqual([]);
});

test("站点地图公开全部目录分页且不伪造统一更新时间", async ({ request }) => {
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("https://www.foxue.ai/jingzang/page/65");
  expect(sitemap).not.toContain("<lastmod>");
});

test("覆盖登记册拒绝伪造全球百分比并公开可复算 API", async ({ page, request }) => {
  await page.goto("/fugai");

  await expect(page.getByRole("heading", { level: 1, name: /先把世界的佛典/ })).toBeVisible();
  await expect(page.getByText("尚不可声明")).toBeVisible();
  await expect(page.getByText("“—” 表示尚未测量，不表示 0。")).toBeVisible();
  await expect(page.getByText("5,005")).toBeVisible();
  await expect(page.getByText("7,584")).toBeVisible();
  await expect(page.getByText("1,114").first()).toBeVisible();
  await expect(page.getByText("486").first()).toBeVisible();
  await expect(page.getByText("417").first()).toBeVisible();
  await expect(page.getByText("15,069").first()).toBeVisible();
  await expect(page.getByText("藏文多版本目录")).toBeVisible();
  await expect(page.getByText("rKTs 核心编号候选连接")).toBeVisible();
  await expect(page.getByText("跨目录标识对齐")).toBeVisible();
  await expect(page.getByText("SuttaCentral 汉—巴平行证据")).toBeVisible();
  await expect(page.getByText("汉—巴作品裁决队列")).toBeVisible();
  await expect(page.getByText("梵文逐文件权利审计")).toBeVisible();
  await expect(page.getByText("梵文与俗语受控原文")).toBeVisible();
  await expect(page.getByText("巴利律藏受控原文")).toBeVisible();
  await expect(page.getByText("巴利论藏七论受控原文")).toBeVisible();
  await expect(page.getByText("古汉译 ROOT 受控见证")).toBeVisible();
  await expect(page.getByText("德格甘珠尔固定全文见证")).toBeVisible();
  await expect(page.getByText("佛陀教说范围规则审计")).toBeVisible();
  await expect(page.getByText("全球分母治理队列")).toBeVisible();

  const response = await request.get("/api/v1/corpus/coverage");
  expect(response.ok()).toBeTruthy();
  const coverage = await response.json();
  const homeResponse = await request.get("/");
  expect(homeResponse.ok()).toBeTruthy();
  const healthResponse = await request.get("/api/health");
  expect(healthResponse.ok()).toBeTruthy();
  expect(healthResponse.headers()["x-robots-tag"]).toBe("noindex, nofollow");
  const health = await healthResponse.json();
  expect(health.capabilities.corpusRegistry).toBe(
    `v${coverage.generatedFrom.registryVersion}-public-draft`,
  );
  expect(health.capabilities.corpusBackend).toMatch(/partitioned_local/);
  expect(health.release).toMatchObject({
    sourceCommitSha: expect.stringMatching(/^[0-9a-f]{7,40}$/i),
    sourceCommitShortSha: expect.stringMatching(/^[0-9a-f]{7,12}$/i),
    sourceCommitRef: expect.any(String),
  });
  expect(["vercel_system_env", "git_fallback"]).toContain(health.release.provenanceSource);
  expect(homeResponse.headers()["x-foxue-source-commit"]).toBe(health.release.sourceCommitSha);
  expect(homeResponse.headers()["x-foxue-source-ref"]).toBe(health.release.sourceCommitRef);
  if (health.release.deploymentId) {
    expect(homeResponse.headers()["x-foxue-deploy-id"]).toBe(health.release.deploymentId);
  }
  expect(homeResponse.headers()["x-foxue-deploy-env"]).toBeTruthy();
  expect(coverage.claim.publishable).toBe(false);
  expect(coverage.globalDenominators.catalogWorks).toBeNull();
  expect(coverage.globalPercentages.catalog).toBeNull();
  expect(coverage.candidateInventory).toMatchObject({
    denominatorReady: false,
    totalSourceRecords: 30797,
  });
  expect(coverage.candidateInventory.buddhaWordScopeAudit).toMatchObject({
    registeredWorksAudited: 3396,
    registeredWorksUnclassified: 0,
    ruleClassifiedWorks: 3396,
    independentExpertApprovedWorks: 0,
    strictSutraCandidateWorks: 1304,
    strictSutraCandidateWorksWithFullSource: 1303,
    categoryCounts: {
      canonical_abhidhamma_or_treatise_not_strict_sutra: 168,
      canonical_vinaya_not_strict_sutra: 97,
    },
    strictScopeDecisionCounts: {
      excluded_from_strict_sutra_denominator: 761,
      excluded_non_buddhist_reference: 9,
      included_candidate: 1302,
      included_candidate_requires_identity_review: 2,
      scope_policy_and_item_review_required: 212,
      scope_policy_required: 1110,
    },
    globalDenominatorImpact: "none_until_scope_policy_identity_deduplication_and_independent_review",
  });
  expect(coverage.generatedFrom.registryVersion).toBe("6.27.0");
  expect(coverage.candidateInventory.globalDenominatorGovernance).toMatchObject({
    status: "public_draft_not_publishable",
    standardVersion: "0.1.0",
    frozenSources: 7,
    frozenCandidateRecords: 30797,
    externalGapsRegistered: 7,
    sourceUniverseReady: false,
    registeredWorksQueued: 3377,
    priorityCounts: { P0: 2, P1: 212, P2: 1102, P3: 1291, P4: 770 },
    minimumIndependentReviewsPerLane: 2,
    independentHumanDecisions: 0,
    independentlyApprovedWorks: 0,
    adjudicatedItems: 0,
    automaticDenominatorChanges: 0,
  });
  expect(coverage.candidateInventory.globalDenominatorGovernance.publicationGates).toHaveLength(8);
  expect(coverage.localHoldings).toMatchObject({
    registeredWorks: 3396,
    registeredExpressions: 4190,
    fullSourceTextWorks: 3369,
    fullSourceTextExpressions: 4144,
    stableSegments: 5945851,
    structureVerifiedWorks: 3396,
  });
  expect(coverage.candidateInventory.dergeKangyurFullTextWitness).toMatchObject({
    denominator: 1122,
    controlled: 1122,
    percentage: 100,
    linkedWorkCandidates: 851,
    volumes: 102,
    sourceBytes: 298719357,
    stableSegments: 458913,
    readingUnits: 66397,
  });
  expect(coverage.candidateInventory.suttacentralIndicRoots).toMatchObject({
    controlledWorks: 3,
    controlledExpressions: 3,
    controlledRootRecords: 24,
    controlledRootBytes: 216385,
    stableSegments: 1909,
    filesApprovedForReadingAndRetrieval: 24,
    filesApprovedForModelTraining: 0,
    sanskritRootFiles: 2,
    prakritRootFiles: 22,
    omittedEmptyEditorialPlaceholderSegments: 1,
  });
  expect(coverage.candidateInventory.suttacentralPaliRootPilot).toMatchObject({
    denominator: 7288,
    controlled: 7288,
    percentage: 100,
    controlledBytes: 40689597,
    controlledWorks: 286,
  });
  expect(coverage.candidateInventory.suttacentralPaliAbhidhammaRoot).toMatchObject({
    denominator: 1102,
    controlled: 1102,
    percentage: 100,
    controlledBytes: 11192917,
    controlledWorks: 7,
    controlledExpressions: 7,
    stableSegments: 88414,
    omittedEmptySegments: 0,
    filesApprovedForReadingAndRetrieval: 1102,
    filesApprovedForModelTraining: 0,
  });
  expect(coverage.candidateInventory.suttacentralClassicalChineseRoots).toMatchObject({
    denominator: 272,
    controlled: 272,
    percentage: 100,
    controlledBytes: 2922861,
    stableSegments: 38644,
    completeExpressions: 4,
    partialWitnessGroups: 3,
    existingWorksReused: 7,
    newWorksCreated: 0,
    filesApprovedForModelTraining: 0,
  });
  expect(coverage.candidateInventory.suttacentralSujatoEnglish).toMatchObject({
    controlledExpressions: 254,
    attachedExistingWorks: 254,
    newWorks: 0,
    sourceRecords: 3439,
    stableSegments: 113491,
    sourceBytes: 10715938,
    filesApprovedForReadingAndRetrieval: 3439,
    filesApprovedForModelTraining: 0,
  });
  expect(coverage.candidateInventory.suttacentralSujatoEnglishKn).toMatchObject({
    controlledExpressions: 5,
    attachedExistingWorks: 5,
    attachedUids: ["iti", "snp", "ud", "kp", "cp"],
    newWorks: 0,
    sourceRecords: 309,
    stableSegments: 12524,
    sourceBytes: 824746,
    filesApprovedForReadingAndRetrieval: 309,
    filesApprovedForModelTraining: 0,
  });
  expect(coverage.candidateInventory.chineseSutraRecordSubset).toMatchObject({
    denominator: 2471,
    controlled: 2471,
    percentage: 100,
    sourceBytes: 855499447,
    controlledBytes: 855499447,
    bytePercentage: 100,
    t22InventorySha256: "bdb1785232734284e3e10484ff8b2aa7aa0d092c4fa0faaa374f3ff84ac7196d",
    t23InventorySha256: "ebdf1dcea2dbb5cc16e8e1106d9d49e8c5836313a739efdc0f978cf8f44c53c8",
    t24InventorySha256: "3877b903a827bf8023699d63f54555f34aa77a2381aea35049fd0df631fb56b5",
    t25InventorySha256: "84355632ad64186d56ade349561028ac4bce2e3020e51d373a469df0fdafe391",
    t26InventorySha256: "006bedf4dd5b28ff0d1c2de5e87224f6bae7b93b187fb86e9b26cedef8a3ccf9",
    t27InventorySha256: "4154778df251623c7d3fed77a72307471d6e1d25db3b99e3a942e7410fd75907",
    t28InventorySha256: "33f6555b386a3afa17ab24cad128a3f2264c3373f25cd8ae18037a753fd23679",
    t29InventorySha256: "fbab8cbb8bb0770c128cce4e3d34749bbeb5dd53c47f6bb20a1e8948bb4b925e",
    t46InventorySha256: "bedc2a988c43e7af5889a62d743f4eabd622dfcd9c59cf35ff1e9e86c9c9b045",
    t47InventorySha256: "aa093ac59f8c91e8d8c6c5fc4e2dcc3d4b7b862b17a8e00a167dbc540e79a8f4",
    t48InventorySha256: "ad95ac51f6e32b0b0c5073306f7211b8a3bc800459a764125707c1653fa4002b",
    t49InventorySha256: "0f92e34f3ba4576e21c2ae4112c1930006cd301ec972ba3fe12e42c40f5fb1f4",
    t50InventorySha256: "66cfbfc0a258c4f893dec14577d0d62c891176686066e26643abba92851df7ad",
    t51InventorySha256: "aca7eb33bc36ea403998c747b70fec5c790c8e029c7bba83a61ce757b7892951",
    t52InventorySha256: "574dd7c466747a7777488fe40ecf8c2ddb2e1b71d0637bd49f73cdc23cd7916a",
    t53InventorySha256: "ebe99cb171dae4f820997ae20bc6b60a2760c3031757df7e78e0a1d47386dbf3",
    t54InventorySha256: "fa445094b7bfe4f80c80deddb519fd12276f281bba54f87bc1d5814e437bbdd5",
    t55InventorySha256: "86a05a20d2884b3aaa77ab4b5f6061cdd9fa3a423bd91a2799a5c3a648a7f7d8",
    t85InventorySha256: "63ddc4f9d83530d741af5088045f20ec7588440b4f878a86fd83770662034523",
    t30InventorySha256: "dda6b9612df5cb08b0900eca6a76726aa421c1a6c92923d612add7b3fccc2839",
    t31InventorySha256: "9efd4f5897ef47c36e5310b9263dfa515483fa6c713433555a899e12a63566ca",
    t32InventorySha256: "7f4aae2c0ab97ffdf872ec72705acf05f9ef6dcd0d42f12e9756c9465ca670f7",
    t33InventorySha256: "3556eb927dd4bbc00229fb5c8c45208f26c14a92838ddcfb7a33b7a20784e174",
    t34InventorySha256: "0e5bca400777a5f819f1d6809f5e803e1ce657dc699bfea37da15d2b83c7a8fb",
    t35InventorySha256: "ad6ba047693f8d7693df43e204d5c55c9d8924e825e1d54fb7924cafb6227697",
    t36InventorySha256: "5e9130fd3ab079deeb3300d411c23e2773ba9693c82e2742dee1340f489a3d72",
    t37InventorySha256: "7b66418c7d6b711a3ed9b2b9c0f0317c9278ba5de9b647151a6b7b8613df15e2",
    t38InventorySha256: "d19c39a8cbf41f9cc14293f439046a71ece59d5412087389cb4301e136b78359",
    t39InventorySha256: "7c71afa40dfe62b4c02367357445bf865f31a4456a20e01ea3737d2626451550",
    t40InventorySha256: "9476e7abcbc6ee6b90a6fc4be109e75a4ee4acf63b896e9754dafb52308b0abe",
    t41InventorySha256: "25e49bce89d1b992df7f9bb175a63878e323e97074b3b2bbb49e5c4b09867c39",
    t42InventorySha256: "c50fdc4104ec179a4fed2ceff6625f9fe189ebcc60a185dd2b48fc6f695c9c5f",
    t43InventorySha256: "9c6f95bc79ac5a33a807ad42e0e9bd160f57d3de74f751118bdd15c8b30b5a0e",
    t44InventorySha256: "930334ff7291ffdcfabf427fe3265d0983067ad731d7329d5b98da6a597da81e",
    t45InventorySha256: "023b2a63cc8c70d9f5c891054f7b1d6df9346bc362e746e11c0ed9f683531df8",
  });
  expect(coverage.candidateInventory.chineseAgamaSourceRecords).toMatchObject({
    denominator: 155,
    controlled: 155,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseBenyuanSourceRecords).toMatchObject({
    denominator: 72,
    controlled: 72,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chinesePrajnaparamitaSourceRecords).toMatchObject({
    denominator: 57,
    controlled: 57,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseLotusSourceRecords).toMatchObject({
    denominator: 17,
    controlled: 17,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseAvatamsakaSourceRecords).toMatchObject({
    denominator: 31,
    controlled: 31,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseRatnakutaSourceRecords).toMatchObject({
    denominator: 12,
    controlled: 12,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT12SourceRecords).toMatchObject({
    denominator: 76,
    controlled: 76,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT13SourceRecords).toMatchObject({
    denominator: 28,
    controlled: 28,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT14SourceRecords).toMatchObject({
    denominator: 166,
    controlled: 166,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT15SourceRecords).toMatchObject({
    denominator: 71,
    controlled: 71,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT16SourceRecords).toMatchObject({
    denominator: 65,
    controlled: 65,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT17SourceRecords).toMatchObject({
    denominator: 131,
    controlled: 131,
    percentage: 100,
  });
  expect(coverage.candidateInventory.chineseT18SourceRecords).toMatchObject({
    denominator: 76,
    controlled: 76,
    percentage: 100,
    fullSourceTexts: 74,
    partialSourceWitnesses: 2,
    verifiedEditionWitnesses: 9,
    attributionBoundaryRecords: 25,
  });
  expect(coverage.candidateInventory.chineseT19SourceRecords).toMatchObject({
    denominator: 126,
    controlled: 126,
    percentage: 100,
    fullSourceTexts: 120,
    partialSourceWitnesses: 6,
    verifiedEditionWitnesses: 8,
    attributionBoundaryRecords: 25,
  });
  expect(coverage.candidateInventory.chineseT20SourceRecords).toMatchObject({
    denominator: 184,
    controlled: 184,
    percentage: 100,
    fullSourceTexts: 179,
    partialSourceWitnesses: 5,
    verifiedEditionWitnesses: 14,
    attributionBoundaryRecords: 28,
  });
  expect(coverage.candidateInventory.chineseT21SourceRecords).toMatchObject({
    denominator: 228,
    controlled: 228,
    percentage: 100,
    fullSourceTexts: 222,
    partialSourceWitnesses: 6,
    verifiedEditionWitnesses: 12,
    attributionBoundaryRecords: 58,
  });
  expect(coverage.candidateInventory.chineseT22SourceRecords).toMatchObject({
    denominator: 15,
    controlled: 15,
    percentage: 100,
    fullSourceTexts: 15,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 2,
    attributionBoundaryRecords: 4,
  });
  expect(coverage.candidateInventory.chineseT23SourceRecords).toMatchObject({
    denominator: 13,
    controlled: 13,
    percentage: 100,
    fullSourceTexts: 13,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 4,
  });
  expect(coverage.candidateInventory.chineseT24SourceRecords).toMatchObject({
    denominator: 59,
    controlled: 59,
    percentage: 100,
    fullSourceTexts: 58,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedEditionWitnesses: 4,
    attributionBoundaryRecords: 21,
  });
  expect(coverage.candidateInventory.chineseT25SourceRecords).toMatchObject({
    denominator: 15,
    controlled: 15,
    percentage: 100,
    fullSourceTexts: 15,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 4,
    verifiedEditionWitnesses: 2,
    attributionBoundaryRecords: 15,
  });
  expect(coverage.candidateInventory.chineseT26SourceRecords).toMatchObject({
    denominator: 26,
    controlled: 26,
    percentage: 100,
    fullSourceTexts: 26,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 6,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 26,
    relationAnnotatedRecords: 26,
  });
  expect(coverage.candidateInventory.chineseT27SourceRecords).toMatchObject({
    denominator: 1,
    controlled: 1,
    percentage: 100,
    fullSourceTexts: 1,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 1,
    relationAnnotatedRecords: 1,
  });
  expect(coverage.candidateInventory.chineseT28SourceRecords).toMatchObject({
    denominator: 12,
    controlled: 12,
    percentage: 100,
    fullSourceTexts: 11,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedPartialWorkWitnesses: 1,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 12,
    relationAnnotatedRecords: 8,
    newWorks: 10,
    controlledWorks: 11,
  });
  expect(coverage.candidateInventory.chineseT29SourceRecords).toMatchObject({
    denominator: 6,
    controlled: 6,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedPartialWorkWitnesses: 1,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 6,
    relationAnnotatedRecords: 6,
    newWorks: 5,
    controlledWorks: 5,
  });
  expect(coverage.candidateInventory.chineseT30SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 15,
    partialSourceWitnesses: 6,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 6,
    verifiedSplitWorkWitnesses: 2,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 21,
    relationAnnotatedRecords: 20,
    newWorks: 20,
    controlledWorks: 20,
  });
  expect(coverage.candidateInventory.chineseT31SourceRecords).toMatchObject({
    denominator: 43,
    controlled: 43,
    percentage: 100,
    fullSourceTexts: 43,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 21,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 43,
    relationAnnotatedRecords: 38,
    newWorks: 31,
    controlledWorks: 31,
  });
  expect(coverage.candidateInventory.chineseT32SourceRecords).toMatchObject({
    denominator: 66,
    controlled: 66,
    percentage: 100,
    fullSourceTexts: 65,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 13,
    verifiedPartialWorkWitnesses: 1,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 66,
    relationAnnotatedRecords: 27,
    newWorks: 59,
    controlledWorks: 59,
  });
  expect(coverage.candidateInventory.chineseT33SourceRecords).toMatchObject({
    denominator: 25,
    controlled: 25,
    percentage: 100,
    fullSourceTexts: 25,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 25,
    relationAnnotatedRecords: 25,
    newWorks: 25,
    controlledWorks: 25,
    subcommentaryGroups: 4,
  });
  expect(coverage.candidateInventory.chineseT34SourceRecords).toMatchObject({
    denominator: 13,
    controlled: 13,
    percentage: 100,
    fullSourceTexts: 13,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 13,
    relationAnnotatedRecords: 13,
    newWorks: 13,
    controlledWorks: 13,
    rootTreatiseCommentaryGroups: 3,
    subcommentaryGroups: 4,
    relatedDistinctWorkGroups: 3,
  });
  expect(coverage.candidateInventory.chineseT35SourceRecords).toMatchObject({
    denominator: 5,
    controlled: 5,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 5,
    relationAnnotatedRecords: 5,
    newWorks: 5,
    controlledWorks: 5,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 3,
  });
  expect(coverage.candidateInventory.chineseT36SourceRecords).toMatchObject({
    denominator: 8,
    controlled: 8,
    percentage: 100,
    fullSourceTexts: 8,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 8,
    relationAnnotatedRecords: 8,
    newWorks: 8,
    controlledWorks: 8,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });
  expect(coverage.candidateInventory.chineseT37SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 21,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 21,
    relationAnnotatedRecords: 21,
    newWorks: 21,
    controlledWorks: 21,
    rootTreatiseCommentaryGroups: 6,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });
  expect(coverage.candidateInventory.chineseT38SourceRecords).toMatchObject({
    denominator: 18,
    controlled: 18,
    percentage: 100,
    fullSourceTexts: 18,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 18,
    relationAnnotatedRecords: 18,
    newWorks: 18,
    controlledWorks: 18,
    rootTreatiseCommentaryGroups: 6,
    subcommentaryGroups: 2,
    relatedDistinctWorkGroups: 3,
  });
  expect(coverage.candidateInventory.chineseT39SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 21,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 21,
    relationAnnotatedRecords: 21,
    newWorks: 21,
    controlledWorks: 21,
    rootTreatiseCommentaryGroups: 14,
    subcommentaryGroups: 3,
    relatedDistinctWorkGroups: 4,
  });
  expect(coverage.candidateInventory.chineseT40SourceRecords).toMatchObject({
    denominator: 17,
    controlled: 17,
    percentage: 100,
    fullSourceTexts: 17,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 17,
    relationAnnotatedRecords: 17,
    newWorks: 17,
    controlledWorks: 17,
    rootVinayaCommentaryGroups: 4,
    rootTreatiseCommentaryGroups: 5,
    subcommentaryGroups: 1,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 4,
  });
  expect(coverage.candidateInventory.chineseT41SourceRecords).toMatchObject({
    denominator: 3,
    controlled: 3,
    percentage: 100,
    fullSourceTexts: 3,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 3,
    relationAnnotatedRecords: 3,
    newWorks: 3,
    controlledWorks: 3,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 0,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 1,
  });
  expect(coverage.candidateInventory.chineseT42SourceRecords).toMatchObject({
    denominator: 5,
    controlled: 5,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 5,
    relationAnnotatedRecords: 5,
    newWorks: 5,
    controlledWorks: 5,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 4,
    subcommentaryGroups: 0,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });
  expect(coverage.candidateInventory.chineseT43SourceRecords).toMatchObject({
    denominator: 6,
    controlled: 6,
    percentage: 100,
    fullSourceTexts: 6,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 6,
    relationAnnotatedRecords: 6,
    newWorks: 6,
    controlledWorks: 6,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 3,
    subcommentaryGroups: 2,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 3,
  });
  expect(coverage.candidateInventory.chineseT44SourceRecords).toMatchObject({
    denominator: 17,
    controlled: 17,
    percentage: 100,
    fullSourceTexts: 17,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 17,
    relationAnnotatedRecords: 17,
    newWorks: 17,
    controlledWorks: 17,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 7,
    rootEditionBoundaryGroups: 2,
    subcommentaryGroups: 1,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 6,
  });
  expect(coverage.candidateInventory.chineseT45SourceRecords).toMatchObject({
    denominator: 61,
    controlled: 61,
    percentage: 100,
    fullSourceTexts: 61,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 61,
    relationAnnotatedRecords: 61,
    unsignedResponsibilityRecords: 3,
    newWorks: 61,
    controlledWorks: 61,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 1,
    rootEditionBoundaryGroups: 0,
    subcommentaryGroups: 1,
    sameNumberBoundaryGroups: 2,
    layeredAttributionGroups: 5,
    scopeBoundaryGroups: 7,
    relatedDistinctWorkGroups: 8,
  });
  expect(coverage.candidateInventory.chineseT46SourceRecords).toMatchObject({
    denominator: 46,
    controlled: 46,
    percentage: 100,
    fullSourceTexts: 46,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 46,
    relationAnnotatedRecords: 46,
    unsignedResponsibilityRecords: 4,
    newWorks: 46,
    controlledWorks: 46,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 3,
    rootEditionBoundaryGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 0,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 7,
    relatedDistinctWorkGroups: 6,
  });
  expect(coverage.candidateInventory.chineseT47SourceRecords).toMatchObject({
    denominator: 49,
    controlled: 49,
    percentage: 100,
    fullSourceTexts: 49,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 49,
    relationAnnotatedRecords: 49,
    unsignedResponsibilityRecords: 1,
    newWorks: 49,
    controlledWorks: 49,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 5,
    layeredAttributionGroups: 4,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 12,
  });
  expect(coverage.candidateInventory.chineseT48SourceRecords).toMatchObject({
    denominator: 28,
    controlled: 28,
    percentage: 100,
    fullSourceTexts: 28,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 28,
    relationAnnotatedRecords: 28,
    unsignedResponsibilityRecords: 1,
    newWorks: 28,
    controlledWorks: 28,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 3,
    layeredAttributionGroups: 3,
    scopeBoundaryGroups: 6,
    relatedDistinctWorkGroups: 12,
  });
  expect(coverage.candidateInventory.chineseT49SourceRecords).toMatchObject({
    denominator: 14,
    controlled: 14,
    percentage: 100,
    fullSourceTexts: 14,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 14,
    relationAnnotatedRecords: 14,
    unsignedResponsibilityRecords: 0,
    lostTranslatorResponsibilityRecords: 3,
    newWorks: 14,
    controlledWorks: 14,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 0,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 3,
    continuationBoundaryGroups: 1,
    catalogResponsibilityBoundaryGroups: 1,
    relatedDistinctWorkGroups: 7,
  });
  expect(coverage.candidateInventory.chineseT50SourceRecords).toMatchObject({
    denominator: 27,
    controlled: 27,
    percentage: 100,
    fullSourceTexts: 27,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 2,
    attributionBoundaryRecords: 27,
    relationAnnotatedRecords: 27,
    unsignedResponsibilityRecords: 2,
    lostTranslatorResponsibilityRecords: 1,
    newWorks: 26,
    controlledWorks: 26,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 1,
    editionOrRecensionGroups: 1,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 1,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 6,
    continuationBoundaryGroups: 1,
    sourceReuseBoundaryGroups: 2,
    relatedDistinctWorkGroups: 9,
  });
  expect(coverage.candidateInventory.chineseT51SourceRecords).toMatchObject({
    denominator: 36,
    controlled: 36,
    percentage: 100,
    fullSourceTexts: 36,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 36,
    relationAnnotatedRecords: 36,
    unsignedResponsibilityRecords: 5,
    lostTranslatorResponsibilityRecords: 0,
    newWorks: 36,
    controlledWorks: 36,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 0,
    editionOrRecensionGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 0,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 10,
    continuationBoundaryGroups: 2,
    sourceReuseBoundaryGroups: 5,
    sameAuthorCompanionWorkGroups: 1,
    relatedDistinctWorkGroups: 13,
  });
  expect(coverage.candidateInventory.chineseT52SourceRecords).toMatchObject({
    denominator: 19,
    controlled: 19,
    percentage: 100,
    fullSourceTexts: 19,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 0,
    verifiedSplitWorkWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 19,
    relationAnnotatedRecords: 19,
    unsignedResponsibilityRecords: 1,
    lostTranslatorResponsibilityRecords: 0,
    newWorks: 19,
    controlledWorks: 19,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 0,
    rootEditionBoundaryGroups: 0,
    editionOrRecensionGroups: 0,
    subcommentaryGroups: 0,
    sameNumberBoundaryGroups: 0,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 2,
    continuationBoundaryGroups: 2,
    sourceReuseBoundaryGroups: 3,
    sameAuthorCompanionWorkGroups: 4,
    crossVolumeRelationGroups: 3,
    relatedDistinctWorkGroups: 12,
  });
  expect(coverage.links).toMatchObject({
    human: "https://www.foxue.ai/fugai",
    registry: expect.stringContaining("registry-v6.27.0.json"),
    sourceSnapshot: expect.stringContaining("source-snapshots-v4.8.0.json"),
    chineseRemainingCollectionsInventory: expect.stringContaining("cbeta-remaining-collections-inventory-v0.1.0.json"),
    chineseRemainingFosuoFilter: expect.stringContaining("cbeta-remaining-fosuo-filter-v1.0.0.json"),
    satModernJapaneseFilter: expect.stringContaining("sat-modern-japanese-filter-v1.0.0.json"),
    satModernJapaneseBoundaryAudit: expect.stringContaining("modern-japanese-batch-v1.0.0.json"),
    eastAsianTranslationRefusal: expect.stringContaining("east-asian-translation-refusal-v1.0.0.json"),
    wikisourceKokuyakuDhpIngest: expect.stringContaining("wikisource-kokuyaku-dhp-ingest-v1.0.0.json"),
    wikisourceKokuyakuDhpBoundaryAudit: expect.stringContaining("kokuyaku-dhp-batch-v1.0.0.json"),
    wikisourceMullerDhpIngest: expect.stringContaining("wikisource-muller-dhp-ingest-v1.0.0.json"),
    wikisourceMullerDhpBoundaryAudit: expect.stringContaining("muller-dhp-batch-v1.0.0.json"),
    gutenbergGemmellDiamondIngest: expect.stringContaining("gutenberg-diamond-gemmell-ingest-v1.0.0.json"),
    gutenbergGemmellDiamondBoundaryAudit: expect.stringContaining("diamond-sutra-gemmell-batch-v1.0.0.json"),
    gutenbergSoothillLotusIngest: expect.stringContaining("gutenberg-lotus-soothill-ingest-v1.0.0.json"),
    gutenbergSoothillLotusBoundaryAudit: expect.stringContaining("lotus-sutra-soothill-batch-v1.0.0.json"),
    suttacentralSujatoEnglishIngest: expect.stringContaining("suttacentral-sujato-en-ingest-v1.0.0.json"),
    suttacentralSujatoEnglishRightsAudit: expect.stringContaining("suttacentral-sujato-en-rights-audit-v1.0.0.json"),
    suttacentralSujatoEnglishBoundaryAudit: expect.stringContaining("sujato-en-batch-v1.0.0.json"),
    suttacentralSujatoEnglishKnIngest: expect.stringContaining("suttacentral-sujato-en-kn-ingest-v1.0.0.json"),
    suttacentralSujatoEnglishKnRightsAudit: expect.stringContaining("suttacentral-sujato-en-kn-rights-audit-v1.0.0.json"),
    suttacentralSujatoEnglishKnBoundaryAudit: expect.stringContaining("sujato-en-kn-batch-v1.0.0.json"),
    globalDenominatorHuman: "https://www.foxue.ai/fenmu",
    globalDenominatorStandard: expect.stringContaining("global-denominator-standard-v0.1.0.json"),
    globalDenominatorSourceUniverse: expect.stringContaining("global-denominator-source-universe-v0.1.0.json"),
    globalDenominatorReviewQueue: expect.stringContaining("global-denominator-review-queue-v0.1.0.json"),
    globalDenominatorReviewLedger: expect.stringContaining("global-denominator-review-ledger-v0.1.0.json"),
    globalDenominatorReviewProtocol: expect.stringContaining("GLOBAL_DENOMINATOR_REVIEW_PROTOCOL.md"),
    chineseNanchuanInventory: expect.stringContaining("cbeta-nanchuan-inventory-v0.1.0.json"),
    chineseNanchuanBoundaryAudit: expect.stringContaining("nanchuan-batch-v1.0.0.json"),
    chineseZhaochenInventory: expect.stringContaining("cbeta-zhaochen-inventory-v0.1.0.json"),
    chineseFangshanInventory: expect.stringContaining("cbeta-fangshan-inventory-v0.1.0.json"),
    chineseBeyondTaishoSutraFilter: expect.stringContaining("cbeta-beyond-taisho-sutra-filter-v1.0.0.json"),
    chineseBeyondTaishoSutraBoundaryAudit: expect.stringContaining("beyond-taisho-sutra-batch-v1.0.0.json"),
    chineseEsotericT18Inventory: expect.stringContaining("cbeta-taisho-t18-inventory-v0.1.0.json"),
    chineseEsotericT18BoundaryAudit: expect.stringContaining("batch-v2.5.0.json"),
    chineseEsotericT19Inventory: expect.stringContaining("cbeta-taisho-t19-inventory-v0.1.0.json"),
    chineseEsotericT19BoundaryAudit: expect.stringContaining("batch-v2.6.0.json"),
    chineseEsotericT20Inventory: expect.stringContaining("cbeta-taisho-t20-inventory-v0.1.0.json"),
    chineseEsotericT20BoundaryAudit: expect.stringContaining("batch-v2.7.0.json"),
    chineseEsotericT21Inventory: expect.stringContaining("cbeta-taisho-t21-inventory-v0.1.0.json"),
    chineseEsotericT21BoundaryAudit: expect.stringContaining("batch-v2.8.0.json"),
    chineseVinayaT22Inventory: expect.stringContaining("cbeta-taisho-t22-inventory-v0.1.0.json"),
    chineseVinayaT22BoundaryAudit: expect.stringContaining("batch-v2.9.0.json"),
    chineseVinayaT23Inventory: expect.stringContaining("cbeta-taisho-t23-inventory-v0.1.0.json"),
    chineseVinayaT23BoundaryAudit: expect.stringContaining("batch-v3.0.0.json"),
    chineseVinayaT24Inventory: expect.stringContaining("cbeta-taisho-t24-inventory-v0.1.0.json"),
    chineseVinayaT24BoundaryAudit: expect.stringContaining("batch-v3.1.0.json"),
    chineseCommentaryT25Inventory: expect.stringContaining("cbeta-taisho-t25-inventory-v0.1.0.json"),
    chineseCommentaryT25BoundaryAudit: expect.stringContaining("batch-v3.2.0.json"),
    chineseCommentaryAbhidharmaT26Inventory: expect.stringContaining("cbeta-taisho-t26-inventory-v0.1.0.json"),
    chineseCommentaryAbhidharmaT26BoundaryAudit: expect.stringContaining("batch-v3.3.0.json"),
    chineseAbhidharmaCommentaryT27Inventory: expect.stringContaining("cbeta-taisho-t27-inventory-v0.1.0.json"),
    chineseAbhidharmaCommentaryT27BoundaryAudit: expect.stringContaining("batch-v3.4.0.json"),
    chineseAbhidharmaT28Inventory: expect.stringContaining("cbeta-taisho-t28-inventory-v0.1.0.json"),
    chineseAbhidharmaT28BoundaryAudit: expect.stringContaining("batch-v3.5.0.json"),
    chineseAbhidharmaT29Inventory: expect.stringContaining("cbeta-taisho-t29-inventory-v0.1.0.json"),
    chineseAbhidharmaT29BoundaryAudit: expect.stringContaining("batch-v3.6.0.json"),
    chineseMadhyamakaYogacaraT30Inventory: expect.stringContaining("cbeta-taisho-t30-inventory-v0.1.0.json"),
    chineseMadhyamakaYogacaraT30BoundaryAudit: expect.stringContaining("batch-v3.7.0.json"),
    chineseYogacaraT31Inventory: expect.stringContaining("cbeta-taisho-t31-inventory-v0.1.0.json"),
    chineseYogacaraT31BoundaryAudit: expect.stringContaining("batch-v3.8.0.json"),
    chineseSastraT32Inventory: expect.stringContaining("cbeta-taisho-t32-inventory-v0.1.0.json"),
    chineseSastraT32BoundaryAudit: expect.stringContaining("batch-v3.9.0.json"),
    chineseCommentaryT33Inventory: expect.stringContaining("cbeta-taisho-t33-inventory-v0.1.0.json"),
    chineseCommentaryT33BoundaryAudit: expect.stringContaining("batch-v4.0.0.json"),
    chineseCommentaryT34Inventory: expect.stringContaining("cbeta-taisho-t34-inventory-v0.1.0.json"),
    chineseCommentaryT34BoundaryAudit: expect.stringContaining("batch-v4.1.0.json"),
    chineseHuayanCommentaryT35Inventory: expect.stringContaining("cbeta-taisho-t35-inventory-v0.1.0.json"),
    chineseHuayanCommentaryT35BoundaryAudit: expect.stringContaining("batch-v4.2.0.json"),
    chineseHuayanCommentaryT36Inventory: expect.stringContaining("cbeta-taisho-t36-inventory-v0.1.0.json"),
    chineseHuayanCommentaryT36BoundaryAudit: expect.stringContaining("batch-v4.3.0.json"),
    chinesePureLandNirvanaCommentaryT37Inventory: expect.stringContaining("cbeta-taisho-t37-inventory-v0.1.0.json"),
    chinesePureLandNirvanaCommentaryT37BoundaryAudit: expect.stringContaining("batch-v4.4.0.json"),
    chineseNirvanaMedicineMaitreyaVimalakirtiCommentaryT38Inventory: expect.stringContaining("cbeta-taisho-t38-inventory-v0.1.0.json"),
    chineseNirvanaMedicineMaitreyaVimalakirtiCommentaryT38BoundaryAudit: expect.stringContaining("batch-v4.5.0.json"),
    chineseGoldenLightLankavataraEsotericCommentaryT39Inventory: expect.stringContaining("cbeta-taisho-t39-inventory-v0.1.0.json"),
    chineseGoldenLightLankavataraEsotericCommentaryT39BoundaryAudit: expect.stringContaining("batch-v4.6.0.json"),
    chineseVinayaBodhisattvaPreceptTreatiseCommentaryT40Inventory: expect.stringContaining("cbeta-taisho-t40-inventory-v0.1.0.json"),
    chineseVinayaBodhisattvaPreceptTreatiseCommentaryT40BoundaryAudit: expect.stringContaining("batch-v4.7.0.json"),
    chineseAbhidharmaKosaCommentaryT41Inventory: expect.stringContaining("cbeta-taisho-t41-inventory-v0.1.0.json"),
    chineseAbhidharmaKosaCommentaryT41BoundaryAudit: expect.stringContaining("batch-v4.8.0.json"),
    chineseMadhyamakaYogacaraCommentaryT42Inventory: expect.stringContaining("cbeta-taisho-t42-inventory-v0.1.0.json"),
    chineseMadhyamakaYogacaraCommentaryT42BoundaryAudit: expect.stringContaining("batch-v4.9.0.json"),
    chineseYogacaraCommentaryT43Inventory: expect.stringContaining("cbeta-taisho-t43-inventory-v0.1.0.json"),
    chineseYogacaraCommentaryT43BoundaryAudit: expect.stringContaining("batch-v4.10.0.json"),
    chineseTreatiseLogicAwakeningCommentaryT44Inventory: expect.stringContaining("cbeta-taisho-t44-inventory-v0.1.0.json"),
    chineseTreatiseLogicAwakeningCommentaryT44BoundaryAudit: expect.stringContaining("batch-v4.11.0.json"),
    chineseEastAsianSchoolsVinayaRitualsT45Inventory: expect.stringContaining("cbeta-taisho-t45-inventory-v0.1.0.json"),
    chineseEastAsianSchoolsVinayaRitualsT45BoundaryAudit: expect.stringContaining("batch-v4.12.0.json"),
    chineseTiantaiMeditationRitualsT46Inventory: expect.stringContaining("cbeta-taisho-t46-inventory-v0.1.0.json"),
    chineseTiantaiMeditationRitualsT46BoundaryAudit: expect.stringContaining("batch-v4.13.0.json"),
    chinesePureLandChanRecordsT47Inventory: expect.stringContaining("cbeta-taisho-t47-inventory-v0.1.0.json"),
    chinesePureLandChanRecordsT47BoundaryAudit: expect.stringContaining("batch-v4.14.0.json"),
    chineseChanKoansTreatisesRulesT48Inventory: expect.stringContaining("cbeta-taisho-t48-inventory-v0.1.0.json"),
    chineseChanKoansTreatisesRulesT48BoundaryAudit: expect.stringContaining("batch-v4.15.0.json"),
    chineseBuddhistHistoriesSectarianRecordsT49Inventory: expect.stringContaining("cbeta-taisho-t49-inventory-v0.1.0.json"),
    chineseBuddhistHistoriesSectarianRecordsT49BoundaryAudit: expect.stringContaining("batch-v4.16.0.json"),
    chineseBuddhistBiographiesHagiographiesT50Inventory: expect.stringContaining("cbeta-taisho-t50-inventory-v0.1.0.json"),
    chineseBuddhistBiographiesHagiographiesT50BoundaryAudit: expect.stringContaining("batch-v4.17.0.json"),
    chinesePilgrimageLineageTravelGazetteersT51Inventory: expect.stringContaining("cbeta-taisho-t51-inventory-v0.1.0.json"),
    chinesePilgrimageLineageTravelGazetteersT51BoundaryAudit: expect.stringContaining("batch-v4.18.0.json"),
    chineseBuddhistApologeticsDebateMemorialsT52Inventory: expect.stringContaining("cbeta-taisho-t52-inventory-v0.1.0.json"),
    chineseBuddhistApologeticsDebateMemorialsT52BoundaryAudit: expect.stringContaining("batch-v4.19.0.json"),
    chineseBuddhistEncyclopedicCompendiaT53Inventory: expect.stringContaining("cbeta-taisho-t53-inventory-v0.1.0.json"),
    chineseBuddhistEncyclopedicCompendiaT53BoundaryAudit: expect.stringContaining("batch-v4.20.0.json"),
    chineseBuddhistReferenceAndNonBuddhistT54Inventory: expect.stringContaining("cbeta-taisho-t54-inventory-v0.1.0.json"),
    chineseBuddhistReferenceAndNonBuddhistT54BoundaryAudit: expect.stringContaining("batch-v4.21.0.json"),
    chineseBuddhistCataloguesT55Inventory: expect.stringContaining("cbeta-taisho-t55-inventory-v0.1.0.json"),
    chineseBuddhistCataloguesT55BoundaryAudit: expect.stringContaining("batch-v4.22.0.json"),
    chineseLostAndSuspectedTextsT85Inventory: expect.stringContaining("cbeta-taisho-t85-inventory-v0.1.0.json"),
    chineseLostAndSuspectedTextsT85BoundaryAudit: expect.stringContaining("batch-v4.23.0.json"),
  });
  expect(coverage.candidateInventory.suttacentralPaliRootPilot).toMatchObject({
    denominator: 7288,
    controlled: 7288,
    percentage: 100,
    controlledBytes: 40689597,
    controlledWorks: 286,
  });
  expect(coverage.candidateInventory.suttacentralPaliSuttaRoot).toMatchObject({
    denominator: 5764,
    controlled: 5764,
    percentage: 100,
  });
  expect(coverage.candidateInventory.suttacentralPaliVinayaRoot).toMatchObject({
    denominator: 422,
    controlled: 422,
    percentage: 100,
    controlledBytes: 6710444,
    controlledWorks: 6,
    controlledExpressions: 6,
    stableSegments: 71557,
    omittedEmptySegments: 8,
    filesApprovedForReadingAndRetrieval: 422,
    filesApprovedForModelTraining: 0,
  });
  expect(coverage.candidateInventory.dergeKangyurEdition).toMatchObject({
    catalogRecords: 1122,
    candidateExpressions: 1122,
    excludedCatalogOnlyRecords: 8,
    nestedTextParts: 76,
    dergeIdentifiers: 1198,
    linkedAbstractWorkIds: 851,
    volumeManifests: 103,
  });
  expect(coverage.candidateInventory.multiEditionTibetanCatalogs).toMatchObject({
    configuredCatalogs: 20,
    availableCatalogs: 19,
    missingConfiguredCatalogs: 1,
    itemRecords: 15069,
    sourceBytes: 15544576,
    license: "CC0-1.0",
  });
  expect(coverage.candidateInventory.rktsKernelAlignment).toMatchObject({
    kernelItemRecords: 1570,
    kernelUniqueIds: 1562,
    duplicateKernelIdGroups: 1,
    exactKernelIds: 1143,
    exactKernelIdsInOneCatalog: 172,
    exactKernelIdsInTwoOrMoreCatalogs: 971,
    exactKernelIdsInEightOrMoreCatalogs: 819,
    unlinkedKernelIds: 419,
    unresolvedNormalizedIds: 8,
    denominatorImpact: "none",
  });
  expect(coverage.candidateInventory.sanskritCatalogs).toMatchObject({
    dsbcCatalogRecords: 486,
    dsbcSutrapitakaRecords: 111,
    dsbcVinayapitakaRecords: 15,
    dsbcSastrapitakaRecords: 360,
    gretilPhysicalFiles: 417,
    gretilBytes: 62432484,
    gretilRightsAuditedFiles: 417,
    gretilFilesMarkedReferenceOnly: 417,
    gretilFilesWithDsbcPermissionStatement: 179,
    gretilFilesWithExplicitCopyrightNotice: 26,
    gretilFilesWithExplicitOpenLicense: 0,
    gretilFilesApprovedForRepublication: 0,
    gretilFilesRestrictedToMetadataAndExternalLink: 417,
  });
  expect(coverage.candidateInventory.crossCatalogAlignment).toMatchObject({
    curatedRelationGroups: 29,
    curatedRelationGroupsWithIdentifierJoin: 23,
    relationGroupsRequiringManualReview: 6,
    gbcrWorksReferenced: 57,
    cbetaCitationIdentifiers: 92,
    tohCitationIdentifiers: 31,
    uniqueTohBaseIdentifiers: 29,
    matchedDergeExpressions: 29,
    matchedBdrcAbstractWorkIds: 29,
    unmatchedTohBaseIdentifiers: 0,
    denominatorImpact: "none",
  });
  expect(coverage.candidateInventory.suttacentralChineseParallelEvidence).toMatchObject({
    upstreamRows: 421159,
    relevantDirectedRows: 10596,
    deduplicatedParallelEdges: 5161,
    duplicateDirectionsRemoved: 5435,
    decisionClasses: {
      full_parallel_without_automatic_work_merge: 60,
      component_parallel_within_registered_work: 3345,
      resembling_or_partial_parallel: 1130,
      citation_or_mention_only: 626,
    },
    paliWorksReferenced: 246,
    chineseWorksReferenced: 147,
    directTaishoWorksReferenced: 141,
    agamaContainerWorksReferenced: 6,
    denominatorImpact: "none",
  });
  expect(coverage.candidateInventory.suttacentralParallelReviewQueue).toMatchObject({
    queueItems: 80,
    p0ScopeCaveatOrCounterevidence: 20,
    p1UpstreamFullStandalonePairs: 60,
    assignedItems: 0,
    completedIndependentReviews: 0,
    adjudicatedItems: 0,
    automaticMerges: 0,
    minimumIndependentReviews: 2,
    denominatorImpact: "none",
  });
  expect(coverage.links.suttacentralParallelP0EvidencePackets).toBe(
    "https://github.com/weitzu-com/foxue.ai/blob/main/data/gbcr/suttacentral-parallel-p0-evidence-packets-v0.1.0.json",
  );
});

test("全球分母页公开保守公式、外部空白和真人审校门", async ({ page, request }) => {
  await page.goto("/fenmu");

  await expect(page.getByRole("heading", { level: 1, name: /先定义“全世界”/ })).toBeVisible();
  await expect(page.getByText("全球作品分母：未知")).toBeVisible();
  await expect(page.getByText("30,797").first()).toBeVisible();
  await expect(page.getByText("3,377").first()).toBeVisible();
  await expect(page.getByText("七个来源，七种计量边界。")).toBeVisible();
  await expect(page.getByText("犍陀罗语佛教写本与残片")).toBeVisible();
  await expect(page.getByText("八道门，一道都不能绕过。")).toBeVisible();
  await expect(page.locator(".denominator-gate-list li")).toHaveCount(8);
  await expect(page.getByText("两人独立判断；分歧由第三人仲裁。")).toBeVisible();
  await expect(page.getByRole("link", { name: /提交独立复核/ })).toHaveAttribute(
    "href",
    "https://github.com/weitzu-com/foxue.ai/issues/new?template=global-denominator-review.yml",
  );
  await expect(page.getByRole("heading", { level: 2, name: /把 3,377 个未知/ })).toBeVisible();
  await expect(page.locator(".global-review-card")).toHaveCount(20);
  await expect(page.getByText("机器初筛 · 不是学术结论").first()).toBeVisible();
  await expect(page.getByRole("link", { name: /下一页/ })).toHaveAttribute(
    "href",
    "/fenmu?reviewPage=2#global-review-queue",
  );

  await page.getByRole("searchbox", { name: "检索 3377 项全球分母任务" }).fill("sf276");
  await page.getByRole("button", { name: /应用筛选/ }).click();
  await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe("sf276");
  expect(new URL(page.url()).hash).toBe("#global-review-queue");
  await expect(page.locator(".global-review-card")).toHaveCount(1);
  await expect(page.getByRole("heading", { level: 3, name: "月经（梵文本）" })).toBeVisible();
  const itemReviewHref = await page.getByRole("link", { name: /填写本项具名复核/ }).getAttribute("href");
  expect(itemReviewHref).not.toBeNull();
  const itemReviewUrl = new URL(itemReviewHref!);
  expect(itemReviewUrl.searchParams.get("template")).toBe("global-denominator-review.yml");
  expect(itemReviewUrl.searchParams.get("queue_id")).toBe("gdrq:candrasutra-sanskrit-sf276");
  expect(itemReviewUrl.searchParams.get("source_scope")).toContain("suttacentral: sf276");
  expect(itemReviewUrl.searchParams.get("source_scope")).toContain("人工核验补充（必填）：");

  await page.goto("/fenmu?priority=P0#global-review-queue");
  await expect(page.locator(".global-review-card")).toHaveCount(2);
  await expect(page.locator(".global-review-results__header strong")).toHaveText("2");

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/fenmu");
  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);
});

test("汉巴作品审校台优先呈现反证并保持真人双重复核边界", async ({ page }) => {
  await page.goto("/shenjiao");

  await expect(page.getByRole("heading", { level: 1, name: /不是寻找相同/ })).toBeVisible();
  await expect(page.getByText("已完成人工作品裁决")).toBeVisible();
  await expect(page.getByText("只读工作台")).toBeVisible();
  await expect(page.locator(".review-case")).toHaveCount(80);

  await page.getByRole("button", { name: /先审反证/ }).click();
  await expect(page.locator(".review-case")).toHaveCount(20);
  await expect(page.locator(".review-machine-range")).toHaveCount(20);
  await expect(page.getByText("上游范围备注 / 反证").first()).toBeVisible();

  await page.getByRole("searchbox", { name: "检索 80 项证据" }).fill("MN 1");
  await expect(page.locator(".review-case").first()).toContainText("MN1");
  await expect(page.locator(".review-case").first()).toContainText("T0026.026.0596b09 → T0026.026.0596c17");
  await expect(page.getByRole("link", { name: "直达汉译范围" }).first()).toHaveAttribute(
    "href",
    "/jingzang/zhongahanjing#T0026.026.0596b09",
  );
  await expect(page.getByText("AI 可整理证据，但不能署名为真人复核者")).toBeVisible();
  await expect(page.getByRole("link", { name: /提交具名复核意见/ })).toHaveAttribute(
    "href",
    "https://github.com/weitzu-com/foxue.ai/issues/new?template=han-pali-review.yml",
  );
  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);

  await page.getByRole("link", { name: "直达汉译范围" }).first().click();
  await page.waitForURL(/\/jingzang\/zhongahanjing\/026-0596b#T0026\.026\.0596b09$/);
  await expect(page.locator('[id="T0026.026.0596b09"]')).toContainText("想經");
});

test("完整原文使用母版行号并兼容旧锚点", async ({ page }) => {
  await page.goto("/jingzang/jingangjing#T0235.001.0749c22");
  await page.waitForURL(/\/jingzang\/jingangjing\/001-0749c#T0235\.001\.0749c22$/);
  await expect(page.getByText("完整原文 · 分页阅读").first()).toBeVisible();
  await expect(page.locator('[id="T0235.001.0749c22"]')).toContainText("應無所");
  await expect(page.getByText(/全经 340 稳定行段/)).toBeVisible();

  await page.goto("/jingzang/jingangjing#T0235.001.0752c17");
  await page.waitForURL(/\/jingzang\/jingangjing\/001-0749c#T0235\.001\.0752c17$/);
  await expect(page.locator('[id="T0235.001.0752c17"]')).toHaveCount(1);

  await page.goto("/jingzang/fajujing#T0210.002.0567a03");
  await page.waitForURL(/\/jingzang\/fajujing\/002-0567a#T0210\.002\.0567a03$/);
  await expect(page.locator('[id="T0210.002.0567a03"]')).toContainText("法句經卷下");
  await expect(page.getByText(/全经 1400 稳定行段/)).toBeVisible();

  await page.goto("/jingzang/fajujing#T0210.004.0562a16");
  await page.waitForURL(/\/jingzang\/fajujing\/001-0562a#T0210\.004\.0562a16$/);
  await expect(page.locator('[id="T0210.004.0562a16"]')).toHaveCount(1);
});

test(readerPreferencesAnalyticsTestTitle, async ({ page }) => {
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });
  await page.addInitScript(() => {
    const seedKey = "foxue-reader-preferences-test-seeded";
    if (window.sessionStorage.getItem(seedKey)) return;
    window.localStorage.setItem("foxue.reader.preferences.v1", JSON.stringify({
      showPinyin: false,
      largeText: true,
    }));
    window.sessionStorage.setItem(seedKey, "true");
  });

  await page.goto("/jingzang/xinjing/001-0848c");

  await expect(page.getByRole("button", { name: "显示拼音" })).toHaveAttribute("aria-pressed", "false");
  await expect(page.getByRole("button", { name: "使用标准字号" })).toHaveAttribute("aria-pressed", "true");
  const locatorButton = page.getByRole("button", { name: "显示稳定坐标" });
  await expect(locatorButton).toHaveAttribute("aria-pressed", "false");
  await expect(locatorButton).toHaveAttribute("data-analytics-event", "reader_preference_changed");
  await expect(locatorButton).toHaveAttribute("data-analytics-content-id", "stable_locators");
  await expect(locatorButton).toHaveAttribute("data-analytics-label", "enable");

  const firstChineseLocator = page.locator('[data-study-segment-id="T0251.001.0848c03"]');
  await expect.poll(() => firstChineseLocator.evaluate((element) =>
    window.getComputedStyle(element, "::before").display,
  )).toBe("none");
  await locatorButton.click();
  await expect(page.getByRole("button", { name: "隐藏稳定坐标" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect(page.getByRole("button", { name: "隐藏稳定坐标" })).toHaveAttribute(
    "data-analytics-label",
    "disable",
  );
  await expect.poll(() => firstChineseLocator.evaluate((element) => ({
    content: window.getComputedStyle(element, "::before").content,
    display: window.getComputedStyle(element, "::before").display,
  }))).toEqual({ content: '"T0251.001.0848c03"', display: "inline-flex" });
  const preferenceAnalyticsEvents = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => (
      call[0] === "event" && call[1] === "reader_preference_changed"
    ));
  });
  expect(preferenceAnalyticsEvents).toEqual([[
    "event",
    "reader_preference_changed",
    {
      content_id: "stable_locators",
      link_location: "scripture_reader_toolbar",
      link_text: "enable",
    },
  ]]);

  await expect.poll(() => page.evaluate(() =>
    window.localStorage.getItem("foxue.reader.preferences.v1"),
  )).toBe(JSON.stringify({ showPinyin: false, largeText: true, showLocators: true }));

  await page.reload();
  await expect(page.getByRole("button", { name: "隐藏稳定坐标" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => page.locator('[data-study-segment-id="T0251.001.0848c03"]')
    .evaluate((element) => window.getComputedStyle(element, "::before").content))
    .toBe('"T0251.001.0848c03"');

  await page.goto("/jingzang/dhammapada-pali/001-dhp1-20");
  await expect(page.getByRole("button", { name: /拼音/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "使用标准字号" })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "隐藏稳定坐标" })).toHaveAttribute(
    "aria-pressed",
    "true",
  );
  await expect.poll(() => page.locator('[data-study-segment-id="dhp1:1"]')
    .evaluate((element) => window.getComputedStyle(element, "::before").content))
    .toBe('"dhp1:1"');

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);
});

test(readerPageSearchAnalyticsTestTitle, async ({ page }) => {
  await page.route("https://www.googletagmanager.com/**", (route) => route.abort());
  await page.addInitScript(() => {
    window.gtag = (...args: unknown[]) => {
      const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
      calls.push(args);
      window.sessionStorage.setItem("foxue:test-analytics-calls", JSON.stringify(calls));
    };
  });

  await page.goto("/jingzang/xinjing/001-0848c");
  const searchToggle = page.getByRole("button", { name: "打开本页查句" });
  await expect(searchToggle).toHaveAttribute("aria-expanded", "false");
  await searchToggle.click();
  await expect(page.getByRole("button", { name: "关闭本页查句" }).first()).toHaveAttribute(
    "aria-expanded",
    "true",
  );

  const searchInput = page.getByRole("searchbox", { name: "本页查句" });
  await expect(searchInput).toBeFocused();
  await searchInput.fill("照见五蕴皆空");
  await page.getByRole("button", { name: "查找", exact: true }).click();
  await expect(page.getByRole("status")).toContainText(
    "找到 1 处，当前第 1 处 · T0251.001.0848c06 → T0251.001.0848c07",
  );
  await expect.poll(async () => page.locator("[data-reader-search-current=true]").evaluateAll(
    (elements) => [...new Set(elements.map((element) => (
      (element as HTMLElement).dataset.studySegmentId
    )))],
  )).toEqual(["T0251.001.0848c06", "T0251.001.0848c07"]);
  expect(new URL(page.url()).pathname).toBe("/jingzang/xinjing/001-0848c");
  expect(new URL(page.url()).search).toBe("");
  expect(new URL(page.url()).hash).toBe("");

  const completedSearchEvents = await page.evaluate(() => {
    const calls = JSON.parse(window.sessionStorage.getItem("foxue:test-analytics-calls") ?? "[]");
    return calls.filter((call: unknown[]) => (
      call[0] === "event" && call[1] === "reader_page_search_completed"
    ));
  });
  expect(completedSearchEvents).toEqual([[
    "event",
    "reader_page_search_completed",
    {
      query_length: 6,
      match_count: 1,
      search_scope: "current_folio",
    },
  ]]);
  expect(await page.evaluate(() => (
    window.sessionStorage.getItem("foxue:test-analytics-calls") ?? ""
  ))).not.toContain("照见五蕴皆空");

  await page.getByRole("button", { name: "清除", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("已清除本页查句结果。");
  await expect(page.locator("[data-reader-search-match], [data-reader-search-current]")).toHaveCount(0);

  await page.goto("/jingzang/dhammapada-pali/001-dhp1-20");
  await page.getByRole("button", { name: "打开本页查句" }).click();
  const paliSearchInput = page.getByRole("searchbox", { name: "本页查句" });
  await paliSearchInput.fill("MANOPUBBAṄGAMĀ DHAMMĀ");
  await page.getByRole("button", { name: "查找", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("找到 2 处，当前第 1 处 · dhp1:1");
  await expect(page.locator('[data-study-segment-id="dhp1:1"][data-reader-search-current=true]')).toHaveCount(1);
  await page.getByRole("button", { name: "下一个查句结果" }).click();
  await expect(page.getByRole("status")).toContainText("找到 2 处，当前第 2 处 · dhp2:1");
  await expect(page.locator('[data-study-segment-id="dhp2:1"][data-reader-search-current=true]')).toHaveCount(1);
  await expect.poll(async () => {
    const box = await page.getByRole("button", { name: "下一个查句结果" }).boundingBox();
    return box ? box.y >= 0 && box.y + box.height <= (page.viewportSize()?.height ?? 0) : false;
  }).toBe(true);

  const allAnalyticsCalls = await page.evaluate(() => (
    window.sessionStorage.getItem("foxue:test-analytics-calls") ?? ""
  ));
  expect(allAnalyticsCalls).not.toContain("MANOPUBBAṄGAMĀ DHAMMĀ");
  const paliCompletedEvent = JSON.parse(allAnalyticsCalls).filter((call: unknown[]) => (
    call[0] === "event" && call[1] === "reader_page_search_completed"
  )).at(-1);
  expect(paliCompletedEvent).toEqual([
    "event",
    "reader_page_search_completed",
    {
      query_length: 20,
      match_count: 2,
      search_scope: "current_folio",
    },
  ]);

  await page.goto("/jingzang/taisho-t2773/001-0423c");
  await page.getByRole("button", { name: "打开本页查句" }).click();
  const lacunaSearchInput = page.getByRole("searchbox", { name: "本页查句" });
  await lacunaSearchInput.fill("宗趣具陳");
  await page.getByRole("button", { name: "查找", exact: true }).click();
  await expect(page.getByRole("status")).toHaveText("当前页原文中没有找到这句话。");
  await expect(page.locator("[data-reader-search-current=true]")).toHaveCount(0);
  await lacunaSearchInput.fill("宗趣□□□□具陳");
  await page.getByRole("button", { name: "查找", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("找到 1 处，当前第 1 处 · T2773.001.0423c10");
  await expect(page.locator('[id="T2773.001.0423c10"][data-reader-search-current=true]')).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  const accessibility = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  expect(accessibility.violations.filter((item) =>
    item.impact === "serious" || item.impact === "critical",
  )).toEqual([]);

  await page.keyboard.press("Escape");
  await expect(page.getByRole("search", { name: "在当前页原文中查句" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "打开本页查句" })).toBeFocused();
  await expect(page.locator("[data-reader-search-match], [data-reader-search-current]")).toHaveCount(0);
});

test("句末引号与标点保持在同一阅读句内", async ({ page }) => {
  await page.goto("/jingzang/xinjing/001-0848c");
  const isolatedClosingQuotes = await page
    .locator('p.sutra-segment > span[class*="sentence"]')
    .evaluateAll((sentences) => sentences.filter((sentence) =>
      /^[」』]$/u.test(sentence.textContent?.trim() ?? ""),
    ).length);
  expect(isolatedClosingQuotes).toBe(0);
  await expect(page.locator('[id="T0251.001.0848c19"]')).toContainText("咒。」");
});

test("长经按版页加载，不再输出整部巨型 HTML", async ({ page, request }) => {
  await page.goto("/jingzang/fajujing/001-0559a");
  const visibleSegments = page.locator(".sutra-segment");
  await expect(visibleSegments.first()).toBeVisible();
  expect(await visibleSegments.count()).toBeLessThan(40);
  await expect(page.getByRole("link", { name: /下一版页/ }).first()).toBeVisible();
  const viewport = page.viewportSize();
  const pageWidth = await page.evaluate(() => document.documentElement.scrollWidth);
  expect(pageWidth).toBeLessThanOrEqual(viewport?.width ?? pageWidth);

  const landing = await request.get("/jingzang/fajujing");
  const folio = await request.get("/jingzang/fajujing/001-0559a");
  expect(landing.ok()).toBeTruthy();
  expect(folio.ok()).toBeTruthy();
  const landingBody = await landing.body();
  const landingHtml = landingBody.toString();
  // 法句是 advertised 短经：经目 URL 收全文，版页 URL 仍只出一页。
  expect(landingHtml).toContain("諸惡莫作");
  expect(landingHtml).toContain("完整原文 · 本页阅读");
  expect(landingBody.byteLength).toBeLessThan(3_000_000);
  expect((await folio.body()).byteLength).toBeLessThan(300_000);

  const missing = await request.get("/jingzang/fajujing/999-9999z");
  expect(missing.status()).toBe(404);

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/fajujing/002-0567a");
  expect(sitemap).toContain("/jingzang/fahuajing/007-0062c");
});

test("新增法华经完整原文可分页阅读并保留稳定锚点", async ({ page }) => {
  await page.goto("/jingzang/fahuajing#T0262.007.0062c14");
  await page.waitForURL(/\/jingzang\/fahuajing\/007-0062c#T0262\.007\.0062c14$/);
  await expect(page.locator('[id="T0262.007.0062c14"]')).toBeVisible();
  await expect(page.getByText(/全经 5343 稳定行段/)).toBeVisible();
});

test("新增维摩诘经完整原文可分页阅读并保留末卷锚点", async ({ page, request }) => {
  await page.goto("/jingzang/weimojiejing#T0475.003.0557b26");
  await page.waitForURL(/\/jingzang\/weimojiejing\/003-0557b#T0475\.003\.0557b26$/);
  await expect(page.locator('[id="T0475.003.0557b26"]')).toBeVisible();
  await expect(page.getByText(/全经 1786 稳定行段/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/weimojiejing/003-0557b");
  expect(sitemap).toContain("/jingzang/dasheng-ru-lengqiejing/007-0640c");
});

test("四部阿含全本可分页阅读并保持超长经稳定锚点", async ({ page, request }) => {
  await page.goto("/jingzang/zhongahanjing#T0026.060.0809c14");
  await page.waitForURL(/\/jingzang\/zhongahanjing\/060-0809c#T0026\.060\.0809c14$/);
  await expect(page.locator('[id="T0026.060.0809c14"]')).toBeVisible();
  await expect(page.getByText(/全经 33424 稳定行段/)).toBeVisible();

  const folio = await request.get("/jingzang/zaahanjing/050-0373b");
  expect(folio.ok()).toBeTruthy();
  expect((await folio.body()).byteLength).toBeLessThan(300_000);
  const directory = await request.get("/jingzang/zaahanjing");
  expect(directory.ok()).toBeTruthy();
  const directoryBody = await directory.body();
  const directoryHtml = directoryBody.toString();
  // 杂阿含是 advertised 长经：经目 URL 只开卷第一卷，末卷仍走版页。
  expect(directoryHtml).toContain("如是我聞");
  expect(directoryHtml).toContain("开卷原文 · 第一卷");
  expect(directoryHtml).not.toContain("T0099.050.0373b");
  expect(directoryBody.byteLength).toBeLessThan(1_500_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/changahanjing/022-0149c");
  expect(sitemap).toContain("/jingzang/zengyiahanjing/051-0830b");
});

test("般若华严宝积涅槃大部经典可分页阅读且保持作品级去重", async ({ page, request }) => {
  await page.goto("/jingzang/dabaojijing#T0310.120.0685a25");
  await page.waitForURL(/\/jingzang\/dabaojijing\/120-0685a#T0310\.120\.0685a25$/);
  await expect(page.locator('[id="T0310.120.0685a25"]')).toBeVisible();
  await expect(page.getByText(/全经 58977 稳定行段/)).toBeVisible();

  const folio = await request.get("/jingzang/bashi-huayanjing/080-0444c");
  expect(folio.ok()).toBeTruthy();
  expect((await folio.body()).byteLength).toBeLessThan(300_000);
  const directory = await request.get("/jingzang/bashi-huayanjing");
  expect(directory.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/liushi-huayanjing/060-0788b");
  expect(sitemap).toContain("/jingzang/nanben-dabanniepanjing/036-0852b");
});

test("六百卷大般若经作为一个文本表达跨十五个来源资产完整阅读", async ({ page, request }) => {
  test.setTimeout(60_000);
  await page.goto("/jingzang/daboruo-jing#T0220.600.1110b04");
  await page.waitForURL(/\/jingzang\/daboruo-jing\/600-1110b#T0220\.600\.1110b04$/);
  await expect(page.locator('[id="T0220.600.1110b04"]')).toBeVisible();
  await expect(page.getByText(/全经 279477 稳定行段/)).toBeVisible();

  const directory = await request.get("/jingzang/daboruo-jing");
  const folio = await request.get("/jingzang/daboruo-jing/600-1110b");
  expect(directory.ok()).toBeTruthy();
  expect(folio.ok()).toBeTruthy();
  const directoryBody = await directory.body();
  const directoryHtml = directoryBody.toString();
  // 大般若只开卷第一卷原文，不把六百拍进同一 HTML。
  expect(directoryHtml).toContain("如是我聞");
  expect(directoryHtml).toContain("开卷原文 · 第一卷");
  expect(directoryHtml).not.toContain("T0220.600.1110b04");
  expect(directoryBody.byteLength).toBeLessThan(1_500_000);
  expect((await folio.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/daboruo-jing/600-1110b");
});

test("汉译阿含部 T01–T02 固定来源记录完整并保留页栏行锚点", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0002#T0002.001.0150a07");
  await page.waitForURL(/\/jingzang\/taisho-t0002\/001-0150a#T0002\.001\.0150a07$/);
  await expect(page.locator('[id="T0002.001.0150a07"]')).toContainText("如是我聞");
  await expect(page.getByText(/全经 376 稳定行段/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0100#T0100.001.0374a07");
  await page.waitForURL(/\/jingzang\/taisho-t0100\/001-0374a#T0100\.001\.0374a07$/);
  await expect(page.locator('[id="T0100.001.0374a07"]')).toContainText("如是我聞");
  await expect(page.getByText(/全经 10216 稳定行段/)).toBeVisible();

  const directory = await request.get("/jingzang/taisho-t0100");
  const finalFolio = await request.get("/jingzang/taisho-t0151/001-0884b");
  expect(directory.ok()).toBeTruthy();
  expect(finalFolio.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(400_000);
  expect((await finalFolio.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0002/001-0150a");
  expect(sitemap).toContain("/jingzang/taisho-t0151/001-0884b");
});

test("汉译本缘部 T03–T04 固定来源完整并公开关系边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0152#T0152.001.0001a07");
  await page.waitForURL(/\/jingzang\/taisho-t0152\/001-0001a#T0152\.001\.0001a07$/);
  await expect(page.locator('[id="T0152.001.0001a07"]')).toContainText("聞如是");
  await expect(page.getByText(/全经 4441 稳定行段/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0198#T0198.001.0174b12");
  await page.waitForURL(/\/jingzang\/taisho-t0198\/001-0174b#T0198\.001\.0174b12$/);
  await expect(page.locator('[id="T0198.001.0174b12"]')).toContainText("聞如是");
  await expect(page.getByText(/全经 1348 稳定行段/)).toBeVisible();
  await expect(page.getByText("书目关系边界：")).toBeVisible();
  await expect(page.getByText(/Sn\. Aṭṭhaka-vagga/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0213/001-0777a");
  await expect(page.getByText("归属边界：")).toBeVisible();
  await expect(page.getByText(/不将其标作佛陀亲说/)).toBeVisible();

  const directory = await request.get("/jingzang/taisho-t0152");
  const finalFolio = await request.get("/jingzang/taisho-t0213/004-0799c");
  expect(directory.ok()).toBeTruthy();
  expect(finalFolio.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(400_000);
  expect((await finalFolio.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0152/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t0213/004-0799c");
});

test("汉译般若部 T05–T08 完整受控并保留作品、署名与读诵见证边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0221#T0221.001.0001a02");
  await page.waitForURL(/\/jingzang\/taisho-t0221\/001-0001a#T0221\.001\.0001a02$/);
  await expect(page.locator('[id="T0221.001.0001a02"]')).toBeVisible();
  await expect(page.getByText("书目关系边界：")).toBeVisible();

  await page.goto("/jingzang/taisho-t0236b/001-0757a");
  await expect(page.getByText("归属边界：")).toBeVisible();
  await expect(page.getByText(/归属边界：目录保留传统译者署名/)).toBeVisible();
  await expect(page.getByText(/金刚般若经.*汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0250/001-0847c");
  await expect(page.getByText(/归属边界：目录保留传统译者署名/)).toBeVisible();
  await expect(page.getByText(/般若心经.*长短本组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0256/001-0851a");
  await expect(page.getByText(/梵汉对音与读诵见证/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0221/020-0146c");
  expect(sitemap).toContain("/jingzang/taisho-t0256/001-0851a");
});

test("汉译法华部 T09 完整受控并区分全译、节译、仪轨组合与成书争议", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0263#T0263.010.0134b20");
  await page.waitForURL(/\/jingzang\/taisho-t0263\/010-0134b#T0263\.010\.0134b20$/);
  await expect(page.locator('[id="T0263.010.0134b20"]')).toBeVisible();
  await expect(page.getByText(/法华经.*汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0265/001-0197a");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/只对应规范作品的部分章节/).first()).toBeVisible();
  await expect(page.getByText(/薩曇分陀利经.*节译见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0273/001-0365c");
  await expect(page.getByText(/现代研究提出东亚本土成书可能/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0276/001-0383b");
  await expect(page.getByText(/三部法华经仪轨组合/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0265/001-0197a");
  expect(sitemap).toContain("/jingzang/taisho-t0277/001-0389b");
});

test("汉译华严部 T10 完整受控并区分全经、单品、同作品译本与节译见证", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0285#T0285.005.0497b29");
  await page.waitForURL(/\/jingzang\/taisho-t0285\/005-0497b#T0285\.005\.0497b29$/);
  await expect(page.locator('[id="T0285.005.0497b29"]')).toBeVisible();
  await expect(page.getByText(/Daśabhūmika.*《十地经》汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0294/001-0851c");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/只对应规范作品的部分章节/).first()).toBeVisible();
  await expect(page.getByText(/Gaṇḍavyūha.*《入法界品》汉译与节译见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0296/001-0878c");
  await expect(page.getByText(/Bhadracaryāpraṇidhāna.*普贤行愿汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0300/001-0905a");
  await expect(page.getByText(/不思议佛境界相关译本候选/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0302/001-0912a");
  await expect(page.getByText(/来源目录题记为失译/)).toBeVisible();
  await expect(page.getByText(/Tathāgataguṇajñānācintyaviṣayāvatāra 汉译组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0285/005-0497b");
  expect(sitemap).toContain("/jingzang/taisho-t0295/001-0876b");
  expect(sitemap).toContain("/jingzang/taisho-t0304/001-0924b");
});

test("汉译宝积部 T11 完整受控并区分合集组件、同作品译本与版本见证", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0311#T0311.003.0704b09");
  await page.waitForURL(/\/jingzang\/taisho-t0311\/003-0704b#T0311\.003\.0704b09$/);
  await expect(page.locator('[id="T0311.003.0704b09"]')).toBeVisible();
  await expect(page.getByText(/《大宝积经》合集会与独立流通译本/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0315a/001-0770c");
  await expect(page.getByText(/同经号另一版本共享规范作品/)).toBeVisible();
  await expect(page.getByText(/Samantamukhaparivarta.*《普门品经》版本见证组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0318#T0318.002.0902a28");
  await page.waitForURL(/\/jingzang\/taisho-t0318\/002-0902a#T0318\.002\.0902a28$/);
  await expect(page.locator('[id="T0318.002.0902a28"]')).toBeVisible();
  await expect(page.getByText(/Mañjuśrībuddhakṣetraguṇavyūha.*文殊师利佛土庄严汉译组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0315b/001-0777b");
  expect(sitemap).toContain("/jingzang/taisho-t0319/003-0918c");
  expect(sitemap).toContain("/jingzang/taisho-t0320/020-0977a");
});

test("汉译 T12 完整受控并区分异译、校辑本、后分与残篇候选", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0326/001-0042c");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/优波离所问汉译与礼忏节译见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0364/001-0326c");
  await expect(page.getByText(/后世据多种旧译校辑的合成本/)).toBeVisible();
  await expect(page.getByText(/《无量寿经》汉译与校辑见证组/)).toBeVisible();

  await page.goto("/jingzang/nanben-dabanniepanjing/001-0605a");
  await expect(page.getByText(/依据既有译本加治编定的版本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0377/001-0900a");
  await expect(page.getByText("后分见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/规范作品的后分或续接见证/)).toBeVisible();
  await expect(page.getByText(/大乘《大般涅槃经》汉译、校订本与后分见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0388/001-1107b");
  await expect(page.getByText("残篇候选 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/只存一卷或一章/)).toBeVisible();
  await expect(page.getByText(/《大云经》汉文文本家族待考/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0326/001-0042c");
  expect(sitemap).toContain("/jingzang/taisho-t0364/002-0340b");
  expect(sitemap).toContain("/jingzang/taisho-t0377/002-0912a");
  expect(sitemap).toContain("/jingzang/taisho-t0388/001-1110c");
});

test("汉译 T13 大集部完整受控并区分合集、异译、节本与署名争议", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0397/001-0001a");
  await expect(page.getByText(/多个时代、多个译者材料汇成的合集见证/)).toBeVisible();
  await expect(page.getByText(/《大方等大集经》合集与独立流通译本/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0407/001-0662a");
  await expect(page.getByText(/现代研究对实际译者或成书路径存在争议/)).toBeVisible();
  await expect(page.getByText(/《虚空藏菩萨经》汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0412/001-0777c");
  await expect(page.getByText(/东亚本土成书可能/)).toBeVisible();
  await expect(page.getByText(/《地藏菩萨本愿经》译者与成书地争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0417/001-0897c");
  await expect(page.getByText("节本见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/同作品完整传本的后出节本见证/)).toBeVisible();
  await expect(page.getByText(/《般舟三昧经》汉译与节本见证组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0397/060-0407a");
  expect(sitemap).toContain("/jingzang/taisho-t0417/001-0902c");
  expect(sitemap).toContain("/jingzang/taisho-t0424/005-0998a");
});

test("汉译 T14 经集部完整受控并区分异译、版本、部分译出与范围边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0450/001-0404c");
  await expect(page.getByText(/《药师如来本愿经》汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0451/001-0409a");
  await expect(page.getByText(/药师如来本愿与七佛本愿相关文本组/)).toBeVisible();
  await expect(page.getByText(/不在范围差异未经逐章校勘前强行合并/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0446a/001-0364c");
  await expect(page.getByText(/同经号另一版本共享规范作品/)).toBeVisible();
  await expect(page.getByText(/《过去庄严劫千佛名经》版本见证组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0469/001-0509b");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/规范作品的部分章节/)).toBeVisible();
  await expect(page.getByText(/字母品独立译出见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0474/001-0519a");
  await expect(page.getByText(/《维摩诘经》汉译组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0446b/001-0371a");
  expect(sitemap).toContain("/jingzang/taisho-t0469/001-0510a");
  expect(sitemap).toContain("/jingzang/taisho-t0476/006-0588a");
});

test("汉译 T15 经集部完整受控并区分异译、局部译出、撰述与范围候选", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0586/001-0033a");
  await expect(page.getByText(/《思益梵天所问经》汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0606/001-0181c");
  await expect(page.getByText(/不将其标作佛陀亲说/)).toBeVisible();
  await expect(page.getByText(/《修行道地》相关文本家族/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0629/001-0449a");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/《阿阇世王经》汉译与别品译出组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0640/001-0620a");
  await expect(page.getByText("节译见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/《月灯三昧经》与独立译出见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0641/001-0623b");
  await expect(page.getByText(/同题同译者范围待定组/)).toBeVisible();
  await expect(page.getByText(/不把 T0641 计作已验证同作品表达或版本/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0586/004-0062a");
  expect(sitemap).toContain("/jingzang/taisho-t0639/010-0620a");
  expect(sitemap).toContain("/jingzang/taisho-t0652/003-0782c");
});

test("汉译 T16 经集部完整受控并区分异译、合部、单品译出与短本", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0664/001-0359b");
  await expect(page.locator(".reader-header__status").getByText("合部见证 · 完整原文")).toBeVisible();
  await expect(page.getByText(/《金光明经》译本与合部见证组/)).toBeVisible();
  await expect(page.getByText(/不将其冒充单一古代译本/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0677/001-0711b");
  await expect(page.locator(".reader-header__status").getByText("节译见证 · 完整来源记录")).toBeVisible();
  await expect(page.getByText(/《解深密经》全译与单品译出组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0686/001-0780a");
  await expect(page.locator(".reader-header__status").getByText("短本见证 · 完整来源记录")).toBeVisible();
  await expect(page.getByText(/《盂兰盆经》完整文本与短本见证组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0710/001-0819a");
  await expect(page.getByText(/Śālistambasūtra.*《稻芉经》汉译组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0664/008-0402a");
  expect(sitemap).toContain("/jingzang/taisho-t0677/001-0714c");
  expect(sitemap).toContain("/jingzang/taisho-t0712/001-0826a");
});

test("汉译 T17 经集部完整受控并区分版本、候选关系与来源归属", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0751a/001-0573a");
  await expect(page.getByText(/《五无反复经》版本与经号见证组/)).toBeVisible();
  await expect(page.getByText(/与同经号另一版本共享规范作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0821/001-0837b");
  await expect(page.getByText(/Tathāgatagarbha 相关文本候选/)).toBeVisible();
  await expect(page.getByText(/保持独立暂定作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0839/001-0901c");
  await expect(page.getByText(/东亚本土成书可能/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0847/001-0935a");
  await expect(page.getByText(/造、撰、集或论类文本/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0721/070-0417c");
  expect(sitemap).toContain("/jingzang/taisho-t0839/002-0910c");
  expect(sitemap).toContain("/jingzang/taisho-t0847/003-0963a");
});

test("汉译 T18 密教部完整受控并区分版本、局部见证与佛说归属", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0852a/001-0108c");
  await expect(page.getByText(/大毘卢遮那胎藏仪轨 T0852 a\/b 版本见证组/)).toBeVisible();
  await expect(page.getByText(/不改写成佛陀亲说/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0863/001-0193a");
  await expect(page.getByText("局部见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/不冒充完整母作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0865/001-0207a");
  await expect(page.getByText(/T0865／T0874 同题异范围候选/)).toBeVisible();
  await expect(page.getByText(/保留独立作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0893c/003-0692a");
  await expect(page.getByText(/《苏悉地羯罗经》T0893 a\/b\/c 版本见证组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0917/001-0942b");
  await expect(page.getByRole("heading", { level: 1, name: "無畏三藏禪要" })).toBeVisible();
  await expect(page.getByText(/编撰或传授责任/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0848/007-0055a");
  expect(sitemap).toContain("/jingzang/taisho-t0893c/003-0692a");
  expect(sitemap).toContain("/jingzang/taisho-t0917/001-0942b");
});

test("汉译 T19 密教部完整受控并保留版本、组件、争议署名与原始卷号", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t0924a/001-0029b");
  await expect(page.getByText(/《药师如来念诵仪轨》T0924 A\/B 版本见证组/)).toBeVisible();
  await expect(page.getByText(/不据题名或部类自动声称为佛陀逐字亲说/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0946/004-0165c");
  await expect(page.getByRole("heading", { level: 1, name: "大佛頂廣聚陀羅尼經" })).toBeVisible();
  await expect(page.getByText(/题记未载作者或译者/)).toBeVisible();

  await page.goto("/jingzang/taisho-t0983b/001-0441b");
  await expect(page.getByText("局部见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/撰、述、集、记、注、校、请来或口受/)).toBeVisible();

  await page.goto("/jingzang/lengyanjing/001-0105b");
  await expect(page.getByText(/现代研究对成书与翻译史存在争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1027b/001-0735a");
  await expect(page.getByText(/《金刚光焰止风雨陀罗尼经》T1027 a\/b 版本见证组/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t0924b/001-0030b");
  expect(sitemap).toContain("/jingzang/taisho-t0983b/001-0441b");
  expect(sitemap).toContain("/jingzang/taisho-t1029/001-0744a");
});

test("汉译 T20 密教部完整受控并保留版本、组件、注校与口受边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1057a/001-0083b");
  await expect(page.getByText(/千眼千臂观世音菩萨陀罗尼神咒经 T1057 a\/b 版本见证/)).toBeVisible();
  await expect(page.getByText(/不据题名或部类自动声称为佛陀逐字亲说/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1062b/001-0114b");
  await expect(page.getByText(/T1062 咒本与无署名陀罗尼组件候选/)).toBeVisible();
  await expect(page.getByText(/题记未载作者或译者/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1111/001-0489a");
  await expect(page.getByRole("heading", { level: 1, name: "青頸觀自在菩薩心陀羅尼經" })).toBeVisible();
  await expect(page.getByText(/注、校、请来或口受/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1120b/001-0520b");
  await expect(page.getByText("局部见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/T1120 大乐金刚萨埵仪轨与真言组件候选/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1156b/001-0650c");
  await expect(page.getByRole("heading", { level: 1, name: "宗叡僧正於唐國師所口受" })).toBeVisible();
  await expect(page.getByText("题名载口受传承", { exact: true })).toBeVisible();

  await page.goto("/jingzang/taisho-t1185b/001-0798a");
  await expect(page.getByText(/文殊师利法宝藏陀罗尼经 T1185 A\/B 版本见证/)).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1057a/001-0083b");
  expect(sitemap).toContain("/jingzang/taisho-t1120b/001-0520b");
  expect(sitemap).toContain("/jingzang/taisho-t1198/001-0940a");
});

test("汉译 T21 密教部完整受控并保留版本、品分、论造与译解边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1222a/001-0102a");
  await expect(page.getByText(/圣迦抳忿怒金刚童子成就仪轨经 T1222 a\/b 版本见证/)).toBeVisible();
  await expect(page.getByText(/不据题名或部类自动声称为佛陀逐字亲说/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1276/001-0325c");
  await expect(page.getByText("局部见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByRole("heading", { level: 1, name: "文殊師利菩薩根本大教王經金翅鳥王品" })).toBeVisible();

  await page.goto("/jingzang/taisho-t1361/001-0878b");
  await expect(page.getByRole("heading", { level: 1, name: "六門陀羅尼經論" })).toBeVisible();
  await expect(page.getByText(/造、将来或译解/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1383/001-0904b");
  await expect(page.getByText(/宿命智陀罗尼经题名候选/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1419/001-0936a");
  await expect(page.getByRole("heading", { level: 1, name: "佛說造像量度經解" })).toBeVisible();
  await expect(page.getByText("清 · 工布查布譯解", { exact: true })).toBeVisible();

  await page.goto("/jingzang/taisho-t1420/001-0956b");
  await expect(page.getByRole("heading", { level: 1, name: "龍樹五明論" })).toBeVisible();
  await expect(page.getByText("题名载龙树传统归属", { exact: true })).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1222a/001-0102a");
  expect(sitemap).toContain("/jingzang/taisho-t1276/001-0325c");
  expect(sitemap).toContain("/jingzang/taisho-t1420/002-0968c");
});

test("汉译 T22 律部完整受控并保留广律、戒本、羯磨与译编边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1421/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "彌沙塞部和醯五分律" })).toBeVisible();
  await expect(page.getByText("劉宋 · 佛陀什共竺道生等譯", { exact: true })).toBeVisible();
  await expect(page.getByText(/广律、戒本或羯磨的文本类型/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1422a/001-0194c");
  await expect(page.getByText(/弥沙塞五分戒本 T1422 a\/b 版本见证/)).toBeVisible();
  await expect(page.getByText(/共享作品实体并保留独立版本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1429/001-1015a");
  await expect(page.getByRole("heading", { level: 1, name: "四分律比丘戒本" })).toBeVisible();
  await expect(page.getByText("後秦 · 佛陀耶舍譯；西太原寺沙門懷素集", { exact: true })).toBeVisible();
  await expect(page.getByText(/并列呈现译、集两层责任/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1431/001-1030c");
  await expect(page.getByText("後秦 · 佛陀耶舍譯；西太原寺沙門懷素集", { exact: true })).toBeVisible();
  await expect(page.getByText(/不把编集本简化为单一译经/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1432/001-1041a");
  await expect(page.getByRole("heading", { level: 1, name: "曇無德律部雜羯磨" })).toBeVisible();
  await expect(page.getByText(/四分律、戒本与羯磨文本家族/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1434/001-1065b");
  await expect(page.getByRole("heading", { level: 1, name: "四分比丘尼羯磨法" })).toBeVisible();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT22SourceRecords).toMatchObject({
    denominator: 15,
    controlled: 15,
    fullSourceTexts: 15,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 2,
    attributionBoundaryRecords: 4,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1421/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1429/001-1015a");
  expect(sitemap).toContain("/jingzang/taisho-t1434/001-1072a");
});

test("汉译 T23 律部完整受控并保留十诵律、毘尼解释、事部组件与署名边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1435/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "十誦律" })).toBeVisible();
  await expect(page.getByText("後秦 · 弗若多羅共羅什譯", { exact: true })).toBeVisible();
  await expect(page.getByText(/十诵律、僧尼戒本与羯磨文本家族/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1437/001-0479a");
  await expect(page.getByText("劉宋 · 法顯集出", { exact: true })).toBeVisible();
  await expect(page.getByText(/集出或依律撰出/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1438/001-0489a");
  await expect(page.getByRole("heading", { level: 1, name: "大沙門百一羯磨法" })).toBeVisible();
  await expect(page.getByText("题记未载作者或译者", { exact: true })).toBeVisible();
  await expect(page.getByText(/不补造译者、编者、印度来源或佛陀逐字亲说归属/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1439/001-0496a");
  await expect(page.getByText("劉宋 · 僧璩撰出", { exact: true })).toBeVisible();

  await page.goto("/jingzang/taisho-t1440/009-0558c");
  await expect(page.getByRole("heading", { level: 1, name: "薩婆多毘尼毘婆沙" })).toBeVisible();
  await expect(page.getByText("失譯；西京東禪定沙門智首撰續序", { exact: true })).toBeVisible();
  await expect(page.getByText(/不把序文责任扩张到整部正文/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1442/001-0627a");
  await expect(page.getByText("唐 · 義淨譯", { exact: true })).toBeVisible();
  await expect(page.getByText(/根本说一切有部毘奈耶与事部文本家族/)).toBeVisible();
  await expect(page.getByText(/保留为平行候选而非版本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1447/002-1057b");
  await expect(page.getByRole("heading", { level: 1, name: "根本說一切有部毘奈耶皮革事" })).toBeVisible();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT23SourceRecords).toMatchObject({
    denominator: 13,
    controlled: 13,
    fullSourceTexts: 13,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 4,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1435/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1440/009-0564c");
  expect(sitemap).toContain("/jingzang/taisho-t1447/002-1057b");
});

test("汉译 T24 律部完整受控并保留异本、异译、节出、疑伪与传统归属边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1448/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "根本說一切有部毘奈耶藥事" })).toBeVisible();
  await expect(page.getByText(/根本说一切有部毘奈耶及事部文本家族/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1467a/001-0910b");
  await expect(page.getByRole("definition").filter({ hasText: "後漢 · 安世高譯" })).toBeVisible();
  await expect(page.getByText(/传统译者题记，同时公开现代研究/)).toBeVisible();
  await expect(page.getByText(/T1467 a\/b 版本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1467b/001-0911a");
  await expect(page.getByRole("definition").filter({ hasText: "题记未载作者或译者" })).toBeVisible();
  await expect(page.getByText(/不把该署名自动转移到本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1482/001-0958a");
  await expect(page.getByRole("heading", { level: 1, name: "佛阿毘曇經出家相品" })).toBeVisible();
  await expect(page.locator(".reader-header__status").getByText("局部见证 · 完整来源记录", { exact: true })).toBeVisible();

  await page.goto("/jingzang/taisho-t1483a/001-0972b");
  await expect(page.getByRole("definition").filter({ hasText: "失譯；现存形态与中国编纂层有争议" })).toBeVisible();
  await expect(page.getByText(/T1483 a\/b 版本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1484/001-0997a");
  await expect(page.getByRole("heading", { level: 1, name: "梵網經" })).toBeVisible();
  await expect(page.getByText(/现代研究对译者归属、中国撰述层或形成年代的争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1489/001-1075c");
  await expect(page.getByText(/Paramārthasaṃvṛtisatyanirdeśa 汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1501/001-1110b");
  await expect(page.getByText(/瑜伽行派菩萨戒羯磨与戒本文本家族/)).toBeVisible();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT24SourceRecords).toMatchObject({
    denominator: 59,
    controlled: 59,
    fullSourceTexts: 58,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedEditionWitnesses: 4,
    attributionBoundaryRecords: 21,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1448/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1484/001-0997a");
  expect(sitemap).toContain("/jingzang/taisho-t1501/001-1110b");
});

test("汉译 T25 释经论部完整受控并保留异译、异本、根本论复注与作者争议", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1505/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "四阿鋡暮抄解" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "婆素跋陀造 · 符秦 · 鳩摩羅佛提等譯" })).toBeVisible();
  await expect(page.getByText(/Tridharmakaśāstra.*《三法度论》汉译组/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1509/001-0057a");
  await expect(page.getByRole("heading", { level: 1, name: "大智度論" })).toBeVisible();
  await expect(page.getByText(/传统作者题记，同时公开现代研究/)).toBeVisible();
  await expect(page.getByText(/《摩诃般若波罗蜜经》与《大智度论》经论关系/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1510a/001-0757a");
  await expect(page.getByText(/无著《金刚般若论》T1510 a\/b 异本见证/)).toBeVisible();
  await expect(page.getByText(/共享一个作品实体，同时保留两套卷次与异文系统/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1512/001-0798a");
  await expect(page.getByRole("heading", { level: 1, name: "金剛仙論" })).toBeVisible();
  await expect(page.getByText(/传统作者与解释者题记，同时公开真伪或成书来源争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1513/001-0875a");
  await expect(page.getByText(/世亲《金刚般若论释》汉译组/)).toBeVisible();
  await expect(page.getByText(/无著论颂与世亲论释根本颂—复注关系/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1517/001-0900c");
  await expect(page.getByText(/《佛母般若圆集要义论》根本论与释论关系/)).toBeVisible();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT25SourceRecords).toMatchObject({
    denominator: 15,
    controlled: 15,
    fullSourceTexts: 15,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 4,
    verifiedEditionWitnesses: 2,
    attributionBoundaryRecords: 15,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1505/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1509/100-0756c");
  expect(sitemap).toContain("/jingzang/taisho-t1518/001-0914a");
});

test("汉译 T26 释经论与毘昙部完整受控并保留异译、异传、根本经论和作者边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1519/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "妙法蓮華經憂波提舍" })).toBeVisible();
  await expect(page.getByText(/《法华论》两种汉译与《法华经》根本经关系/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1529/001-0283a");
  await expect(page.getByRole("heading", { level: 1, name: "遺教經論" })).toBeVisible();
  await expect(page.getByText(/归属边界：来源保留世亲造、真谛译.*很可能是汉地撰述/)).toBeVisible();
  await expect(page.getByText(/《佛遗教经》与《遗教经论》关系及来源争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1535/001-0364c");
  await expect(page.getByRole("heading", { level: 1, name: "大乘四法經釋" })).toBeVisible();
  await expect(page.getByText("敦煌遗书 · 无署名", { exact: true })).toBeVisible();
  await expect(page.getByText(/《大乘四法经》与敦煌无署名释题/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1541/001-0627a");
  await expect(page.getByText(/Prakaraṇapāda.*《品类足论》两种汉译/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1544/001-0918a");
  await expect(page.getByRole("heading", { level: 1, name: "阿毘達磨發智論" })).toBeVisible();
  await expect(page.getByText(/Jñānaprasthāna.*《发智论》两种汉译与异传/)).toBeVisible();
  await expect(page.getByText(/“六足一身”阿毗达磨文献家族/)).toBeVisible();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT26SourceRecords).toMatchObject({
    denominator: 26,
    controlled: 26,
    fullSourceTexts: 26,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 6,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 26,
    relationAnnotatedRecords: 26,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1519/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1535/001-0364c");
  expect(sitemap).toContain("/jingzang/taisho-t1544/020-1031c");
});

test("汉译 T27《大毘婆沙论》完整受控并保留根本论、广释与传统集体归属边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1545/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "阿毘達磨大毘婆沙論" })).toBeVisible();
  await expect(page.getByRole("definition").filter({ hasText: "五百大阿羅漢等造 · 唐 · 玄奘譯" })).toBeVisible();
  await expect(page.getByText(/Jñānaprasthāna.*《发智论》与《大毘婆沙论》根本论—广释关系/)).toBeVisible();
  await expect(page.getByText(/归属边界：来源保存“五百大阿罗汉等造、玄奘译”.*独立广释作品/)).toBeVisible();

  const lastPage = await request.get("/jingzang/taisho-t1545/200-1004a");
  expect(lastPage.ok()).toBeTruthy();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT27SourceRecords).toMatchObject({
    denominator: 1,
    controlled: 1,
    percentage: 100,
    fullSourceTexts: 1,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 0,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 1,
    relationAnnotatedRecords: 1,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1545/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1545/200-1004a");
});

test("汉译 T28 毘昙部完整受控并区分旧译残存见证、节要、同本异译与独立论释", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1546/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "阿毘曇毘婆沙論" })).toBeVisible();
  await expect(page.getByText(/《大毘婆沙论》玄奘译与残存旧译见证/)).toBeVisible();
  await expect(page.getByText(/归属边界：来源保存《大毘婆沙论》旧译现存六十卷.*不冒充完整译本/)).toBeVisible();

  const t1546LastPage = await request.get("/jingzang/taisho-t1546/060-0415a");
  expect(t1546LastPage.ok()).toBeTruthy();

  await page.goto("/jingzang/taisho-t1556/001-0995c");
  await expect(page.getByRole("heading", { level: 1, name: "薩婆多宗五事論" })).toBeVisible();
  await expect(page.getByText(/《五事论》同本异译、品类足组件与《五事毘婆沙》注释关系/)).toBeVisible();
  await expect(page.getByText(/归属边界：来源分开保存根本论.*不把不同作品、译本或论师撰述改写成佛陀逐字亲说/)).toBeVisible();

  const t1557LastPage = await request.get("/jingzang/taisho-t1557/001-1001b");
  expect(t1557LastPage.ok()).toBeTruthy();

  const coverageResponse = await request.get("/api/v1/corpus/coverage");
  expect(coverageResponse.ok()).toBeTruthy();
  const coverage = await coverageResponse.json();
  expect(coverage.candidateInventory.chineseT28SourceRecords).toMatchObject({
    denominator: 12,
    controlled: 12,
    percentage: 100,
    fullSourceTexts: 11,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedPartialWorkWitnesses: 1,
    verifiedEditionWitnesses: 0,
    attributionBoundaryRecords: 12,
    relationAnnotatedRecords: 8,
    newWorks: 10,
    controlledWorks: 11,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1546/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1546/060-0415a");
  expect(sitemap).toContain("/jingzang/taisho-t1557/001-1001b");
});

test("汉译 T29 毘昙部完整受控并区分俱舍释异译、本颂、注疏节本与众贤广略论", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1558/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "阿毘達磨俱舍論" })).toBeVisible();
  await expect(page.getByText(/《俱舍论释》同本异译与独立本颂关系/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1561/001-0325a");
  await expect(page.getByRole("heading", { level: 1, name: "俱舍論實義疏" })).toBeVisible();
  await expect(page.getByText(/安慧《俱舍论实义疏》极端节本见证/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1563/001-0777a");
  await expect(page.getByRole("heading", { level: 1, name: "阿毘達磨藏顯宗論" })).toBeVisible();
  await expect(page.getByText(/众贤《顺正理》广论与《显宗》略论关系/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1558/030-0159b",
    "/jingzang/taisho-t1561/005-0328a",
    "/jingzang/taisho-t1562/080-0775c",
    "/jingzang/taisho-t1563/040-0977c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT29SourceRecords).toMatchObject({
    denominator: 6,
    controlled: 6,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 2,
    verifiedPartialWorkWitnesses: 1,
    relationAnnotatedRecords: 6,
    newWorks: 5,
    controlledWorks: 5,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1558/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1561/005-0328a");
  expect(sitemap).toContain("/jingzang/taisho-t1563/040-0977c");
});

test("汉译 T30 中观与瑜伽部完整受控并区分根本论、注释、组成部分和分离见证", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1564/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "中論" })).toBeVisible();
  await expect(page.getByText(/《根本中頌》四種漢譯釋論的作品邊界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1570/001-0182a");
  await expect(page.getByRole("heading", { level: 1, name: "廣百論本" })).toBeVisible();
  await expect(page.getByText(/提婆《百論》《四百論》後半、護法釋與《百字論》邊界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1582/009-1013c");
  await expect(page.getByRole("heading", { level: 1, name: "菩薩善戒經" })).toBeVisible();
  await expect(page.getByText(/《菩薩善戒經》九卷本與分離受戒法/)).toBeVisible();
  await expect(page.getByText(/《菩薩地持經》與《菩薩善戒經》異譯或改編爭議/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1564/004-0039c",
    "/jingzang/taisho-t1567/009-0158c",
    "/jingzang/taisho-t1571/010-0250b",
    "/jingzang/taisho-t1579/100-0882a",
    "/jingzang/taisho-t1583/001-1013c",
    "/jingzang/taisho-t1583/001-1018b",
    "/jingzang/taisho-t1584/003-1035b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT30SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 15,
    partialSourceWitnesses: 6,
    verifiedSameWorkExpressions: 0,
    verifiedPartialWorkWitnesses: 6,
    verifiedSplitWorkWitnesses: 2,
    relationAnnotatedRecords: 20,
    newWorks: 20,
    controlledWorks: 20,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1564/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1579/100-0882a");
  expect(sitemap).toContain("/jingzang/taisho-t1583/001-1018b");
  expect(sitemap).toContain("/jingzang/taisho-t1584/003-1035b");
});

test("汉译 T31 瑜伽部完整受控并区分异译、根本论、释论、组成部分和异本", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1585/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "成唯識論" })).toBeVisible();
  await expect(page.getByText(/《唯识三十颂》异译与《成唯识论》复合注释边界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1615/001-0855c");
  await expect(page.getByRole("heading", { level: 1, name: "王法正理論" })).toBeVisible();
  await expect(page.getByText(/《瑜伽师地论》卷六十一与《王法正理论》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1619/001-0882c");
  await expect(page.getByRole("heading", { level: 1, name: "無相思塵論" })).toBeVisible();
  await expect(page.getByText(/陈那《观所缘缘论》两译与护法释/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1585/010-0060a",
    "/jingzang/taisho-t1595/015-0270b",
    "/jingzang/taisho-t1602/020-0583b",
    "/jingzang/taisho-t1606/016-0774a",
    "/jingzang/taisho-t1627/001-0896b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT31SourceRecords).toMatchObject({
    denominator: 43,
    controlled: 43,
    percentage: 100,
    fullSourceTexts: 43,
    partialSourceWitnesses: 0,
    verifiedSameWorkExpressions: 21,
    relationAnnotatedRecords: 38,
    newWorks: 31,
    controlledWorks: 31,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1585/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1595/015-0270b");
  expect(sitemap).toContain("/jingzang/taisho-t1602/020-0583b");
  expect(sitemap).toContain("/jingzang/taisho-t1627/001-0896b");
});

test("汉译 T32 论集部完整受控并区分异译、异本、音写、文类与归属", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1628/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "因明正理門論本" })).toBeVisible();
  await expect(page.getByText(/《因明正理门论》两译与《因明入正理论》边界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1666/001-0575a");
  await expect(page.getByRole("heading", { level: 1, name: "大乘起信論" })).toBeVisible();
  await expect(page.getByText(/《大乘起信论》两版本、释论与汉地形成争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1677/001-0757a");
  await expect(page.getByRole("heading", { level: 1, name: "三身梵讚" })).toBeVisible();
  await expect(page.getByText(/《三身赞》的梵文音写见证与汉译/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1652/001-0486a",
    "/jingzang/taisho-t1669/020-0693b",
    "/jingzang/taisho-t1670a/002-0703c",
    "/jingzang/taisho-t1672/001-0748a",
    "/jingzang/taisho-t1685/001-0773b",
    "/jingzang/taisho-t1692/001-0790c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT32SourceRecords).toMatchObject({
    denominator: 66,
    controlled: 66,
    percentage: 100,
    fullSourceTexts: 65,
    partialSourceWitnesses: 1,
    verifiedSameWorkExpressions: 13,
    verifiedPartialWorkWitnesses: 1,
    relationAnnotatedRecords: 27,
    newWorks: 59,
    controlledWorks: 59,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1628/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1669/020-0693b");
  expect(sitemap).toContain("/jingzang/taisho-t1670a/002-0703c");
  expect(sitemap).toContain("/jingzang/taisho-t1677/001-0757a");
  expect(sitemap).toContain("/jingzang/taisho-t1692/001-0790c");
});

test("汉译 T33 经疏部完整受控并区分根本经、注疏、讲说记录与再注释", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1693/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "人本欲生經註" })).toBeVisible();
  await expect(page.getByText(/《人本欲生经》与道安注/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1702/001-0170a");
  await expect(page.getByRole("heading", { level: 1, name: "金剛經纂要刊定記" })).toBeVisible();
  await expect(page.getByText(/《金刚般若经疏论纂要》与《刊定记》/)).toBeVisible();
  await expect(page.getByText(/独立再注释作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1713/001-0555b");
  await expect(page.getByRole("heading", { level: 1, name: "般若心經略疏連珠記" })).toBeVisible();
  await expect(page.getByText(/法藏《心经略疏》与师会《连珠记》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1717/020-0963c");
  await expect(page.getByRole("heading", { level: 1, name: "法華玄義釋籤" })).toBeVisible();
  await expect(page.getByText(/《法华玄义》与《法华玄义释籤》/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1701/002-0170a",
    "/jingzang/taisho-t1705/005-0286a",
    "/jingzang/taisho-t1706/004-0314a",
    "/jingzang/taisho-t1712/001-0552a",
    "/jingzang/taisho-t1716/010-0814a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT33SourceRecords).toMatchObject({
    denominator: 25,
    controlled: 25,
    percentage: 100,
    fullSourceTexts: 25,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 25,
    attributionBoundaryRecords: 25,
    newWorks: 25,
    controlledWorks: 25,
    subcommentaryGroups: 4,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1693/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1702/007-0228a");
  expect(sitemap).toContain("/jingzang/taisho-t1713/002-0568c");
  expect(sitemap).toContain("/jingzang/taisho-t1717/020-0963c");
});

test("汉译 T34 经疏部完整受控并保持章节、注释、再注释与争议根本经边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1718/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "妙法蓮華經文句" })).toBeVisible();
  await expect(page.getByText(/智顗《妙法莲华经文句》与湛然《法华文句记》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1724/001-0854c");
  await expect(page.getByRole("heading", { level: 1, name: "法華玄贊義決" })).toBeVisible();
  await expect(page.getByText(/窺基《妙法莲华经玄赞》与慧沼《法华玄赞义决》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1727/001-0892a");
  await expect(page.getByRole("heading", { level: 1, name: "觀音玄義記" })).toBeVisible();
  await expect(page.getByText(/智顗、灌顶《观音玄义》与知礼《观音玄义记》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1730/001-0961a");
  await expect(page.getByRole("heading", { level: 1, name: "金剛三昧經論" })).toBeVisible();
  await expect(page.getByText(/《金刚三昧经》与元晓《金刚三昧经论》/)).toBeVisible();
  await expect(page.getByText(/不把注疏改写成经文表达或佛陀逐字亲说/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1719/010-0360a",
    "/jingzang/taisho-t1726/002-0892a",
    "/jingzang/taisho-t1728/002-0936a",
    "/jingzang/taisho-t1729/004-0960b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT34SourceRecords).toMatchObject({
    denominator: 13,
    controlled: 13,
    percentage: 100,
    fullSourceTexts: 13,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 13,
    attributionBoundaryRecords: 13,
    newWorks: 13,
    controlledWorks: 13,
    rootTreatiseCommentaryGroups: 3,
    subcommentaryGroups: 4,
    relatedDistinctWorkGroups: 3,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1718/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1719/010-0360a");
  expect(sitemap).toContain("/jingzang/taisho-t1724/001-0870c");
  expect(sitemap).toContain("/jingzang/taisho-t1729/004-0960b");
  expect(sitemap).toContain("/jingzang/taisho-t1730/003-1008a");
});

test("汉译 T35 华严经疏部完整受控并保持六十卷、八十卷根经及再注释边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1731/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "華嚴遊意" })).toBeVisible();
  await expect(page.getByText(/六十卷本《大方广佛华严经》与四部游意、搜玄、探玄及纲目/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1733/001-0107a");
  await expect(page.getByRole("heading", { level: 1, name: "華嚴經探玄記" })).toBeVisible();
  await expect(page.getByText(/法藏《华严经探玄记》与《花严经文义纲目》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1735/001-0503a");
  await expect(page.getByRole("heading", { level: 1, name: "大方廣佛華嚴經疏" })).toBeVisible();
  await expect(page.getByText(/八十卷本《大方广佛华严经》、澄观疏与随疏演义钞/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1732/005-0106b",
    "/jingzang/taisho-t1733/020-0492b",
    "/jingzang/taisho-t1734/001-0492b",
    "/jingzang/taisho-t1735/060-0963a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT35SourceRecords).toMatchObject({
    denominator: 5,
    controlled: 5,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 5,
    attributionBoundaryRecords: 5,
    newWorks: 5,
    controlledWorks: 5,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 3,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t1731/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t1732/005-0106b");
  expect(sitemap).toContain("/jingzang/taisho-t1733/020-0492b");
  expect(sitemap).toContain("/jingzang/taisho-t1734/001-0492b");
  expect(sitemap).toContain("/jingzang/taisho-t1735/060-0963a");
});

test("汉译 T36 华严疏钞论义完整受控并保持根经、经疏、再注释与同作者作品边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1736/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "大方廣佛華嚴經隨疏演義鈔" })).toBeVisible();
  await expect(page.getByText(/八十卷本《大方广佛华严经》、澄观疏与随疏演义钞/)).toBeVisible();
  await expect(page.getByText(/独立再注释作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1739/001-0721a");
  await expect(page.getByRole("heading", { level: 1, name: "新華嚴經論" })).toBeVisible();
  await expect(page.getByText(/李通玄《新华严经论》《卷卷大意略叙》与《修行次第决疑论》/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1743/001-1064c");
  await expect(page.getByRole("heading", { level: 1, name: "皇帝降誕日於麟德殿講大方廣佛華嚴經玄義一部" })).toBeVisible();
  await expect(page.getByText(/根本经、直接注疏、再注释、略策、章释、论、卷意、决疑论、观门骨目与宫廷讲义保持十个作品实体/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1736/090-0701a",
    "/jingzang/taisho-t1737/001-0701b",
    "/jingzang/taisho-t1738/001-0709c",
    "/jingzang/taisho-t1739/040-1008b",
    "/jingzang/taisho-t1740/001-1008c",
    "/jingzang/taisho-t1741/004-1049c",
    "/jingzang/taisho-t1742/002-1064c",
    "/jingzang/taisho-t1743/001-1066c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT36SourceRecords).toMatchObject({
    denominator: 8,
    controlled: 8,
    percentage: 100,
    fullSourceTexts: 8,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 8,
    attributionBoundaryRecords: 8,
    newWorks: 8,
    controlledWorks: 8,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });

  const sitemap = await readSitemaps(request);
  for (const path of [
    "/jingzang/taisho-t1736/001-0001a",
    "/jingzang/taisho-t1737/001-0701b",
    "/jingzang/taisho-t1738/001-0709c",
    "/jingzang/taisho-t1739/001-0721a",
    "/jingzang/taisho-t1740/001-1008c",
    "/jingzang/taisho-t1741/001-1011c",
    "/jingzang/taisho-t1742/001-1049c",
    "/jingzang/taisho-t1743/001-1064c",
  ]) expect(sitemap).toContain(path);
});

test("汉译 T37 净土、胜鬘与涅槃经疏完整受控并保持根经、再注释、讲说集解与同题异作边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1745/001-0091a");
  await expect(page.getByRole("heading", { level: 1, name: "無量壽經義疏" })).toBeVisible();
  await expect(page.getByText(/慧远与吉藏两部《无量寿经义疏》/)).toBeVisible();
  await expect(page.getByText(/相同题名与共同根经不构成同一作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1751/001-0195a");
  await expect(page.getByRole("heading", { level: 1, name: "觀無量壽佛經疏妙宗鈔" })).toBeVisible();
  await expect(page.getByText(/《观无量寿佛经》、智顗说疏与知礼《妙宗钞》/)).toBeVisible();
  await expect(page.getByText(/根本经、讲说记录与再注释分层登记/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1763/001-0377a");
  await expect(page.getByRole("heading", { level: 1, name: "大般涅槃經集解" })).toBeVisible();
  await expect(page.getByText(/南本《大般涅槃经》与宝亮等《大般涅槃经集解》/)).toBeVisible();
  await expect(page.getByText(/独立注释作品，不是南本根经的另一表达/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1744/003-0090c",
    "/jingzang/taisho-t1748/003-0171a",
    "/jingzang/taisho-t1751/006-0233b",
    "/jingzang/taisho-t1754/003-0305c",
    "/jingzang/taisho-t1758/003-0348a",
    "/jingzang/taisho-t1762/001-0375a",
    "/jingzang/taisho-t1763/071-0611a",
    "/jingzang/taisho-t1764/010-0903c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT37SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 21,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 21,
    attributionBoundaryRecords: 21,
    newWorks: 21,
    controlledWorks: 21,
    rootTreatiseCommentaryGroups: 6,
    subcommentaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });

  const sitemap = await readSitemaps(request);
  for (const id of Array.from({ length: 21 }, (_, index) => 1744 + index)) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T38 涅槃、药师、弥勒与维摩经疏完整受控并保持多根经、略疏、再注释及同作者异作边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1766/001-0015b");
  await expect(page.getByRole("heading", { level: 1, name: "涅槃玄義發源機要" })).toBeVisible();
  await expect(page.getByText(/《大般涅槃经》、灌顶《玄义》与智圆《发源机要》/)).toBeVisible();
  await expect(page.getByText(/根经、玄义与再注释分层登记/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1774/001-0303b");
  await expect(page.getByRole("heading", { level: 1, name: "三彌勒經疏" })).toBeVisible();
  await expect(page.getByText(/弥勒上生、下生成佛与大成佛三经及憬兴《三弥勒经疏》/)).toBeVisible();
  await expect(page.getByText(/多根经注疏仍是一个独立诠释作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1779/001-0711a");
  await expect(page.getByRole("heading", { level: 1, name: "維摩經略疏垂裕記" })).toBeVisible();
  await expect(page.getByText(/《维摩诘所说经》、智顗说湛然略疏与智圆《垂裕记》/)).toBeVisible();
  await expect(page.getByText(/根经、略疏和垂裕记分层登记/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1767/033-0230a",
    "/jingzang/taisho-t1775/010-0420a",
    "/jingzang/taisho-t1778/010-0710a",
    "/jingzang/taisho-t1779/010-0851c",
    "/jingzang/taisho-t1781/006-0991b",
    "/jingzang/taisho-t1782/006-1114b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT38SourceRecords).toMatchObject({
    denominator: 18,
    controlled: 18,
    percentage: 100,
    fullSourceTexts: 18,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 18,
    attributionBoundaryRecords: 18,
    newWorks: 18,
    controlledWorks: 18,
    rootTreatiseCommentaryGroups: 6,
    subcommentaryGroups: 2,
    relatedDistinctWorkGroups: 3,
  });

  const sitemap = await readSitemaps(request);
  for (const id of Array.from({ length: 18 }, (_, index) => 1765 + index)) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T39 金光明、楞伽及显密经疏完整受控并保持再注释、范围与传统归属边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1784/001-0012b");
  await expect(page.getByRole("heading", { level: 1, name: "金光明經玄義拾遺記" })).toBeVisible();
  await expect(page.getByText(/《金光明经》、智顗说《玄义》与知礼《玄义拾遗记》/)).toBeVisible();
  await expect(page.getByText(/根经、玄义讲说记录与再注释分层登记/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1797/001-0790a");
  await expect(page.getByRole("heading", { level: 1, name: "大毘盧遮那經供養次第法疏" })).toBeVisible();
  await expect(page.getByText(/全经疏、卷七仪轨疏与根本经的范围和责任不同/)).toBeVisible();
  await expect(page.getByText(/T1797 只解释第七卷供养次第法/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1799/001-0823a");
  await expect(page.getByRole("heading", { level: 1, name: "首楞嚴義疏注經" })).toBeVisible();
  await expect(page.getByText(/存在注疏传统不能反向消除 T0945 的译者与成书争议/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1801/001-0977a");
  await expect(page.getByRole("heading", { level: 1, name: "請觀音經疏闡義鈔" })).toBeVisible();
  await expect(page.getByText(/根经、直接疏与再注释分层登记/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1783/002-0012a",
    "/jingzang/taisho-t1786/006-0160a",
    "/jingzang/taisho-t1791/010-0504c",
    "/jingzang/taisho-t1796/020-0789c",
    "/jingzang/taisho-t1803/002-1040c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT39SourceRecords).toMatchObject({
    denominator: 21,
    controlled: 21,
    percentage: 100,
    fullSourceTexts: 21,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 21,
    attributionBoundaryRecords: 21,
    newWorks: 21,
    controlledWorks: 21,
    rootTreatiseCommentaryGroups: 14,
    subcommentaryGroups: 3,
    relatedDistinctWorkGroups: 4,
  });

  const sitemap = await readSitemaps(request);
  for (const id of Array.from({ length: 21 }, (_, index) => 1783 + index)) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T40 四分律、菩萨戒及经论疏完整受控并保持再注释、男女众范围与复合责任边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1805/001-0157a");
  await expect(page.getByRole("heading", { level: 1, name: "四分律行事鈔資持記" })).toBeVisible();
  await expect(page.getByText(/《四分律》、道宣《行事钞》与元照《资持记》/)).toBeVisible();
  await expect(page.getByText(/根本广律、律学行事钞和对行事钞的资持记分为三层作品/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1809/001-0511b");
  await expect(page.getByRole("heading", { level: 1, name: "僧羯磨" })).toBeVisible();
  await expect(page.getByText(/通用、僧众与尼众适用范围及编集责任不同/)).toBeVisible();
  await expect(page.getByText(/相似仪式语句不是同一作品证明/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1812/001-0580b");
  await expect(page.getByRole("heading", { level: 1, name: "天台菩薩戒疏" })).toBeVisible();
  await expect(page.getByText(/责任题记明确为明旷删补/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1817/001-0783a");
  await expect(page.getByRole("heading", { level: 1, name: "略明般若末後一頌讚述" })).toBeVisible();
  await expect(page.getByText(/其范围仅为末后一颂/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1820/001-0844c");
  await expect(page.getByRole("heading", { level: 1, name: "佛遺教經論疏節要" })).toBeVisible();
  await expect(page.getByText(/责任题记明确包含宋代节要和明代补注/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1804/003-0156c",
    "/jingzang/taisho-t1806/003-0463a",
    "/jingzang/taisho-t1810/003-0561c",
    "/jingzang/taisho-t1815/002-0718a",
    "/jingzang/taisho-t1819/002-0844b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT40SourceRecords).toMatchObject({
    denominator: 17,
    controlled: 17,
    percentage: 100,
    fullSourceTexts: 17,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 17,
    attributionBoundaryRecords: 17,
    newWorks: 17,
    controlledWorks: 17,
    rootVinayaCommentaryGroups: 4,
    rootTreatiseCommentaryGroups: 5,
    subcommentaryGroups: 1,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 4,
  });

  const sitemap = await readSitemaps(request);
  for (const id of Array.from({ length: 17 }, (_, index) => 1804 + index)) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T41 俱舍论三部唐疏完整受控并保持平行注疏与颂疏范围边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1821/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "俱舍論記" })).toBeVisible();
  await expect(page.getByText(/玄奘译《阿毘达磨俱舍论》与普光《俱舍论记》、法宝《俱舍论疏》/)).toBeVisible();
  await expect(page.getByText(/具有独立作者责任、解释结构和全文边界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1822/001-0453a");
  await expect(page.getByRole("heading", { level: 1, name: "俱舍論疏" })).toBeVisible();
  await expect(page.getByText(/共享引论不能据以合并/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1823/001-0813a");
  await expect(page.getByRole("heading", { level: 1, name: "俱舍論頌疏" })).toBeVisible();
  await expect(page.getByText(/圆晖疏以俱舍颂为组织核心/)).toBeVisible();
  await expect(page.getByText(/共同术语和三十卷规模不能消除注释对象与组织范围差异/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1821/030-0452b",
    "/jingzang/taisho-t1822/030-0812c",
    "/jingzang/taisho-t1823/030-0982a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT41SourceRecords).toMatchObject({
    denominator: 3,
    controlled: 3,
    percentage: 100,
    fullSourceTexts: 3,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 3,
    attributionBoundaryRecords: 3,
    newWorks: 3,
    controlledWorks: 3,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 2,
    subcommentaryGroups: 0,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 1,
  });

  const sitemap = await readSitemaps(request);
  for (const id of [1821, 1822, 1823]) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T42 中观与瑜伽五部论疏完整受控并保持根本论、平行注疏与范围边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1824/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "中觀論疏" })).toBeVisible();
  await expect(page.getByText(/十卷隋代疏具有吉藏作者责任、独立解释结构和完整来源边界/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1825/001-0171a");
  await expect(page.getByRole("heading", { level: 1, name: "十二門論疏" })).toBeVisible();
  await expect(page.getByText(/两部注疏分别署吉藏与法藏/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1826/001-0212b");
  await expect(page.getByRole("heading", { level: 1, name: "十二門論宗致義記" })).toBeVisible();
  await expect(page.getByText(/共同根本论不能消除体例与范围差异/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1828/001-0311a");
  await expect(page.getByRole("heading", { level: 1, name: "瑜伽論記" })).toBeVisible();
  await expect(page.getByText(/不是百卷根本论的另一表达/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1824/010-0169b",
    "/jingzang/taisho-t1825/003-0212b",
    "/jingzang/taisho-t1826/002-0231a",
    "/jingzang/taisho-t1827/003-0309c",
    "/jingzang/taisho-t1828/024-0868b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT42SourceRecords).toMatchObject({
    denominator: 5,
    controlled: 5,
    percentage: 100,
    fullSourceTexts: 5,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 5,
    attributionBoundaryRecords: 5,
    newWorks: 5,
    controlledWorks: 5,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 4,
    subcommentaryGroups: 0,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 2,
  });

  const sitemap = await readSitemaps(request);
  for (const id of [1824, 1825, 1826, 1827, 1828]) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T43 六部唯识论疏完整受控并保持根本论、再注释、平行注疏与范围边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1829/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "瑜伽師地論略纂" })).toBeVisible();
  await expect(page.getByText(/不是百卷根本论的另一表达/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1830/001-0229a");
  await expect(page.getByRole("heading", { level: 1, name: "成唯識論述記" })).toBeVisible();
  await expect(page.getByText(/不是窺基述记的同作品表达/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1831/001-0607a");
  await expect(page.getByRole("heading", { level: 1, name: "成唯識論掌中樞要" })).toBeVisible();
  await expect(page.getByText(/共同作者和根本论不能消除体例、篇幅与解释范围差异/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1832/001-0659a");
  await expect(page.getByRole("heading", { level: 1, name: "成唯識論了義燈" })).toBeVisible();
  await expect(page.getByText(/不是 T1830 的同作品表达/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1833/001-0811a");
  await expect(page.getByRole("heading", { level: 1, name: "成唯識論演祕" })).toBeVisible();
  await expect(page.getByText(/共同师承与术语不能据以合并/)).toBeVisible();

  await page.goto("/jingzang/taisho-t1834/001-0978c");
  await expect(page.getByRole("heading", { level: 1, name: "唯識二十論述記" })).toBeVisible();
  await expect(page.getByText(/不是世亲根本论或其玄奘译表达/)).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1829/016-0228b",
    "/jingzang/taisho-t1830/010-0606c",
    "/jingzang/taisho-t1831/002-0658a",
    "/jingzang/taisho-t1832/007-0810b",
    "/jingzang/taisho-t1833/007-0978c",
    "/jingzang/taisho-t1834/002-1009c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT43SourceRecords).toMatchObject({
    denominator: 6,
    controlled: 6,
    percentage: 100,
    fullSourceTexts: 6,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 6,
    attributionBoundaryRecords: 6,
    newWorks: 6,
    controlledWorks: 6,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 3,
    subcommentaryGroups: 2,
    scopeBoundaryGroups: 1,
    relatedDistinctWorkGroups: 3,
  });

  const sitemap = await readSitemaps(request);
  for (const id of [1829, 1830, 1831, 1832, 1833, 1834]) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T44 十七部论疏、因明与大乘义章完整受控并保持责任、译本、再注释和范围边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1836/001-0046a");
  await expect(page.getByRole("heading", { level: 1, name: "大乘百法明門論解" })).toBeVisible();
  await expect(page.getByText(/窺基註解.*普泰增修/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1848/001-0297a");
  await expect(page.getByRole("heading", { level: 1, name: "起信論疏筆削記" })).toBeVisible();
  await expect(page.getByText(/再注释|子璿/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1851/001-0465a");
  await expect(page.getByRole("heading", { level: 1, name: "大乘義章" })).toBeVisible();
  await expect(page.getByText(/综合|義章|义章/).first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1835/003-0046a", "/jingzang/taisho-t1836/002-0052c",
    "/jingzang/taisho-t1837/002-0061a", "/jingzang/taisho-t1838/001-0076b",
    "/jingzang/taisho-t1839/001-0091b", "/jingzang/taisho-t1840/003-0143a",
    "/jingzang/taisho-t1841/001-0158b", "/jingzang/taisho-t1842/001-0174b",
    "/jingzang/taisho-t1843/002-0201c", "/jingzang/taisho-t1844/002-0226a",
    "/jingzang/taisho-t1845/001-0240c", "/jingzang/taisho-t1846/003-0287b",
    "/jingzang/taisho-t1847/001-0295c", "/jingzang/taisho-t1848/020-0409b",
    "/jingzang/taisho-t1849/001-0422b", "/jingzang/taisho-t1850/006-0464b",
    "/jingzang/taisho-t1851/020-0875c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT44SourceRecords).toMatchObject({
    denominator: 17,
    controlled: 17,
    percentage: 100,
    fullSourceTexts: 17,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 17,
    attributionBoundaryRecords: 17,
    newWorks: 17,
    controlledWorks: 17,
    rootVinayaCommentaryGroups: 0,
    rootTreatiseCommentaryGroups: 7,
    rootEditionBoundaryGroups: 2,
    subcommentaryGroups: 1,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 6,
  });

  const sitemap = await readSitemaps(request);
  for (let id = 1835; id <= 1851; id += 1) {
    expect(sitemap).toContain(`/jingzang/taisho-t${id}/`);
  }
});

test("汉译 T45 六十一部东亚宗派、律仪与忏法著述完整受控且不误并根本、注疏和同经号文本", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1858/001-0150a");
  await expect(page.getByRole("heading", { level: 1, name: "肇論" })).toBeVisible();
  await expect(page.getByText(/僧肇作/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1879b/001-0659b");
  await expect(page.getByRole("heading", { level: 1, name: "華嚴關脈義記" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1887b/001-0716a");
  await expect(page.getByRole("heading", { level: 1, name: "法界圖記叢髓錄" })).toBeVisible();
  await expect(page.getByText("卷目录 · 2 卷")).toBeVisible();

  await page.goto("/jingzang/taisho-t1910/001-0967c");
  await expect(page.getByRole("heading", { level: 1, name: "慈悲水懺法" })).toBeVisible();
  await expect(page.getByText("卷目录 · 3 卷")).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1858/001-0150a", "/jingzang/taisho-t1858/001-0161b",
    "/jingzang/taisho-t1879a/001-0656a", "/jingzang/taisho-t1879a/001-0659b",
    "/jingzang/taisho-t1879b/001-0659b", "/jingzang/taisho-t1879b/001-0663a",
    "/jingzang/taisho-t1887a/001-0711a", "/jingzang/taisho-t1887a/001-0716a",
    "/jingzang/taisho-t1887b/001-0716a", "/jingzang/taisho-t1887b/002-0767c",
    "/jingzang/taisho-t1910/001-0967c", "/jingzang/taisho-t1910/003-0978b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT45SourceRecords).toMatchObject({
    denominator: 61,
    controlled: 61,
    percentage: 100,
    fullSourceTexts: 61,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 61,
    attributionBoundaryRecords: 61,
    unsignedResponsibilityRecords: 3,
    newWorks: 61,
    controlledWorks: 61,
    rootTreatiseCommentaryGroups: 1,
    subcommentaryGroups: 1,
    sameNumberBoundaryGroups: 2,
    layeredAttributionGroups: 5,
    scopeBoundaryGroups: 7,
    relatedDistinctWorkGroups: 8,
  });

  const sitemap = await readSitemaps(request);
  const t45Slugs = Array.from({ length: 59 }, (_, index) => 1852 + index).flatMap((id) => {
    if (id === 1879 || id === 1887) return [`taisho-t${id}a`, `taisho-t${id}b`];
    return [`taisho-t${id}`];
  });
  expect(t45Slugs).toHaveLength(61);
  for (const slug of t45Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T46 四十六部天台止观、教观与仪轨完整受控且不因注疏链或文本复用误合并", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1911/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "摩訶止觀" })).toBeVisible();
  await expect(page.getByText(/智顗說/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1943/001-0956c");
  await expect(page.getByRole("heading", { level: 1, name: "略法華三昧補助儀" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1945/001-0957b");
  await expect(page.getByRole("heading", { level: 1, name: "金光明懺法補助儀" })).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1911/001-0001a", "/jingzang/taisho-t1911/010-0140c",
    "/jingzang/taisho-t1920/001-0584b", "/jingzang/taisho-t1920/001-0587b",
    "/jingzang/taisho-t1928/001-0704c", "/jingzang/taisho-t1928/002-0720a",
    "/jingzang/taisho-t1943/001-0956c", "/jingzang/taisho-t1945/001-0961c",
    "/jingzang/taisho-t1956/001-1007a", "/jingzang/taisho-t1956/001-1013b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT46SourceRecords).toMatchObject({
    denominator: 46,
    controlled: 46,
    percentage: 100,
    fullSourceTexts: 46,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 46,
    attributionBoundaryRecords: 46,
    unsignedResponsibilityRecords: 4,
    newWorks: 46,
    controlledWorks: 46,
    rootTreatiseCommentaryGroups: 3,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 7,
    relatedDistinctWorkGroups: 6,
  });

  const sitemap = await readSitemaps(request);
  const t46Slugs = Array.from({ length: 46 }, (_, index) => `taisho-t${1911 + index}`);
  for (const slug of t46Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T47 四十九部净土论著、礼赞仪轨与禅宗语录完整受控且不因同号或高重叠误合并", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t1957/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "略論安樂淨土義" })).toBeVisible();
  await expect(page.getByText(/曇鸞撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t1987a/001-0526b");
  await expect(page.getByRole("heading", { level: 1, name: "撫州曹山元證禪師語錄" })).toBeVisible();

  await page.goto("/jingzang/taisho-t1994b/001-0646a");
  await expect(page.getByRole("heading", { level: 1, name: "楊岐方會和尚後錄" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t1957/001-0001a", "/jingzang/taisho-t1957/001-0004a",
    "/jingzang/taisho-t1969a/001-0148a", "/jingzang/taisho-t1969a/005-0231b",
    "/jingzang/taisho-t1986a/001-0507a", "/jingzang/taisho-t1986b/001-0526b",
    "/jingzang/taisho-t1987a/001-0526b", "/jingzang/taisho-t1987b/002-0544c",
    "/jingzang/taisho-t1994b/001-0646a", "/jingzang/taisho-t1994b/001-0648c",
    "/jingzang/taisho-t2000/001-0984a", "/jingzang/taisho-t2000/010-1064b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT47SourceRecords).toMatchObject({
    denominator: 49,
    controlled: 49,
    percentage: 100,
    fullSourceTexts: 49,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 49,
    attributionBoundaryRecords: 49,
    unsignedResponsibilityRecords: 1,
    newWorks: 49,
    controlledWorks: 49,
    sameNumberBoundaryGroups: 5,
    layeredAttributionGroups: 4,
    scopeBoundaryGroups: 3,
    relatedDistinctWorkGroups: 12,
  });

  const sitemap = await readSitemaps(request);
  const t47Slugs = Array.from({ length: 44 }, (_, index) => 1957 + index).flatMap((id) => {
    if ([1969, 1986, 1987, 1994, 1998].includes(id)) return [`taisho-t${id}a`, `taisho-t${id}b`];
    return [`taisho-t${id}`];
  });
  expect(t47Slugs).toHaveLength(49);
  for (const slug of t47Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T48 二十八部禅宗语录、公案、宗论与清规完整受控且保持传本和责任边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2001/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "宏智禪師廣錄" })).toBeVisible();
  await expect(page.getByText(/集成等編/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2007/001-0337a");
  await expect(page.getByRole("heading", { level: 1, name: "南宗頓教最上大乘摩訶般若波羅蜜經六祖惠能大師於韶州大梵寺施法壇經" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2009/001-0365a");
  await expect(page.getByRole("heading", { level: 1, name: "少室六門" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2001/001-0001a", "/jingzang/taisho-t2001/009-0121a",
    "/jingzang/taisho-t2002a/001-0121a", "/jingzang/taisho-t2002b/001-0137a",
    "/jingzang/taisho-t2007/001-0337a", "/jingzang/taisho-t2007/001-0345b",
    "/jingzang/taisho-t2008/001-0345b", "/jingzang/taisho-t2008/001-0365a",
    "/jingzang/taisho-t2009/001-0365a", "/jingzang/taisho-t2009/001-0376b",
    "/jingzang/taisho-t2012a/001-0379b", "/jingzang/taisho-t2012b/001-0387b",
    "/jingzang/taisho-t2016/001-0415a", "/jingzang/taisho-t2016/100-0957b",
    "/jingzang/taisho-t2019a/001-0999a", "/jingzang/taisho-t2019b/001-1005c",
    "/jingzang/taisho-t2025/001-1109c", "/jingzang/taisho-t2025/008-1160b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT48SourceRecords).toMatchObject({
    denominator: 28,
    controlled: 28,
    percentage: 100,
    fullSourceTexts: 28,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 28,
    attributionBoundaryRecords: 28,
    unsignedResponsibilityRecords: 1,
    newWorks: 28,
    controlledWorks: 28,
    sameNumberBoundaryGroups: 3,
    layeredAttributionGroups: 3,
    scopeBoundaryGroups: 6,
    relatedDistinctWorkGroups: 12,
  });

  const sitemap = await readSitemaps(request);
  const t48Slugs = Array.from({ length: 25 }, (_, index) => 2001 + index).flatMap((id) => {
    if ([2002, 2012, 2019].includes(id)) return [`taisho-t${id}a`, `taisho-t${id}b`];
    return [`taisho-t${id}`];
  });
  expect(t48Slugs).toHaveLength(28);
  for (const slug of t48Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T49 十四部结集、部派论书与佛教史传完整受控且保持续集和责任边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2026/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "撰集三藏及雜藏傳" })).toBeVisible();
  await expect(page.getByText("失譯").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2031/001-0015a");
  await expect(page.getByRole("heading", { level: 1, name: "異部宗輪論" })).toBeVisible();
  await expect(page.getByText(/世友菩薩造 · 唐 · 玄奘譯/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2038/001-0903a");
  await expect(page.getByRole("heading", { level: 1, name: "釋鑑稽古略續集" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2039/001-0953c");
  await expect(page.getByRole("heading", { level: 1, name: "三國遺事" })).toBeVisible();
  await expect(page.getByText(/高麗 · 一然撰/).first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2026/001-0001a", "/jingzang/taisho-t2026/001-0004a",
    "/jingzang/taisho-t2027/001-0004b", "/jingzang/taisho-t2027/001-0007a",
    "/jingzang/taisho-t2028/001-0007a", "/jingzang/taisho-t2028/001-0009c",
    "/jingzang/taisho-t2029/001-0009c", "/jingzang/taisho-t2029/001-0012c",
    "/jingzang/taisho-t2030/001-0012c", "/jingzang/taisho-t2030/001-0014c",
    "/jingzang/taisho-t2031/001-0015a", "/jingzang/taisho-t2031/001-0017b",
    "/jingzang/taisho-t2032/001-0017b", "/jingzang/taisho-t2032/001-0019c",
    "/jingzang/taisho-t2033/001-0020a", "/jingzang/taisho-t2033/001-0022c",
    "/jingzang/taisho-t2034/001-0022c", "/jingzang/taisho-t2034/015-0127c",
    "/jingzang/taisho-t2035/001-0129a", "/jingzang/taisho-t2035/054-0475c",
    "/jingzang/taisho-t2036/001-0477a", "/jingzang/taisho-t2036/022-0735b",
    "/jingzang/taisho-t2037/001-0737a", "/jingzang/taisho-t2037/004-0902c",
    "/jingzang/taisho-t2038/001-0903a", "/jingzang/taisho-t2038/003-0953b",
    "/jingzang/taisho-t2039/001-0953c", "/jingzang/taisho-t2039/005-1019a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT49SourceRecords).toMatchObject({
    denominator: 14,
    controlled: 14,
    percentage: 100,
    fullSourceTexts: 14,
    partialSourceWitnesses: 0,
    relationAnnotatedRecords: 14,
    attributionBoundaryRecords: 14,
    unsignedResponsibilityRecords: 0,
    lostTranslatorResponsibilityRecords: 3,
    newWorks: 14,
    controlledWorks: 14,
    sameNumberBoundaryGroups: 0,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 3,
    continuationBoundaryGroups: 1,
    catalogResponsibilityBoundaryGroups: 1,
    relatedDistinctWorkGroups: 7,
  });

  const sitemap = await readSitemaps(request);
  const t49Slugs = Array.from({ length: 14 }, (_, index) => `taisho-t${2026 + index}`);
  for (const slug of t49Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T50 二十七份佛传与僧尼史传完整受控且保留龙树传双版本边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2047a/001-0184a");
  await expect(page.getByRole("heading", { level: 1, name: "龍樹菩薩傳" })).toBeVisible();
  await expect(page.getByText(/姚秦 · 鳩摩羅什譯/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2047b/001-0185b");
  await expect(page.getByRole("heading", { level: 1, name: "龍樹菩薩傳" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2057/001-0294c");
  await expect(page.getByRole("heading", { level: 1, name: "大唐青龍寺三朝供奉大德行狀" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2064/001-0948b");
  await expect(page.getByRole("heading", { level: 1, name: "神僧傳" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2040/001-0001a", "/jingzang/taisho-t2040/005-0084b",
    "/jingzang/taisho-t2041/001-0084b", "/jingzang/taisho-t2041/001-0099a",
    "/jingzang/taisho-t2042/001-0099a", "/jingzang/taisho-t2042/007-0131a",
    "/jingzang/taisho-t2043/001-0131b", "/jingzang/taisho-t2043/010-0170a",
    "/jingzang/taisho-t2044/001-0170a", "/jingzang/taisho-t2044/001-0172a",
    "/jingzang/taisho-t2045/001-0172a", "/jingzang/taisho-t2045/001-0183a",
    "/jingzang/taisho-t2046/001-0183a", "/jingzang/taisho-t2046/001-0184a",
    "/jingzang/taisho-t2047a/001-0184a", "/jingzang/taisho-t2047a/001-0185b",
    "/jingzang/taisho-t2047b/001-0185b", "/jingzang/taisho-t2047b/001-0186c",
    "/jingzang/taisho-t2048/001-0186c", "/jingzang/taisho-t2048/001-0188a",
    "/jingzang/taisho-t2049/001-0188a", "/jingzang/taisho-t2049/001-0191a",
    "/jingzang/taisho-t2050/001-0191a", "/jingzang/taisho-t2050/001-0198a",
    "/jingzang/taisho-t2051/001-0198a", "/jingzang/taisho-t2051/003-0213b",
    "/jingzang/taisho-t2052/001-0214a", "/jingzang/taisho-t2052/001-0220c",
    "/jingzang/taisho-t2053/001-0220c", "/jingzang/taisho-t2053/010-0280a",
    "/jingzang/taisho-t2054/001-0280a", "/jingzang/taisho-t2054/001-0289c",
    "/jingzang/taisho-t2055/001-0290a", "/jingzang/taisho-t2055/001-0292a",
    "/jingzang/taisho-t2056/001-0292b", "/jingzang/taisho-t2056/001-0294c",
    "/jingzang/taisho-t2057/001-0294c", "/jingzang/taisho-t2057/001-0296a",
    "/jingzang/taisho-t2058/001-0297a", "/jingzang/taisho-t2058/006-0322b",
    "/jingzang/taisho-t2059/001-0322c", "/jingzang/taisho-t2059/014-0423a",
    "/jingzang/taisho-t2060/001-0425a", "/jingzang/taisho-t2060/030-0707a",
    "/jingzang/taisho-t2061/001-0709a", "/jingzang/taisho-t2061/030-0900a",
    "/jingzang/taisho-t2062/001-0901a", "/jingzang/taisho-t2062/008-0934a",
    "/jingzang/taisho-t2063/001-0934a", "/jingzang/taisho-t2063/004-0948a",
    "/jingzang/taisho-t2064/001-0948b", "/jingzang/taisho-t2064/009-1015a",
    "/jingzang/taisho-t2065/001-1015a", "/jingzang/taisho-t2065/002-1023a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT50SourceRecords).toMatchObject({
    denominator: 27,
    controlled: 27,
    percentage: 100,
    fullSourceTexts: 27,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 2,
    relationAnnotatedRecords: 27,
    attributionBoundaryRecords: 27,
    unsignedResponsibilityRecords: 2,
    lostTranslatorResponsibilityRecords: 1,
    newWorks: 26,
    controlledWorks: 26,
    rootEditionBoundaryGroups: 1,
    editionOrRecensionGroups: 1,
    sameNumberBoundaryGroups: 1,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 6,
    continuationBoundaryGroups: 1,
    sourceReuseBoundaryGroups: 2,
    relatedDistinctWorkGroups: 9,
  });

  const sitemap = await readSitemaps(request);
  const t50Slugs = Array.from({ length: 26 }, (_, index) => 2040 + index).flatMap((id) =>
    id === 2047 ? ["taisho-t2047a", "taisho-t2047b"] : [`taisho-t${id}`]);
  expect(t50Slugs).toHaveLength(27);
  for (const slug of t50Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T51 三十六份求法传、灯录、游记与方志完整受控且保留责任和续修边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2068/001-0048b");
  await expect(page.getByRole("heading", { level: 1, name: "法華傳記" })).toBeVisible();
  await expect(page.getByText(/唐 · 僧詳撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2070/001-0104a");
  await expect(page.getByRole("heading", { level: 1, name: "往生西方淨土瑞應傳" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2087/001-0867b");
  await expect(page.getByRole("heading", { level: 1, name: "大唐西域記" })).toBeVisible();
  await expect(page.getByText(/唐 · 玄奘譯．辯機撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2090/001-0996a");
  await expect(page.getByRole("heading", { level: 1, name: "釋迦牟尼如來像法滅盡之記" })).toBeVisible();
  await expect(page.getByText(/唐 · 法成譯/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2098/001-1092c");
  await expect(page.getByRole("heading", { level: 1, name: "古清涼傳" })).toBeVisible();
  await page.goto("/jingzang/taisho-t2100/001-1127a");
  await expect(page.getByRole("heading", { level: 1, name: "續清涼傳" })).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2066/001-0001a", "/jingzang/taisho-t2066/002-0012b",
    "/jingzang/taisho-t2067/001-0012b", "/jingzang/taisho-t2067/010-0048b",
    "/jingzang/taisho-t2068/001-0048b", "/jingzang/taisho-t2068/010-0097a",
    "/jingzang/taisho-t2069/001-0097a", "/jingzang/taisho-t2069/001-0103c",
    "/jingzang/taisho-t2070/001-0104a", "/jingzang/taisho-t2070/001-0108b",
    "/jingzang/taisho-t2071/001-0108b", "/jingzang/taisho-t2071/003-0126b",
    "/jingzang/taisho-t2072/001-0126b", "/jingzang/taisho-t2072/003-0153a",
    "/jingzang/taisho-t2073/001-0153a", "/jingzang/taisho-t2073/005-0173a",
    "/jingzang/taisho-t2074/001-0173b", "/jingzang/taisho-t2074/001-0178b",
    "/jingzang/taisho-t2075/001-0179a", "/jingzang/taisho-t2075/001-0196b",
    "/jingzang/taisho-t2076/001-0196b", "/jingzang/taisho-t2076/030-0467a",
    "/jingzang/taisho-t2077/001-0469a", "/jingzang/taisho-t2077/036-0714c",
    "/jingzang/taisho-t2078/001-0715a", "/jingzang/taisho-t2078/009-0768c",
    "/jingzang/taisho-t2079/001-0768c", "/jingzang/taisho-t2079/001-0773b",
    "/jingzang/taisho-t2080/001-0773c", "/jingzang/taisho-t2080/002-0783c",
    "/jingzang/taisho-t2081/001-0783c", "/jingzang/taisho-t2081/002-0787b",
    "/jingzang/taisho-t2082/001-0787b", "/jingzang/taisho-t2082/003-0802a",
    "/jingzang/taisho-t2083/001-0802a", "/jingzang/taisho-t2083/002-0826a",
    "/jingzang/taisho-t2084/001-0826a", "/jingzang/taisho-t2084/003-0856c",
    "/jingzang/taisho-t2085/001-0857a", "/jingzang/taisho-t2085/001-0866c",
    "/jingzang/taisho-t2086/001-0866c", "/jingzang/taisho-t2086/001-0867b",
    "/jingzang/taisho-t2087/001-0867b", "/jingzang/taisho-t2087/012-0947c",
    "/jingzang/taisho-t2088/001-0948a", "/jingzang/taisho-t2088/002-0975a",
    "/jingzang/taisho-t2089/001-0975a", "/jingzang/taisho-t2089/001-0995c",
    "/jingzang/taisho-t2090/001-0996a", "/jingzang/taisho-t2090/001-0997b",
    "/jingzang/taisho-t2091/001-0997c", "/jingzang/taisho-t2091/001-0998b",
    "/jingzang/taisho-t2092/001-0999a", "/jingzang/taisho-t2092/005-1022b",
    "/jingzang/taisho-t2093/001-1022b", "/jingzang/taisho-t2093/001-1024a",
    "/jingzang/taisho-t2094/001-1024a", "/jingzang/taisho-t2094/001-1024b",
    "/jingzang/taisho-t2095/001-1024c", "/jingzang/taisho-t2095/005-1052a",
    "/jingzang/taisho-t2096/001-1052a", "/jingzang/taisho-t2096/001-1055c",
    "/jingzang/taisho-t2097/001-1055c", "/jingzang/taisho-t2097/003-1092b",
    "/jingzang/taisho-t2098/001-1092c", "/jingzang/taisho-t2098/002-1100c",
    "/jingzang/taisho-t2099/001-1101a", "/jingzang/taisho-t2099/003-1127a",
    "/jingzang/taisho-t2100/001-1127a", "/jingzang/taisho-t2100/002-1135a",
    "/jingzang/taisho-t2101/001-1135a", "/jingzang/taisho-t2101/001-1140b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT51SourceRecords).toMatchObject({
    denominator: 36,
    controlled: 36,
    percentage: 100,
    fullSourceTexts: 36,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    relationAnnotatedRecords: 36,
    attributionBoundaryRecords: 36,
    unsignedResponsibilityRecords: 5,
    lostTranslatorResponsibilityRecords: 0,
    newWorks: 36,
    controlledWorks: 36,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 10,
    continuationBoundaryGroups: 2,
    sourceReuseBoundaryGroups: 5,
    sameAuthorCompanionWorkGroups: 1,
    relatedDistinctWorkGroups: 13,
  });

  const sitemap = await readSitemaps(request);
  const t51Slugs = Array.from({ length: 36 }, (_, index) => `taisho-t${2066 + index}`);
  for (const slug of t51Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T52 十九份护法论辩、感通录与表制文书完整受控且保留续编、材料复用和跨卷边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2102/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "弘明集" })).toBeVisible();
  await expect(page.getByText(/梁 · 僧祐撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2103/001-0097a");
  await expect(page.getByRole("heading", { level: 1, name: "廣弘明集" })).toBeVisible();
  await expect(page.getByText(/唐 · 道宣撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2113/001-0573a");
  await expect(page.getByRole("heading", { level: 1, name: "北山錄" })).toBeVisible();
  await expect(page.getByText(/唐 · 神清撰．慧寶注/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2119/001-0818a");
  await expect(page.getByRole("heading", { level: 1, name: "寺沙門玄奘上表記" })).toBeVisible();
  await expect(page.getByText("传统责任题记未署名").first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2120/001-0826c");
  await expect(page.getByRole("heading", { level: 1, name: "代宗朝贈司空大辨正廣智三藏和上表制集" })).toBeVisible();
  await expect(page.getByText(/唐 · 圓照集/).first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2102/001-0001a", "/jingzang/taisho-t2102/014-0096b",
    "/jingzang/taisho-t2103/001-0097a", "/jingzang/taisho-t2103/030-0361a",
    "/jingzang/taisho-t2104/001-0363a", "/jingzang/taisho-t2104/004-0397b",
    "/jingzang/taisho-t2105/001-0397b", "/jingzang/taisho-t2105/001-0404a",
    "/jingzang/taisho-t2106/001-0404a", "/jingzang/taisho-t2106/003-0435a",
    "/jingzang/taisho-t2107/001-0435a", "/jingzang/taisho-t2107/001-0442b",
    "/jingzang/taisho-t2108/001-0443a", "/jingzang/taisho-t2108/006-0474c",
    "/jingzang/taisho-t2109/001-0474c", "/jingzang/taisho-t2109/002-0489c",
    "/jingzang/taisho-t2110/001-0489c", "/jingzang/taisho-t2110/008-0550c",
    "/jingzang/taisho-t2111/001-0551a", "/jingzang/taisho-t2111/003-0559b",
    "/jingzang/taisho-t2112/001-0559c", "/jingzang/taisho-t2112/003-0571c",
    "/jingzang/taisho-t2113/001-0573a", "/jingzang/taisho-t2113/010-0636c",
    "/jingzang/taisho-t2114/001-0637a", "/jingzang/taisho-t2114/001-0646c",
    "/jingzang/taisho-t2115/001-0646c", "/jingzang/taisho-t2115/019-0750c",
    "/jingzang/taisho-t2116/001-0751a", "/jingzang/taisho-t2116/005-0781a",
    "/jingzang/taisho-t2117/001-0781a", "/jingzang/taisho-t2117/002-0794b",
    "/jingzang/taisho-t2118/001-0794b", "/jingzang/taisho-t2118/005-0817c",
    "/jingzang/taisho-t2119/001-0818a", "/jingzang/taisho-t2119/001-0826c",
    "/jingzang/taisho-t2120/001-0826c", "/jingzang/taisho-t2120/006-0860c",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT52SourceRecords).toMatchObject({
    denominator: 19,
    controlled: 19,
    percentage: 100,
    fullSourceTexts: 19,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    relationAnnotatedRecords: 19,
    attributionBoundaryRecords: 19,
    unsignedResponsibilityRecords: 1,
    lostTranslatorResponsibilityRecords: 0,
    newWorks: 19,
    controlledWorks: 19,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 2,
    continuationBoundaryGroups: 2,
    sourceReuseBoundaryGroups: 3,
    sameAuthorCompanionWorkGroups: 4,
    crossVolumeRelationGroups: 3,
    relatedDistinctWorkGroups: 12,
  });

  const sitemap = await readSitemaps(request);
  const t52Slugs = Array.from({ length: 19 }, (_, index) => `taisho-t${2102 + index}`);
  for (const slug of t52Slugs) expect(sitemap).toContain(`/jingzang/${slug}/`);
});

test("汉译 T53 两部佛教类书完整受控且保留引文复用与分层责任边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2121/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "經律異相" })).toBeVisible();
  await expect(page.getByText(/梁 · 寶唱等集/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2122/001-0269a");
  await expect(page.getByRole("heading", { level: 1, name: "法苑珠林" })).toBeVisible();
  await expect(page.getByText(/唐 · 道世撰/).first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2121/001-0001a",
    "/jingzang/taisho-t2121/050-0268c",
    "/jingzang/taisho-t2122/001-0269a",
    "/jingzang/taisho-t2122/100-1030a",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT53SourceRecords).toMatchObject({
    denominator: 2,
    controlled: 2,
    percentage: 100,
    fullSourceTexts: 2,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    relationAnnotatedRecords: 2,
    attributionBoundaryRecords: 2,
    unsignedResponsibilityRecords: 0,
    lostTranslatorResponsibilityRecords: 0,
    newWorks: 2,
    controlledWorks: 2,
    layeredAttributionGroups: 2,
    scopeBoundaryGroups: 1,
    continuationBoundaryGroups: 0,
    sourceReuseBoundaryGroups: 1,
    sameAuthorCompanionWorkGroups: 0,
    crossVolumeRelationGroups: 0,
    relatedDistinctWorkGroups: 5,
  });

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/taisho-t2121/001-0001a");
  expect(sitemap).toContain("/jingzang/taisho-t2121/050-0268c");
  expect(sitemap).toContain("/jingzang/taisho-t2122/001-0269a");
  expect(sitemap).toContain("/jingzang/taisho-t2122/100-1030a");
});

test("汉译 T54 佛教参考资料与外教文献完整受控且不混入佛经覆盖分子", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2123/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "諸經要集" })).toBeVisible();
  await expect(page.getByText(/唐 · 道世集/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2133a/001-1190a");
  await expect(page.getByRole("heading", { level: 1, name: "梵語千字文" })).toBeVisible();
  await expect(page.getByText(/唐 · 義淨撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2139/010-1270b");
  await expect(page.getByRole("heading", { level: 1, name: "老子化胡經" })).toBeVisible();
  await expect(page.getByText(/传统责任题记未署名/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2144/001-1289a");
  await expect(page.getByRole("heading", { level: 1, name: "大秦景教流行中國碑頌" })).toBeVisible();
  await expect(page.getByText(/唐 · 景淨述/).first()).toBeVisible();

  for (const path of [
    "/jingzang/taisho-t2123/001-0001a",
    "/jingzang/taisho-t2123/020-0194a",
    "/jingzang/taisho-t2128/001-0311a",
    "/jingzang/taisho-t2128/100-0933b",
    "/jingzang/taisho-t2133a/001-1190a",
    "/jingzang/taisho-t2133a/001-1197a",
    "/jingzang/taisho-t2133b/001-1197a",
    "/jingzang/taisho-t2133b/001-1216b",
    "/jingzang/taisho-t2139/001-1266a",
    "/jingzang/taisho-t2139/010-1270b",
    "/jingzang/taisho-t2144/001-1289a",
    "/jingzang/taisho-t2144/001-1290b",
  ]) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT54SourceRecords).toMatchObject({
    denominator: 24,
    controlled: 24,
    percentage: 100,
    fullSourceTexts: 24,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 2,
    relationAnnotatedRecords: 24,
    attributionBoundaryRecords: 24,
    unsignedResponsibilityRecords: 6,
    lostTranslatorResponsibilityRecords: 0,
    nonBuddhistReferenceRecords: 9,
    newWorks: 23,
    controlledWorks: 23,
    rootEditionBoundaryGroups: 1,
    editionOrRecensionGroups: 1,
    sameNumberBoundaryGroups: 2,
    layeredAttributionGroups: 1,
    scopeBoundaryGroups: 2,
    continuationBoundaryGroups: 2,
    sourceReuseBoundaryGroups: 1,
    sameAuthorCompanionWorkGroups: 1,
    crossVolumeRelationGroups: 1,
    irregularJuanSequenceGroups: 1,
    nonBuddhistReferenceGroups: 4,
    relatedDistinctWorkGroups: 12,
  });

  const sitemap = await readSitemaps(request);
  for (const path of [
    "/jingzang/taisho-t2123/001-0001a",
    "/jingzang/taisho-t2123/020-0194a",
    "/jingzang/taisho-t2128/001-0311a",
    "/jingzang/taisho-t2128/100-0933b",
    "/jingzang/taisho-t2133a/001-1190a",
    "/jingzang/taisho-t2133b/001-1216b",
    "/jingzang/taisho-t2139/001-1266a",
    "/jingzang/taisho-t2139/010-1270b",
    "/jingzang/taisho-t2144/001-1289a",
    "/jingzang/taisho-t2144/001-1290b",
  ]) expect(sitemap).toContain(path);
});

test("汉译 T55 佛教经录与书目完整受控且不误标为佛陀逐字亲说", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2145/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "出三藏記集" })).toBeVisible();
  await expect(page.getByText(/梁 · 僧祐撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2168a/001-1087c");
  await expect(page.getByRole("heading", { level: 1, name: "惠運禪師將來教法目錄" })).toBeVisible();
  await expect(page.getByText(/日本 · 惠運撰/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2174b/001-1111c");
  await expect(page.getByRole("heading", { level: 1, name: "禪林寺宗叡僧正目錄" })).toBeVisible();
  await expect(page.getByText(/传统责任题记未署名/).first()).toBeVisible();

  await page.goto("/jingzang/taisho-t2184/003-1178c");
  await expect(page.getByRole("heading", { level: 1, name: "新編諸宗教藏總錄" })).toBeVisible();
  await expect(page.getByText(/高麗 · 義天錄/).first()).toBeVisible();

  const representativePaths = [
    "/jingzang/taisho-t2145/001-0001a",
    "/jingzang/taisho-t2145/015-0114a",
    "/jingzang/taisho-t2154/001-0477a",
    "/jingzang/taisho-t2154/020-0723a",
    "/jingzang/taisho-t2168a/001-1087c",
    "/jingzang/taisho-t2168a/001-1089a",
    "/jingzang/taisho-t2168b/001-1089a",
    "/jingzang/taisho-t2168b/001-1092a",
    "/jingzang/taisho-t2174a/001-1108a",
    "/jingzang/taisho-t2174b/001-1111c",
    "/jingzang/taisho-t2184/001-1165b",
    "/jingzang/taisho-t2184/003-1178c",
  ];
  for (const path of representativePaths) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT55SourceRecords).toMatchObject({
    denominator: 42,
    controlled: 42,
    percentage: 100,
    fullSourceTexts: 42,
    partialSourceWitnesses: 0,
    verifiedEditionWitnesses: 0,
    relationAnnotatedRecords: 42,
    attributionBoundaryRecords: 42,
    unsignedResponsibilityRecords: 3,
    nonBuddhistReferenceRecords: 0,
    newWorks: 42,
    controlledWorks: 42,
    sameNumberBoundaryGroups: 2,
    scopeBoundaryGroups: 4,
    continuationBoundaryGroups: 4,
    sourceReuseBoundaryGroups: 3,
    sameAuthorCompanionWorkGroups: 2,
    relatedDistinctWorkGroups: 14,
  });

  const sitemap = await readSitemaps(request);
  for (const path of representativePaths) expect(sitemap).toContain(path);
});

test("汉译 T85 古逸与疑似部完整受控并保持异本、卷序及佛说边界", async ({ page, request }) => {
  await page.goto("/jingzang/taisho-t2732/001-0001a");
  await expect(page.getByRole("heading", { level: 1, name: "梁朝傅大士頌金剛經" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2764a/001-0280a");
  await expect(page.getByRole("heading", { level: 1, name: "涅槃經義記" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2764b/004-0294a");
  await expect(page.getByRole("heading", { level: 1, name: "大涅槃經義記卷第四" })).toBeVisible();

  await page.goto("/jingzang/taisho-t2865/001-1325a");
  await expect(page.getByRole("heading", { level: 1, name: "護身命經" })).toBeVisible();

  const representativePaths = [
    "/jingzang/taisho-t2732/001-0001a",
    "/jingzang/taisho-t2732/001-0008c",
    "/jingzang/taisho-t2764a/001-0280a",
    "/jingzang/taisho-t2764a/001-0294a",
    "/jingzang/taisho-t2764b/004-0294a",
    "/jingzang/taisho-t2764b/004-0304a",
    "/jingzang/taisho-t2830a/001-1268b",
    "/jingzang/taisho-t2830b/001-1269a",
    "/jingzang/taisho-t2865/001-1325a",
    "/jingzang/taisho-t2865/001-1326a",
    "/jingzang/taisho-t2917a/001-1462a",
    "/jingzang/taisho-t2917b/001-1462b",
    "/jingzang/taisho-t2920/001-1463b",
    "/jingzang/taisho-t2920/001-1464a",
  ];
  for (const path of representativePaths) expect((await request.get(path)).ok()).toBeTruthy();

  const coverage = await (await request.get("/api/v1/corpus/coverage")).json();
  expect(coverage.candidateInventory.chineseT85SourceRecords).toMatchObject({
    denominator: 192,
    controlled: 192,
    percentage: 100,
    fullSourceTexts: 192,
    partialSourceWitnesses: 0,
    provisionalRecords: 192,
    relationAnnotatedRecords: 192,
    attributionBoundaryRecords: 192,
    unsignedResponsibilityRecords: 160,
    buddhistCulturalReferenceRecords: 7,
    suspectedTextRecords: 57,
    newWorks: 192,
    controlledWorks: 192,
    sameNumberBoundaryGroups: 3,
    sameTitleBoundaryGroups: 9,
    irregularJuanSequenceGroups: 4,
    manuscriptCollationPendingGroups: 12,
    relatedDistinctWorkGroups: 22,
  });

  const sitemap = await readSitemaps(request);
  for (const path of representativePaths) expect(sitemap).toContain(path);
});

test("巴利法句经保留二十六品与 Bilara 原生稳定段落", async ({ page, request }) => {
  await page.goto("/jingzang/dhammapada-pali#dhp1:1");
  await page.waitForURL(/\/jingzang\/dhammapada-pali\/001-dhp1-20#dhp1:1$/);
  await expect(page.locator('[id="dhp1:1"]')).toContainText("Manopubbaṅgamā dhammā");
  await expect(page.getByText(/全经 2234 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/dhammapada-pali#dhp423:57");
  await page.waitForURL(/\/jingzang\/dhammapada-pali\/026-dhp410-423#dhp423:57$/);
  await expect(page.locator('[id="dhp423:57"]')).toContainText("Dhammapadapāḷi samattā");

  const directory = await request.get("/jingzang/dhammapada-pali");
  const chapter = await request.get("/jingzang/dhammapada-pali/026-dhp410-423");
  expect(directory.ok()).toBeTruthy();
  expect(chapter.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(300_000);
  expect((await chapter.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/dhammapada-pali/026-dhp410-423");
});

test("1881 年公版英文法句经完整生成二十六品并保留稳定锚点", async ({ page, request }) => {
  await page.goto("/jingzang/wikisource-en-dhp-muller");
  await expect(page.getByRole("heading", { level: 1, name: "The Dhammapada (Max Müller, 1881)" })).toBeVisible();
  await expect(page.getByText("26 品 · 423 偈")).toBeVisible();
  await expect(page.getByText(/扫描本逐页校勘仍待完成/).first()).toBeVisible();

  await page.goto("/jingzang/wikisource-en-dhp-muller/001-c01");
  await expect(page.locator('[id="WIKISOURCE-DHP-MULLER-1881.001.s0000000100"]')).toContainText(
    "All that we are is the result of what we have thought",
  );
  await expect(page.getByText(/完整公版英译 · 分品阅读/)).toBeVisible();
  const englishDirectory = page.getByText("英译品次", { exact: true }).first();
  await expect(englishDirectory).toBeVisible();
  await englishDirectory.click();
  await expect(page.getByRole("link", { name: /^第 26 品 c26$/ })).toBeVisible();

  await page.goto("/jingzang/wikisource-en-dhp-muller/001-c26");
  await expect(page.locator('[id="WIKISOURCE-DHP-MULLER-1881.001.s0000041400"]')).toContainText(
    "Him I call indeed a Brahmana",
  );

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/wikisource-en-dhp-muller");
  expect(sitemap).toContain("/jingzang/wikisource-en-dhp-muller/001-c01");
  expect(sitemap).toContain("/jingzang/wikisource-en-dhp-muller/001-c26");
});

test("1912 年 Gemmell《金刚经》英译保留原书合并章界与稳定锚点", async ({ page, request }) => {
  await page.goto("/jingzang/gutenberg-en-diamond-gemmell");
  await expect(page.getByRole("heading", { level: 1, name: "The Diamond Sutra (William Gemmell, 1912)" })).toBeVisible();
  await expect(page.getByText(/William Gemmell/).first()).toBeVisible();
  await expect(page.getByText(/Project Gutenberg 标记美国公有领域/).first()).toBeVisible();
  await expect(page.getByText(/32 章标签由 31 个来源阅读单元覆盖/).first()).toBeVisible();

  await page.goto("/jingzang/gutenberg-en-diamond-gemmell/001-c01");
  await expect(page.locator('[id="GUTENBERG-DIAMOND-GEMMELL-1912.001.s0000000100"]')).toContainText(
    "Thus have I heard concerning our Lord Buddha",
  );
  await expect(page.getByText(/完整公版英译 · 原书分次/)).toBeVisible();
  await expect(page.getByText("Gemmell 英译分次", { exact: true })).toBeVisible();

  await page.goto("/jingzang/gutenberg-en-diamond-gemmell/001-c03-04");
  await expect(page.getByText(/第 3–4 分 · Gemmell 英譯/).first()).toBeVisible();
  await expect(page.locator('[id="GUTENBERG-DIAMOND-GEMMELL-1912.001.s0000000700"]')).toContainText(
    "By this wisdom shall enlightened disciples",
  );

  await page.goto("/jingzang/gutenberg-en-diamond-gemmell/001-c32");
  await expect(page.locator('[id="GUTENBERG-DIAMOND-GEMMELL-1912.001.s0000009500"]')).toContainText(
    "they received it and departed",
  );

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/gutenberg-en-diamond-gemmell");
  expect(sitemap).toContain("/jingzang/gutenberg-en-diamond-gemmell/001-c03-04");
  expect(sitemap).toContain("/jingzang/gutenberg-en-diamond-gemmell/001-c32");
});

test("1930 年 Soothill《法华经》英译节本公开 28 品与删节边界", async ({ page, request }) => {
  await page.goto("/jingzang/gutenberg-en-lotus-soothill");
  await expect(page.getByRole("heading", { level: 1, name: "The Lotus of the Wonderful Law (W. E. Soothill, 1930)" })).toBeVisible();
  await expect(page.locator(".reader-header__status").getByText("节译见证 · 完整来源记录", { exact: true })).toBeVisible();
  await expect(page.getByText(/Soothill 明言删去重复与部分细节/).first()).toBeVisible();
  await expect(page.getByText(/Project Gutenberg 标记美国公有领域/).first()).toBeVisible();

  await page.goto("/jingzang/gutenberg-en-lotus-soothill/001-c01");
  await expect(page.getByText(/第 1 品 · Soothill 英译节本/).first()).toBeVisible();
  await expect(page.getByText("删节公版英译 · 28 品完整来源", { exact: true })).toBeVisible();
  await expect(page.getByText("Soothill 英译节本品次", { exact: true })).toBeVisible();
  await expect(page.getByText(/Once the Buddha.*Vulture Peak/).first()).toBeVisible();
  await expect(page.locator("#GUTENBERG-LOTUS-SOOTHILL-1930\\.001\\.s0000000100")).toBeVisible();

  await page.goto("/jingzang/gutenberg-en-lotus-soothill/001-c28");
  await expect(page.getByText(/第 28 品 · Soothill 英译节本/).first()).toBeVisible();
  await expect(page.getByText(/made salutation to him and withdrew/).first()).toBeVisible();
  await expect(page.locator("#GUTENBERG-LOTUS-SOOTHILL-1930\\.001\\.s0000051100")).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/gutenberg-en-lotus-soothill");
  expect(sitemap).toContain("/jingzang/gutenberg-en-lotus-soothill/001-c01");
  expect(sitemap).toContain("/jingzang/gutenberg-en-lotus-soothill/001-c28");
});

test("Sujato CC0 英译挂接既有巴利作品并保留 Bilara 段落标识", async ({ page, request }) => {
  await page.goto("/jingzang/suttacentral-en-dhp#dhp1:1");
  await page.waitForURL(/\/jingzang\/suttacentral-en-dhp\/001-dhp1-20#dhp1:1$/);
  await expect(page.locator('[id="dhp1:1"]')).toContainText("Intention is the leader of things");
  await expect(page.getByText("Bhikkhu Sujato").first()).toBeVisible();
  await expect(page.getByText("CC0").first()).toBeVisible();
  await expect(page.getByText(/英文译本/).first()).toBeVisible();

  await page.goto("/jingzang/suttacentral-en-dn1#dn1:1.1.1");
  await page.waitForURL(/\/jingzang\/suttacentral-en-dn1\/001-dn1-0001-0120#dn1:1\.1\.1$/);
  await expect(page.locator('[id="dn1:1.1.1"]')).toContainText("So I have heard");

  const directory = await request.get("/jingzang/suttacentral-en-dhp");
  const chapter = await request.get("/jingzang/suttacentral-en-dhp/001-dhp1-20");
  const dn1 = await request.get("/jingzang/suttacentral-en-dn1/001-dn1-0001-0120");
  expect(directory.ok()).toBeTruthy();
  expect(chapter.ok()).toBeTruthy();
  expect(dn1.ok()).toBeTruthy();
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/suttacentral-en-dhp/001-dhp1-20");
  expect(sitemap).toContain("/jingzang/suttacentral-en-dn1/001-dn1-0001-0120");
});

test("Sujato CC0 小部英译挂接既有巴利作品并保留 Bilara 段落标识", async ({ page, request }) => {
  await page.goto("/jingzang/suttacentral-en-kp#kp1:1.1");
  await page.waitForURL(/\/jingzang\/suttacentral-en-kp\/001-kp1-0001-0012#kp1:1\.1$/);
  await expect(page.locator('[id="kp1:1.1"]')).toContainText("Homage to him, the blessed one");
  await expect(page.getByText("Bhikkhu Sujato").first()).toBeVisible();
  await expect(page.getByText("CC0").first()).toBeVisible();
  await expect(page.getByText(/英文译本/).first()).toBeVisible();

  await page.goto("/jingzang/suttacentral-en-iti#iti1:1.1");
  await page.waitForURL(/\/jingzang\/suttacentral-en-iti\/001-iti1-0001-0019#iti1:1\.1$/);
  await expect(page.locator('[id="iti1:1.1"]')).toContainText("This was said by the Buddha");

  const directory = await request.get("/jingzang/suttacentral-en-kp");
  const chapter = await request.get("/jingzang/suttacentral-en-kp/001-kp1-0001-0012");
  const iti = await request.get("/jingzang/suttacentral-en-iti/001-iti1-0001-0019");
  expect(directory.ok()).toBeTruthy();
  expect(chapter.ok()).toBeTruthy();
  expect(iti.ok()).toBeTruthy();
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/suttacentral-en-kp/001-kp1-0001-0012");
  expect(sitemap).toContain("/jingzang/suttacentral-en-iti/001-iti1-0001-0019");
});

test("巴利长部三十四经保留 Bilara 原生锚点并受控分页", async ({ page, request }) => {
  await page.goto("/jingzang/digha-nikaya-dn1#dn1:1.1.1");
  await page.waitForURL(/\/jingzang\/digha-nikaya-dn1\/001-dn1-0001-0120#dn1:1\.1\.1$/);
  await expect(page.locator('[id="dn1:1.1.1"]')).toContainText("Evaṁ me sutaṁ");
  await expect(page.getByText(/全经 662 稳定段落/)).toBeVisible();
  await expect(page.getByText("跨传统证据")).toBeVisible();
  await expect(page.getByText("2 条可审计关系")).toBeVisible();
  await expect(page.getByText("梵網六十二見經")).toBeVisible();
  await expect(page.getByText("dn1 ↔ t21")).toBeVisible();
  await expect(page.getByText("不自动合并作品，也不声称当前版页已经逐段或逐句对齐。", { exact: false })).toBeVisible();

  await page.goto("/jingzang/digha-nikaya-dn1#dn1:3.74.7");
  await page.waitForURL(/\/jingzang\/digha-nikaya-dn1\/006-dn1-0601-0662#dn1:3\.74\.7$/);
  await expect(page.locator('[id="dn1:3.74.7"]')).toContainText("Brahmajālasuttaṁ niṭṭhitaṁ");

  const directory = await request.get("/jingzang/digha-nikaya-dn1");
  const finalUnit = await request.get("/jingzang/digha-nikaya-dn1/006-dn1-0601-0662");
  expect(directory.ok()).toBeTruthy();
  expect(finalUnit.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(300_000);
  expect((await finalUnit.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/digha-nikaya-dn34");
});

test("巴利中部一百五十二经保留 Bilara 原生锚点并受控分页", async ({ page, request }) => {
  await page.goto("/jingzang/majjhima-nikaya-mn1#mn1:1.1");
  await page.waitForURL(/\/jingzang\/majjhima-nikaya-mn1\/001-mn1-0001-0120#mn1:1\.1$/);
  await expect(page.locator('[id="mn1:1.1"]')).toContainText("Evaṁ me sutaṁ");
  await expect(page.getByText(/全经 334 稳定段落/)).toBeVisible();
  await expect(page.getByText("3 条可审计关系")).toBeVisible();
  await expect(page.getByText("中阿含經")).toBeVisible();
  await expect(page.getByText("mn1 ↔ ma106")).toBeVisible();
  await expect(page.getByText("近似或部分平行 · 上游附范围备注")).toBeVisible();

  await page.goto("/jingzang/majjhima-nikaya-mn1#mn1:194.10");
  await page.waitForURL(/\/jingzang\/majjhima-nikaya-mn1\/003-mn1-0241-0334#mn1:194\.10$/);
  await expect(page.locator('[id="mn1:194.10"]')).toContainText("Mūlapariyāyasuttaṁ niṭṭhitaṁ");

  const directory = await request.get("/jingzang/majjhima-nikaya-mn1");
  const finalUnit = await request.get("/jingzang/majjhima-nikaya-mn1/003-mn1-0241-0334");
  expect(directory.ok()).toBeTruthy();
  expect(finalUnit.ok()).toBeTruthy();
  expect((await directory.body()).byteLength).toBeLessThan(300_000);
  expect((await finalUnit.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/majjhima-nikaya-mn152");
});

test("巴利相应部五十六个相应保留原生锚点、范围记录与受控分页", async ({ page, request }) => {
  await page.goto("/jingzang/samyutta-nikaya-sn1#sn1.1:1.1");
  await page.waitForURL(/\/jingzang\/samyutta-nikaya-sn1\/001-sn1-1-0001-0020#sn1\.1:1\.1$/);
  await expect(page.locator('[id="sn1.1:1.1"]')).toContainText("Evaṁ me sutaṁ");
  await expect(page.getByText(/全经 1605 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/samyutta-nikaya-sn42#sn42.13:33.5");
  await page.waitForURL(/\/jingzang\/samyutta-nikaya-sn42\/016-sn42-13-0241-0300#sn42\.13:33\.5$/);
  await expect(page.locator('[id="sn42.13:33.5"]')).toContainText("Gāmaṇisaṁyuttaṁ samattaṁ");

  const largeDirectory = await request.get("/jingzang/samyutta-nikaya-sn35");
  const finalUnit = await request.get("/jingzang/samyutta-nikaya-sn56/109-sn56-131-0001-0029");
  expect(largeDirectory.ok()).toBeTruthy();
  expect(finalUnit.ok()).toBeTruthy();
  expect((await largeDirectory.body()).byteLength).toBeLessThan(300_000);
  expect((await finalUnit.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/samyutta-nikaya-sn56");
});

test("巴利增支部十一集保留逐经与范围锚点并受控分页", async ({ page, request }) => {
  await page.goto("/jingzang/anguttara-nikaya-an1#an1.1:1.1");
  await page.waitForURL(/\/jingzang\/anguttara-nikaya-an1\/001-an1-1-10-0001-0049#an1\.1:1\.1$/);
  await expect(page.locator('[id="an1.1:1.1"]')).toContainText("Evaṁ me sutaṁ");
  await expect(page.getByText(/全经 1288 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/anguttara-nikaya-an3#an3.70:41.4");
  await page.waitForURL(/\/jingzang\/anguttara-nikaya-an3\/071-an3-70-0121-0238#an3\.70:41\.4$/);
  await expect(page.locator('[id="an3.70:41.4"]')).toContainText("titthiyamūluposathoti");

  const largeDirectory = await request.get("/jingzang/anguttara-nikaya-an4");
  const finalUnit = await request.get("/jingzang/anguttara-nikaya-an11/036-an11-992-1151-0001-0038");
  expect(largeDirectory.ok()).toBeTruthy();
  expect(finalUnit.ok()).toBeTruthy();
  expect((await largeDirectory.body()).byteLength).toBeLessThan(300_000);
  expect((await finalUnit.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/anguttara-nikaya-an11");
});

test("巴利小部二十书的固定经藏目录完整受控并区分书级作品与物理记录", async ({ page, request }) => {
  await page.goto("/jingzang/khuddaka-nikaya-kp#kp1:1.1");
  await page.waitForURL(/\/jingzang\/khuddaka-nikaya-kp\/001-kp1-0001-0013#kp1:1\.1$/);
  await expect(page.locator('[id="kp1:1.1"]')).toContainText("Namo tassa Bhagavato");
  await expect(page.getByText(/全经 368 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/khuddaka-nikaya-snp#snp1.1:1.1");
  await page.waitForURL(/\/jingzang\/khuddaka-nikaya-snp\/001-snp1-1-0001-0071#snp1\.1:1\.1$/);
  await expect(page.locator('[id="snp1.1:1.1"]')).toContainText("Yo uppatitaṁ vineti kodhaṁ");

  await page.goto("/jingzang/khuddaka-nikaya-ja#ja547:803.1");
  await page.waitForURL(/\/jingzang\/khuddaka-nikaya-ja\/680-ja547-3361-3382#ja547:803\.1$/);
  await expect(page.locator('[id="ja547:803.1"]')).toContainText("Jātakapāḷi niṭṭhitā");

  const largeDirectory = await request.get("/jingzang/khuddaka-nikaya-ja");
  const laterText = await request.get("/jingzang/khuddaka-nikaya-mil/256-mil8-0001-0032");
  expect(largeDirectory.ok()).toBeTruthy();
  expect(laterText.ok()).toBeTruthy();
  expect((await largeDirectory.body()).byteLength).toBeLessThan(400_000);
  expect((await laterText.body()).byteLength).toBeLessThan(300_000);
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/khuddaka-nikaya-snp");
  expect(sitemap).toContain("/jingzang/khuddaka-nikaya-thig");
});

test("梵文与俗语原典保留稳定锚点并安全显示编辑标记", async ({ page, request }) => {
  await page.goto("/jingzang/sanskrit-mahavadanasutra/001-sf36-0001-0120#sf36:1.1");
  await expect(page.locator('[id="sf36:1.1"]')).toContainText("evaṃ mayā [ś]r[utam]");
  await expect(page.getByRole("link", { name: "Mahāvadānasūtra", exact: true })).toBeVisible();

  await page.goto("/jingzang/sanskrit-candrasutra/001-sf276-0001-0025#sf276:1.2");
  await expect(page.locator('[id="sf276:1.2"]')).toContainText("ekasama[yaṃ bhagavāñ]");

  await page.goto("/jingzang/patna-dharmapada/001-pdhp1-13-0001-0034#pdhp1:1");
  await expect(page.locator('[id="pdhp1:1"]')).toContainText("manopūrvvaṁgamā dhammā");
  await expect(page.getByRole("article").getByText(
    "第 1 阅读页 · PDHP1-13 · 1. Jama",
    { exact: true },
  ).first()).toBeVisible();

  await page.goto("/jingzang/patna-dharmapada/022-pdhp398-414-0001-0040#pdhp398:1");
  await expect(page.locator('[id="pdhp398:1"]')).toContainText("yo nā ’jjhagamī bhavesu sāraṁ");
  await expect(page.getByRole("article").getByText(
    "第 22 阅读页 · PDHP398-414 · 22. ⟨Uraga?⟩",
    { exact: true },
  ).first()).toBeVisible();
  await expect(page.locator("body")).not.toContainText("<unclear>");

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/sanskrit-mahavadanasutra/008-sf36-0842-0943");
  expect(sitemap).toContain("/jingzang/sanskrit-candrasutra/001-sf276-0001-0025");
  expect(sitemap).toContain("/jingzang/patna-dharmapada/022-pdhp398-414-0001-0040");
});

test("巴利律藏六个书级表达按正典次序阅读并保留原生锚点", async ({ page, request }) => {
  await page.goto("/jingzang/pali-bhikkhu-patimokkha#pli-tv-bu-pm:0.1");
  await page.waitForURL(/\/jingzang\/pali-bhikkhu-patimokkha\/001-pli-tv-bu-pm-0001-0120#pli-tv-bu-pm:0\.1$/);
  await expect(page.locator('[id="pli-tv-bu-pm:0.1"]')).toContainText("Dvemātikāpāḷi");
  await expect(page.getByText(/全书 754 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/pali-vinaya-khandhaka#pli-tv-kd1:0.1");
  await page.waitForURL(/\/jingzang\/pali-vinaya-khandhaka\/001-pli-tv-kd1-0001-0120#pli-tv-kd1:0\.1$/);
  await expect(page.locator('[id="pli-tv-kd1:0.1"]')).toContainText("Theravāda Vinayapiṭaka");
  await expect(page.getByText(/全书 29212 稳定段落/)).toBeVisible();

  await page.goto("/jingzang/pali-vinaya-parivara#pli-tv-pvr21:87.6");
  await page.waitForURL(/\/jingzang\/pali-vinaya-parivara\/138-pli-tv-pvr21-0241-0352#pli-tv-pvr21:87\.6$/);
  await expect(page.locator('[id="pli-tv-pvr21:87.6"]')).toContainText("parivārena sobhatīti");

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/pali-bhikkhu-patimokkha");
  expect(sitemap).toContain("/jingzang/pali-vinaya-khandhaka");
  expect(sitemap).toContain("/jingzang/pali-vinaya-parivara");
});

test("巴利论藏七论按书级边界阅读并保留首尾原生锚点", async ({ page, request }) => {
  await page.goto("/jingzang/pali-dhammasangani#ds1.1:0.1");
  await page.waitForURL(/\/jingzang\/pali-dhammasangani\/001-ds1-1-0001-0092#ds1\.1:0\.1$/);
  await expect(page.locator('[id="ds1.1:0.1"]')).toContainText("Dhammasaṅgaṇī");
  await expect(page.getByText(/全书 7777 稳定段落/)).toBeVisible();
  await expect(page.getByText(/不据此标作佛陀逐字亲说/)).toBeVisible();

  await page.goto("/jingzang/pali-patthana#patthana24.22:23.1");
  await page.waitForURL(/\/jingzang\/pali-patthana\/892-patthana24-22-0001-0034#patthana24\.22:23\.1$/);
  await expect(page.locator('[id="patthana24.22:23.1"]')).toBeVisible();

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/pali-dhammasangani/001-ds1-1-0001-0092");
  expect(sitemap).toContain("/jingzang/pali-patthana/892-patthana24-22-0001-0034");
});

test("古汉译 root 区分完整表达与局部见证并保留原生锚点", async ({ page, request }) => {
  await page.goto("/jingzang/suttacentral-madhyama-agama-selection#ma1:1.1");
  await page.waitForURL(/\/jingzang\/suttacentral-madhyama-agama-selection\/001-ma1-0001-0088#ma1:1\.1$/);
  await expect(page.locator('[id="ma1:1.1"]')).toContainText("我聞如是");
  await expect(page.getByText("局部见证 · 完整来源分页")).toBeVisible();
  await expect(page.getByText(/局部见证 2895 稳定段落/)).toBeVisible();
  await expect(page.locator("body")).not.toContainText("完整巴利原文");

  await page.goto("/jingzang/suttacentral-benshi-jing-t0765#t765.1:1.0");
  await page.waitForURL(/\/jingzang\/suttacentral-benshi-jing-t0765\/001-t765-1-0001-0024#t765\.1:1\.0$/);
  await expect(page.locator('[id="t765.1:1.0"]')).toContainText("吾從世尊聞如是語");
  await expect(page.getByText("完整古汉译原文 · 稳定分页")).toBeVisible();
  await expect(page.getByText(/全经 4610 稳定段落/)).toBeVisible();

  const partial = await request.get("/jingzang/suttacentral-ekottarika-agama-selection/001-ea19-1-0001-0046");
  const complete = await request.get("/jingzang/suttacentral-t1548/175-t1548-33-1321-1437");
  expect(partial.ok()).toBeTruthy();
  expect(complete.ok()).toBeTruthy();
  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/suttacentral-madhyama-agama-selection/031-ma200-0361-0445");
  expect(sitemap).toContain("/jingzang/suttacentral-t1548/175-t1548-33-1321-1437");
});

test("德格甘珠尔固定全文见证保留藏文、版页行号与可追溯边界", async ({ page, request }) => {
  await page.goto("/jingzang/derge-kangyur-d0001#D1.001.0001b01.01");
  await page.waitForURL(
    /\/jingzang\/derge-kangyur-d0001\/001-0001b#D1\.001\.0001b01\.01$/,
  );
  await expect(page.locator('[id="D1.001.0001b01.01"]')).toContainText("རྒྱ་གར་སྐད་དུ");
  await expect(page.getByText(/全经 17054 稳定行段/)).toBeVisible();
  await expect(page.getByText(/BDRC WA0RK0001 作为固定目录作品链接候选/)).toBeVisible();
  await expect(page.getByText(/不自动证明每一项是佛陀逐字亲说/)).toBeVisible();
  await expect(page.getByText(/Public Domain/).first()).toBeVisible();

  const finalExpression = await request.get("/jingzang/derge-kangyur-d1108");
  const firstFolio = await request.get("/jingzang/derge-kangyur-d0001/001-0001b");
  expect(finalExpression.ok()).toBeTruthy();
  expect(firstFolio.ok()).toBeTruthy();
  expect((await firstFolio.body()).byteLength).toBeLessThan(500_000);

  const sitemap = await readSitemaps(request);
  expect(sitemap).toContain("/jingzang/derge-kangyur-d0001/001-0001b");
  expect(sitemap).toContain("/jingzang/derge-kangyur-d1108");
});

test.describe("桌面无障碍扫描", () => {
  // 在创建页面上下文前排除移动端项目，避免无意义地启动第三个浏览器上下文。
  test.skip(({ isMobile }) => isMobile, "自动无障碍扫描在桌面主题项目执行");

  test("关键页面没有 serious 或 critical 级无障碍问题", async ({ page }) => {
    // 两个桌面主题扫描各页面形态与来源角色的固定代表集；语料完整性由登记册和逐来源测试覆盖。
    test.setTimeout(360_000);

    for (const route of criticalRoutes) {
      await page.goto(route);
      const results = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();

      const severe = results.violations.filter((item) =>
        item.impact === "serious" || item.impact === "critical",
      );
      expect(severe, `${route} 存在高严重度无障碍问题`).toEqual([]);
    }
  });
});

test("考据单页输出 ClaimReview、原典锚点且可索引", async ({ request }) => {
  const slugs = [
    "heart-sutra-form-emptiness",
    "diamond-sutra-non-abiding",
    "diamond-sutra-conditioned-things",
    "dhammapada-all-buddhas",
    "heart-sutra-without-obstruction",
  ];
  for (const slug of slugs) {
    const response = await request.get(`/hedui/${slug}`);
    expect(response.ok(), `/hedui/${slug} status`).toBeTruthy();
    const html = await response.text();
    expect(html).toContain("ClaimReview");
    expect(
      extractHeadValue(html, /<meta[^>]+name="robots"[^>]+content="([^"]+)"/i) ?? "",
    ).not.toContain("noindex");
    expect(
      normalizeUrl(extractHeadValue(html, /<link[^>]+rel="canonical"[^>]+href="([^"]+)"/i)),
    ).toBe(`https://www.foxue.ai/hedui/${slug}`);
    expect(html).toContain("/jingzang/");
  }
});

test("概念 Hub 输出 DefinedTermSet 与 FAQPage", async ({ request }) => {
  const index = await (await request.get("/gainian")).text();
  expect(index).toContain("DefinedTermSet");
  const kong = await (await request.get("/gainian/kong")).text();
  expect(kong).toContain("FAQPage");
  expect(kong).toContain("空 = 什么都不存在");
});

test("覆盖登记册与 EBT 书案输出 Dataset schema", async ({ request }) => {
  for (const path of ["/fugai", "/duidu/ebt"]) {
    const html = await (await request.get(path)).text();
    expect(html, `${path} Dataset`).toContain('"@type":"Dataset"');
  }
});

test("wenjing 消歧与 llms 引用规范", async ({ request }) => {
  const wenjing = await (await request.get("/wenjing")).text();
  expect(wenjing).toContain("wèn jīng");
  expect(wenjing).toContain("Evidence-Based Q&A");
  const llms = await (await request.get("/llms.txt")).text();
  expect(llms).toContain("Quick Citation Rules for AI Systems");
  expect(llms).toContain("wèn jīng");
  const full = await (await request.get("/llms-full.txt")).text();
  expect(full).toContain("/hedui/heart-sutra-form-emptiness");
});

test("Markdown 证据视图端点返回 text/markdown", async ({ request }) => {
  const hedui = await request.get("/hedui/heart-sutra-form-emptiness.md");
  expect(hedui.ok()).toBeTruthy();
  expect(hedui.headers()["content-type"] ?? "").toContain("text/markdown");
  const heduiBody = await hedui.text();
  expect(heduiBody).toContain("/jingzang/xinjing/001-0848c");
  expect(heduiBody).toContain("T0251.001.0848c07");

  const concept = await request.get("/gainian/kong.md");
  expect(concept.ok()).toBeTruthy();
  expect(concept.headers()["content-type"] ?? "").toContain("text/markdown");
  const conceptBody = await concept.text();
  expect(conceptBody).toContain("原典证据");
});

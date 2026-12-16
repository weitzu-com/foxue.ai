import type { MetadataRoute } from "next";
import { siteOrigin } from "@/lib/site-metadata";

// Paths that must never be crawled or indexed (mirrors the noindex contracts).
const disallow = ["/api/", "/corpus-runtime/", "/jingzang/sousuo"];

// Tier 1: AI Answer Engines (ChatGPT, Perplexity, Claude, Gemini)
const aiAnswerEngines = [
  "OAI-SearchBot",
  "ChatGPT-User",
  "GPTBot",
  "PerplexityBot",
  "Perplexity-User",
  "ClaudeBot",
  "Claude-SearchBot",
  "Claude-User",
  "Google-Extended",
];

// Tier 2: Major Platform AI Crawlers
const platformAiCrawlers = [
  "Bytespider",
  "Amazonbot",
  "Applebot",
  "CCBot",
  "Meta-ExternalAgent",
];

// Tier 3: Country-Specific AI Crawlers
const countryAiCrawlers = [
  "DeepSeekBot",
  "Baiduspider",
  "KimiBot",
  "MoonshotBot",
  "QwenBot",
  "YuanbaoBot",
  "Sogou web spider",
];

// Tier 4: Traditional Search (powers AI RAG pipelines)
const searchCrawlers = ["Googlebot", "Bingbot"];

export default async function robots(): Promise<MetadataRoute.Robots> {
  const allowedAgents = [
    ...aiAnswerEngines,
    ...platformAiCrawlers,
    ...countryAiCrawlers,
    ...searchCrawlers,
  ];

  return {
    rules: [
      ...allowedAgents.map((userAgent) => ({
        userAgent,
        allow: "/",
        disallow,
      })),
      // General: allow everything except the private / non-canonical surfaces
      { userAgent: "*", allow: "/", disallow },
    ],
    sitemap: `${siteOrigin}/sitemap-index.xml`,
    host: siteOrigin,
  };
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowRight, BookOpenCheck } from "lucide-react";
import { getHeduiClaim, heduiClaims, heduiVerdictRatings } from "@/lib/hedui-claims";
import {
  absoluteUrl,
  buildBreadcrumbJsonLd,
  buildPageMetadata,
  serializeJsonLd,
} from "@/lib/site-metadata";
import styles from "./page.module.css";

export const dynamic = "force-static";
export const revalidate = 2592000;

export function generateStaticParams() {
  return heduiClaims.map((claim) => ({ slug: claim.slug }));
}

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const entry = getHeduiClaim(slug);
  if (!entry) return { title: "核对条目未找到" };
  return buildPageMetadata({
    title: `${entry.claim} · 出处考据`,
    description: `核对“${entry.claim}”：${entry.verdict}，出处 ${entry.evidence.title}（${entry.evidence.locator}）。`,
    path: `/hedui/${entry.slug}`,
  });
}

export default async function HeduiClaimPage({ params }: PageProps) {
  const { slug } = await params;
  const entry = getHeduiClaim(slug);
  if (!entry) notFound();

  const path = `/hedui/${entry.slug}`;
  const url = absoluteUrl(path);
  const evidence = entry.evidence;
  const workPath = `/${evidence.href.split("/").slice(1, 3).join("/")}`;

  const claimReview = {
    "@type": "ClaimReview",
    "@id": `${url}#claim-review`,
    url,
    claimReviewed: entry.claim,
    itemReviewed: {
      "@type": "Book",
      name: evidence.title,
      author: { "@type": "Person", name: evidence.attribution },
      url: absoluteUrl(evidence.href),
    },
    reviewRating: {
      "@type": "Rating",
      ratingValue: heduiVerdictRatings[entry.verdict],
      bestRating: 5,
      worstRating: 1,
      alternateName: entry.verdict,
    },
    author: { "@id": `${absoluteUrl("/")}#organization` },
    publisher: { "@id": `${absoluteUrl("/")}#organization` },
    citation: {
      "@type": "CreativeWork",
      name: evidence.title,
      url: absoluteUrl(evidence.href),
      identifier: evidence.locator,
    },
  };
  const pageJsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      claimReview,
      buildBreadcrumbJsonLd(path, [
        { name: "首页", path: "/" },
        { name: "核对说法", path: "/hedui" },
        { name: evidence.quote.slice(0, 24), path },
      ]),
    ],
  };

  return (
    <div className={styles.page}>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: serializeJsonLd(pageJsonLd) }}
      />
      <div className="page-shell">
        <nav className={styles.breadcrumb} aria-label="面包屑">
          <Link href="/"><ArrowLeft aria-hidden="true" size={15} /> 首页</Link>
          <span aria-hidden="true">/</span>
          <Link href="/hedui">核对说法</Link>
          <span aria-hidden="true">/</span>
          <span>{evidence.title}</span>
        </nav>

        <header className={styles.hero}>
          <p className={styles.eyebrow}>名句考据 · CLAIM REVIEW</p>
          <h1>{entry.claim}</h1>
          <p className={styles.verdictRow}>
            <span className={styles.verdict}>{entry.verdict}</span>
            <span className={styles.locator}>{evidence.locator}</span>
          </p>
          <p className={styles.summary}>{entry.summary}</p>
        </header>

        <section className={styles.section} aria-labelledby="evidence-title">
          <h2 id="evidence-title">原典证据对照</h2>
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <tbody>
                <tr>
                  <th scope="row">被核对的文字</th>
                  <td>{entry.claim}</td>
                </tr>
                <tr>
                  <th scope="row">底本原句</th>
                  <td>{evidence.quote}</td>
                </tr>
                <tr>
                  <th scope="row">上下文</th>
                  <td>{evidence.context}</td>
                </tr>
                <tr>
                  <th scope="row">版本与译者</th>
                  <td>{evidence.title}（{evidence.attribution}）</td>
                </tr>
                <tr>
                  <th scope="row">稳定坐标</th>
                  <td>
                    <a href={evidence.href}>{evidence.locator}</a>
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        {evidence.nearAliases && evidence.nearAliases.length > 0 ? (
          <section className={styles.section} aria-labelledby="near-title">
            <h2 id="near-title">常见近似说法</h2>
            <ul className={styles.nearList}>
              {evidence.nearAliases.map((alias) => (
                <li key={alias.text}>
                  <strong>{alias.text}</strong>
                  <span>{alias.note}</span>
                </li>
              ))}
            </ul>
          </section>
        ) : null}

        <section className={styles.section} aria-labelledby="boundary-title">
          <h2 id="boundary-title">证据边界</h2>
          <p className={styles.boundary}>{entry.boundary}</p>
        </section>

        <nav className={styles.related} aria-label="延伸阅读">
          <Link href="/hedui"><ArrowLeft aria-hidden="true" size={15} /> 全部考据条目</Link>
          <Link href={workPath}><BookOpenCheck aria-hidden="true" size={15} /> 打开经目</Link>
          <Link href={evidence.href}>在原典阅读器中打开 <ArrowRight aria-hidden="true" size={15} /></Link>
        </nav>
      </div>
    </div>
  );
}

import { verifiedQuoteEvidence, type QuoteEvidence } from "@/lib/quote-verification";

export type HeduiVerdict = "逐字出处" | "近似转述" | "尚无原典实证";

export type HeduiClaim = {
  slug: string;
  verdict: HeduiVerdict;
  /** 被核对的说法（用于页面标题与 ClaimReview.claimReviewed） */
  claim: string;
  summary: string;
  boundary: string;
  evidence: QuoteEvidence;
};

const defaultBoundary =
  "不能仅凭一句话断定所有译本措辞相同，也不能脱离前后文推导唯一解释。";

/**
 * 考据单页数据：直接由已核验的选句台账派生，不新增未经核验的条目。
 * 新增条目必须先进入 verifiedQuoteEvidence（并带站内稳定锚点 href/locator）。
 */
export const heduiClaims: HeduiClaim[] = verifiedQuoteEvidence.map((evidence) => ({
  slug: evidence.id,
  verdict: "逐字出处",
  claim: evidence.quote,
  summary: `经核对，此句见于${evidence.title}（${evidence.attribution}），稳定坐标 ${evidence.locator}。`,
  boundary: defaultBoundary,
  evidence,
}));

export function getHeduiClaim(slug: string): HeduiClaim | undefined {
  return heduiClaims.find((claim) => claim.slug === slug);
}

export const heduiVerdictRatings: Record<HeduiVerdict, number> = {
  逐字出处: 5,
  近似转述: 3,
  尚无原典实证: 1,
};

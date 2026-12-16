import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import corpusFolioExistence from "@/data/corpus-folio-existence.generated.json";
import corpusRuntimeRouting from "@/data/corpus-runtime-routing.generated.json";
import { rewriteCatalogFolioPath } from "@/lib/corpus-folio-proxy.mjs";

// /gainian/<slug>.md and /hedui/<slug>.md → clean Markdown evidence views.
const evidenceMarkdownPattern = /^\/(gainian|hedui)\/([a-z0-9][a-z0-9-]{0,95})\.md$/;

export function proxy(request: NextRequest) {
  const markdownMatch = request.nextUrl.pathname.match(evidenceMarkdownPattern);
  if (markdownMatch) {
    const destination = request.nextUrl.clone();
    destination.pathname = `/api/evidence-md/${markdownMatch[1]}/${markdownMatch[2]}`;
    return NextResponse.rewrite(destination);
  }

  const destinationPath = rewriteCatalogFolioPath(
    request.nextUrl.pathname,
    corpusRuntimeRouting,
    corpusFolioExistence,
  );
  if (!destinationPath) return NextResponse.next();

  const destination = request.nextUrl.clone();
  destination.pathname = destinationPath;
  return NextResponse.rewrite(destination);
}

export const config = {
  matcher: [
    "/jingzang/:slug/:folio",
    "/jingzang/:slug/:folio/",
    "/jingzang/:slug/:folio.rsc",
    "/gainian/:slug.md",
    "/hedui/:slug.md",
  ],
};

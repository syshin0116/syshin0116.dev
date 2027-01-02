import { NextRequest, NextResponse } from "next/server"

async function markdownForAgents(request: NextRequest) {
  const accept = request.headers.get("accept") || "";
  if (
    accept.includes("text/markdown") &&
    !accept.includes("text/html")
  ) {
    const llmsUrl = new URL("/llms.txt", request.url);
    return NextResponse.rewrite(llmsUrl, {
      headers: { "Content-Type": "text/markdown" },
    });
  }
  return null;
}

export async function proxy(request: NextRequest) {
  // Check Markdown for Agents content negotiation first
  const mdResponse = await markdownForAgents(request);
  if (mdResponse) return mdResponse;

  return NextResponse.next();
}

// Every matched request runs a function, so match only the page this negotiates for.
export const config = { matcher: "/" }

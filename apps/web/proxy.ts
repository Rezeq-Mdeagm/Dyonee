import { NextResponse, type NextRequest } from "next/server";
import { isLocale, matchLocale } from "@dyonee/core";

/** Send visitors without a language in the URL to their browser's language. */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const first = pathname.split("/")[1] ?? "";
  if (isLocale(first)) return;
  const accept = request.headers.get("accept-language") ?? "";
  const preferred = accept.split(",").map((part) => part.split(";")[0]?.trim() ?? "");
  const url = request.nextUrl.clone();
  url.pathname = `/${matchLocale(preferred)}${pathname === "/" ? "" : pathname}`;
  return NextResponse.redirect(url);
}

export const config = {
  matcher: ["/((?!_next|api|favicon.ico|.*\\..*).*)"],
};

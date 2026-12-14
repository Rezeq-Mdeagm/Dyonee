import { NextResponse, type NextRequest } from "next/server";
import { isLocale, matchLocale } from "@dyonee/core";

const SITE_HOST = "dyonee.vercel.app";

/**
 * Send visitors without a language in the URL to their browser's language.
 * Also keep everyone on one address: the live site's other Vercel names (like dyonee-<owner>.vercel.app)
 * are sent to dyonee.vercel.app, because a sign-in saved on one address is not seen on another.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const host = request.headers.get("host") ?? "";
  if (process.env.VERCEL_ENV === "production" && host.endsWith(".vercel.app") && host !== SITE_HOST) {
    const url = request.nextUrl.clone();
    url.host = SITE_HOST; url.protocol = "https:"; url.port = "";
    return NextResponse.redirect(url, 308);
  }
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

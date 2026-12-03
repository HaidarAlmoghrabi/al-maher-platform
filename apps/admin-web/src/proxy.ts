import { NextResponse, type NextRequest } from "next/server";

const publicRoutes = new Set(["/", "/download"]);

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/calendar" || pathname === "/roznama") {
    return NextResponse.redirect(new URL("/", request.url), 308);
  }
  if (publicRoutes.has(pathname) || pathname.startsWith("/api/") || pathname.startsWith("/audio/")) {
    return NextResponse.next();
  }
  const destination = request.nextUrl.clone();
  destination.pathname = "/";
  destination.search = "";
  return NextResponse.rewrite(destination);
}

export const config = {
  matcher: ["/((?!_next/|favicon.ico|sw.js|manifest.json|logo.png|downloads/).*)"],
};

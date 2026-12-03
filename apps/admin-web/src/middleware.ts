import { NextResponse, type NextRequest } from "next/server";

const publicRoutes = new Set(["/", "/download"]);

export function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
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

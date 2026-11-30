import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  const isAdminPath = pathname.startsWith("/admin");
  const isArtistPath = pathname.startsWith("/artist");

  if (!isAdminPath && !isArtistPath) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  const user = await verifySessionToken(token);
  if (!user) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  if (isAdminPath && user.role !== "super_admin" && user.role !== "admin") {
    return NextResponse.redirect(new URL("/artist", req.url));
  }

  if (isArtistPath && user.role !== "artist") {
    return NextResponse.redirect(new URL("/admin", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/admin/:path*", "/artist/:path*"],
};

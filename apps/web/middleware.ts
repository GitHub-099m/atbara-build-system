import { NextResponse, type NextRequest } from "next/server";

/**
 * Authentication is verified by each protected server page and server action.
 * Avoid a second Supabase network request in middleware on every navigation.
 * This middleware intentionally does not authorize requests.
 */
export function middleware(_request: NextRequest) {
  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};

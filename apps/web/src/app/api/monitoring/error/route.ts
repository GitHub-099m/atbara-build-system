import { NextResponse } from "next/server";
import { capturePostHogException } from "@/lib/monitoring/posthog";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    const body = await request.json() as {
      name?: unknown;
      message?: unknown;
      stack?: unknown;
      source?: unknown;
      pathname?: unknown;
    };

    if (typeof body.message !== "string" || !body.message.trim()) {
      return NextResponse.json({ error: "Invalid error payload" }, { status: 400 });
    }

    const error = new Error(body.message.slice(0, 1200));
    error.name = typeof body.name === "string" ? body.name.slice(0, 120) : "BrowserError";
    if (typeof body.stack === "string") error.stack = body.stack.slice(0, 10000);

    const pathname = typeof body.pathname === "string" && body.pathname.startsWith("/")
      ? body.pathname.slice(0, 300).split("?")[0]
      : "/";

    await capturePostHogException(error, {
      $exception_source: typeof body.source === "string" ? body.source.slice(0, 80) : "browser",
      $current_url: pathname,
    });

    return new Response(null, { status: 204 });
  } catch {
    return NextResponse.json({ error: "Unable to process error event" }, { status: 400 });
  }
}

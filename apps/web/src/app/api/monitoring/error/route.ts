import { NextResponse } from "next/server";
import { capturePostHogException } from "@/lib/monitoring/posthog";

export const runtime = "nodejs";

const MAX_BODY_BYTES = 16_000;

export async function POST(request: Request) {
  try {
    // Accept reports only from this site's own browser origin.
    const origin = request.headers.get("origin");
    if (!origin || new URL(origin).origin !== new URL(request.url).origin) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const declaredLength = Number(request.headers.get("content-length") || 0);
    if (declaredLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    const raw = await request.text();
    if (new TextEncoder().encode(raw).byteLength > MAX_BODY_BYTES) {
      return NextResponse.json({ error: "Payload too large" }, { status: 413 });
    }

    const body = JSON.parse(raw) as {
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

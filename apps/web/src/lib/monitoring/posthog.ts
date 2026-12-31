type ExceptionLike = {
  name?: string;
  message?: string;
  stack?: string;
  digest?: string;
};

function exceptionFrames(stack?: string) {
  if (!stack) return [];
  return stack.split("\n").slice(1, 31).map((line) => ({
    filename: line.trim(),
    function: "unknown",
    lineno: 0,
    colno: 0,
  }));
}

/**
 * Sends a minimal exception event directly to PostHog.
 * Both settings are optional so monitoring can never prevent the app from booting.
 */
export async function capturePostHogException(
  thrown: unknown,
  extra: Record<string, unknown> = {},
) {
  const apiKey = process.env.NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN;
  const host = process.env.NEXT_PUBLIC_POSTHOG_HOST || "https://us.i.posthog.com";
  if (!apiKey) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("NEXT_PUBLIC_POSTHOG_PROJECT_TOKEN is not configured; exception events will not be sent.");
    }
    return;
  }

  const error = (thrown && typeof thrown === "object" ? thrown : {}) as ExceptionLike;
  const message = typeof thrown === "string"
    ? thrown
    : error.message || "Unknown application exception";
  const stack = error.stack || "";
  const eventId = globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`;

  const payload = {
    api_key: apiKey,
    event: "$exception",
    distinct_id: `atbara-anonymous-${eventId}`,
    properties: {
      $exception_message: message,
      $exception_type: error.name || "Error",
      $exception_list: [{
        type: error.name || "Error",
        value: message,
        mechanism: { type: "generic", handled: false },
        stacktrace: { type: "raw", frames: exceptionFrames(stack) },
      }],
      $exception_fingerprint: error.digest || undefined,
      $lib: "atbara-posthog-error-capture",
      $process_person_profile: false,
      ...extra,
    },
  };

  try {
    await fetch(`${host.replace(/\/$/, "")}/capture/`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(1500),
    });
  } catch (captureError) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("PostHog exception capture failed.", captureError);
    }
  }
}

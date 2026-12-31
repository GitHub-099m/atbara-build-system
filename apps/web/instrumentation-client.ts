// Report uncaught browser errors to a same-origin server endpoint.
// The PostHog project token stays on the server and is never exposed to visitors.
function reportBrowserException(error: unknown, source: string) {
  if (typeof window === "undefined") return;
  const value = error instanceof Error
    ? { name: error.name, message: error.message, stack: error.stack }
    : { name: "Error", message: String(error) };

  void fetch("/api/monitoring/error", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      ...value,
      source,
      pathname: window.location.pathname,
    }),
    keepalive: true,
  }).catch(() => {
    // Monitoring must never interfere with the application.
  });
}

if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    reportBrowserException(event.error || event.message, "browser");
  });

  window.addEventListener("unhandledrejection", (event) => {
    reportBrowserException(event.reason, "browser-unhandled-rejection");
  });
}

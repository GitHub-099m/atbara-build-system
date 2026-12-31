import { capturePostHogException } from "./lib/monitoring/posthog";

// Capture uncaught browser errors without collecting page content or user data.
if (typeof window !== "undefined") {
  window.addEventListener("error", (event) => {
    void capturePostHogException(event.error || event.message, {
      $exception_source: "browser",
      $current_url: window.location.pathname,
    });
  });

  window.addEventListener("unhandledrejection", (event) => {
    void capturePostHogException(event.reason, {
      $exception_source: "browser-unhandled-rejection",
      $current_url: window.location.pathname,
    });
  });
}

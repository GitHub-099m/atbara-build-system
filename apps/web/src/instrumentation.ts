import { capturePostHogException } from "./lib/monitoring/posthog";

/**
 * Next.js invokes this for errors thrown while rendering Server Components,
 * Route Handlers and Server Actions. Do not include cookies or request headers.
 */
export async function onRequestError(
  error: unknown,
  request: { url: string; method: string },
  context: Record<string, unknown>,
) {
  let pathname = "/";
  try {
    pathname = new URL(request.url).pathname;
  } catch {
    // Keep the pathname fallback; never let monitoring affect request handling.
  }

  await capturePostHogException(error, {
    $exception_source: "nextjs-server",
    $current_url: pathname,
    $http_method: request.method,
    $router_kind: context.routerKind,
    $route_path: context.routePath,
    $route_type: context.routeType,
    $render_source: context.renderSource,
  });
}

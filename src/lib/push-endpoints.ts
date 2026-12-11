/**
 * Push services the browsers actually use. The server POSTs to whatever
 * endpoint a client registers, so anything else is refused.
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet, Brave
  "android.googleapis.com",
  ".push.apple.com", // Safari and iOS Home Screen apps
  "updates.push.services.mozilla.com", // Firefox
  ".notify.windows.com", // Edge on Windows
];

function matchesHost(hostname: string, pattern: string): boolean {
  return pattern.startsWith(".")
    ? hostname.endsWith(pattern)
    : hostname === pattern;
}

/**
 * `extraHosts` is a comma-separated list (from PUSH_EXTRA_ALLOWED_HOSTS) for
 * local testing against a stand-in push service.
 */
export function isAllowedPushEndpoint(endpoint: string, extraHosts = ""): boolean {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const extras = extraHosts
    .split(",")
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);
  return [...PUSH_SERVICE_HOSTS, ...extras].some((p) =>
    matchesHost(url.hostname.toLowerCase(), p),
  );
}

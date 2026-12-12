import { isIP } from "node:net";

/** HTTPS hosts the image backfill may fetch. Exact host only, no subdomains. */
export const IMAGE_FETCH_HOSTS = ["pbs.twimg.com", "video.twimg.com", "ton.twimg.com"] as const;

/** HTTPS hosts the media proxy may stream. Exact host only, no subdomains. */
export const MEDIA_PROXY_HOSTS = ["video.twimg.com", "pbs.twimg.com"] as const;

const IMAGE_FETCH_HOST_SET = new Set<string>(IMAGE_FETCH_HOSTS);
const MEDIA_PROXY_HOST_SET = new Set<string>(MEDIA_PROXY_HOSTS);

/** Redirect hops followed after the first response. Each hop is allowlisted before it is fetched. */
export const IMAGE_FETCH_MAX_REDIRECTS = 3;

const REDIRECT_STATUSES = new Set([301, 302, 303, 307, 308]);

export type AllowlistedFetchResult =
  | { ok: true; response: Response; finalUrl: string }
  | { ok: false; reason: "disallowed_url" | "invalid_redirect" | "too_many_redirects" };

/**
 * True for https URLs on `allowedHosts` with no userinfo, no non-default port,
 * and no IP literal. Hostnames are not resolved: a name that is not on the list is refused.
 */
export function isAllowlistedHttpsUrl(
  raw: string,
  allowedHosts: ReadonlySet<string>
): boolean {
  if (raw.length > 2048) return false;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port !== "") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "").replace(/^\[|\]$/g, "");
  if (isIP(host) !== 0) return false;
  return allowedHosts.has(host);
}

export function isAllowlistedImageUrl(raw: string): boolean {
  return isAllowlistedHttpsUrl(raw, IMAGE_FETCH_HOST_SET);
}

export function isAllowlistedMediaProxyUrl(raw: string): boolean {
  return isAllowlistedHttpsUrl(raw, MEDIA_PROXY_HOST_SET);
}

function resolveRedirectTarget(current: string, location: string | null): string | null {
  if (!location) return null;
  try {
    return new URL(location, current).toString();
  } catch {
    return null;
  }
}

/**
 * Fetch an allowlisted HTTPS URL with `redirect: "manual"`, validating the
 * initial URL and every redirect hop against `allowedHosts` before sending a request.
 */
export async function fetchAllowlistedUrl(
  url: string,
  options: {
    allowedHosts: ReadonlySet<string>;
    init?: Omit<RequestInit, "redirect">;
    maxRedirects?: number;
  }
): Promise<AllowlistedFetchResult> {
  const maxRedirects = options.maxRedirects ?? IMAGE_FETCH_MAX_REDIRECTS;
  let current = url;

  for (let redirectsFollowed = 0; ; ) {
    if (!isAllowlistedHttpsUrl(current, options.allowedHosts)) {
      return { ok: false, reason: "disallowed_url" };
    }

    const response = await fetch(current, {
      ...options.init,
      redirect: "manual",
    });

    if (REDIRECT_STATUSES.has(response.status)) {
      const next = resolveRedirectTarget(current, response.headers.get("location"));
      await response.body?.cancel().catch(() => undefined);
      if (!next) {
        return { ok: false, reason: "invalid_redirect" };
      }
      if (redirectsFollowed >= maxRedirects) {
        return { ok: false, reason: "too_many_redirects" };
      }
      current = next;
      redirectsFollowed += 1;
      continue;
    }

    return { ok: true, response, finalUrl: current };
  }
}

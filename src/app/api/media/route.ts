import { NextRequest, NextResponse } from "next/server";
import { getDbUser } from "@/lib/auth";
import {
  fetchAllowlistedUrl,
  isAllowlistedMediaProxyUrl,
  MEDIA_PROXY_HOSTS,
} from "@/lib/image-fetch-allowlist";
import { checkRateLimit, createRateLimitResponse } from "@/lib/rate-limit";
import {
  createBoundedMediaStream,
  getDeclaredMediaSize,
  isValidMediaRange,
} from "@/lib/media-proxy";

// Twitter's media CDN (video.twimg.com) applies Referer-based hotlink
// protection: a cross-origin <video src> load sends the app origin as the
// Referer and the CDN responds 403. We can't set referrerPolicy on <video>
// (the HTML attribute is only valid on img/iframe/script/etc.), so instead we
// proxy the bytes through this same-origin route. A server-side fetch sends no
// browser Referer, so the CDN serves the media, and the browser request stays
// same-origin (satisfying `media-src 'self'` in the CSP).
//
// Abuse is constrained by (1) requiring an authenticated session and (2) a
// strict host allowlist validated on the initial URL and every redirect hop.

export const runtime = "nodejs";

const ALLOWED_HOSTS = new Set<string>(MEDIA_PROXY_HOSTS);

const MAX_MEDIA_PROXY_SIZE_BYTES = 150 * 1024 * 1024; // 150 MB — enough for long videos, bounded
const MEDIA_PROXY_TIMEOUT_MS = 15_000;

const ALLOWED_CONTENT_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/ogg",
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "image/gif",
  "application/octet-stream",
]);
/** Headers worth forwarding from the upstream response to the client. */
const PASSTHROUGH_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "last-modified",
  "etag",
] as const;

export async function GET(req: NextRequest) {
  const user = await getDbUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const target = req.nextUrl.searchParams.get("url");
  if (!target) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  if (!isAllowlistedMediaProxyUrl(target)) {
    return NextResponse.json({ error: "URL not allowed" }, { status: 400 });
  }

  const rateLimitResult = await checkRateLimit("media", user.id);
  if (!rateLimitResult.success) {
    return createRateLimitResponse(rateLimitResult);
  }

  // Forward the Range header so the browser can seek and so Safari (which
  // requires byte-range support to play <video>) works.
  const forwardHeaders: HeadersInit = {};
  const range = req.headers.get("range");
  if (range) {
    if (!isValidMediaRange(range)) {
      return NextResponse.json({ error: "Invalid range" }, { status: 416 });
    }
    forwardHeaders["range"] = range;
  }

  let upstream: Response;
  try {
    const result = await fetchAllowlistedUrl(target, {
      allowedHosts: ALLOWED_HOSTS,
      init: {
        headers: forwardHeaders,
        // Server-side fetch deliberately sends no Referer (avoids the CDN's
        // hotlink 403). Do not add one.
        cache: "no-store",
        signal: AbortSignal.timeout(MEDIA_PROXY_TIMEOUT_MS),
      },
    });
    if (!result.ok) {
      return NextResponse.json(
        {
          error:
            result.reason === "too_many_redirects"
              ? "Too many redirects"
              : "URL not allowed",
        },
        { status: 502 }
      );
    }
    upstream = result.response;
  } catch (error) {
    // Node.js fetch aborts throw AbortError; some runtimes use TimeoutError.
    const isTimeout =
      error instanceof DOMException &&
      (error.name === "TimeoutError" || error.name === "AbortError");
    if (isTimeout) {
      return NextResponse.json({ error: "Upstream timeout" }, { status: 504 });
    }
    return NextResponse.json({ error: "Upstream fetch failed" }, { status: 502 });
  }

  if (!upstream.ok && upstream.status !== 206) {
    await upstream.body?.cancel().catch(() => undefined);
    return NextResponse.json(
      { error: "Upstream error" },
      { status: upstream.status === 404 ? 404 : 502 }
    );
  }

  const upstreamContentType = upstream.headers.get("content-type");
  if (upstreamContentType) {
    const baseType = upstreamContentType.split(";")[0].trim().toLowerCase();
    if (!ALLOWED_CONTENT_TYPES.has(baseType)) {
      await upstream.body?.cancel().catch(() => undefined);
      return NextResponse.json(
        { error: "Unsupported media type" },
        { status: 502 }
      );
    }
  }

  const declaredSize = getDeclaredMediaSize(upstream.headers);
  if (declaredSize !== null && declaredSize > MAX_MEDIA_PROXY_SIZE_BYTES) {
    await upstream.body?.cancel().catch(() => undefined);
    return NextResponse.json(
      { error: "Media too large" },
      { status: 413 }
    );
  }

  const headers = new Headers();
  for (const name of PASSTHROUGH_RESPONSE_HEADERS) {
    const value = upstream.headers.get(name);
    if (value) headers.set(name, value);
  }
  if (!headers.has("accept-ranges")) headers.set("accept-ranges", "bytes");
  // Media bytes are immutable once published; allow private caching.
  headers.set("cache-control", "private, max-age=86400");

  const responseBody = upstream.body
    ? createBoundedMediaStream(upstream.body, MAX_MEDIA_PROXY_SIZE_BYTES)
    : null;

  return new NextResponse(responseBody, {
    status: upstream.status,
    headers,
  });
}

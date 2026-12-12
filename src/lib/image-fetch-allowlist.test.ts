import { afterEach, describe, expect, it, vi } from "vitest";

import {
  fetchAllowlistedUrl,
  IMAGE_FETCH_HOSTS,
  isAllowlistedHttpsUrl,
  isAllowlistedImageUrl,
  isAllowlistedMediaProxyUrl,
  MEDIA_PROXY_HOSTS,
} from "@/lib/image-fetch-allowlist";

describe("image-fetch-allowlist", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("validates exact HTTPS hosts without userinfo, ports, or IP literals", () => {
    const hosts = new Set<string>(MEDIA_PROXY_HOSTS);
    expect(isAllowlistedHttpsUrl("https://video.twimg.com/clip.mp4", hosts)).toBe(true);
    expect(isAllowlistedHttpsUrl("https://PBS.TWIMG.COM./photo.jpg", hosts)).toBe(true);
    expect(isAllowlistedMediaProxyUrl("https://ton.twimg.com/card.jpg")).toBe(false);
    expect(isAllowlistedImageUrl("https://ton.twimg.com/card.jpg")).toBe(true);

    for (const bad of [
      "http://video.twimg.com/clip.mp4",
      "https://sub.video.twimg.com/clip.mp4",
      "https://video.twimg.com:8443/clip.mp4",
      "https://user:pass@video.twimg.com/clip.mp4",
      "https://127.0.0.1/clip.mp4",
      "https://[::1]/clip.mp4",
      `https://video.twimg.com/${"a".repeat(2050)}`,
    ]) {
      expect(isAllowlistedHttpsUrl(bad, hosts)).toBe(false);
    }
  });

  it("refuses disallowed redirect hops before fetching them", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(
      new Response(null, {
        status: 302,
        headers: { location: "http://169.254.169.254/latest/meta-data" },
      })
    );
    vi.stubGlobal("fetch", fetchMock);

    const result = await fetchAllowlistedUrl("https://pbs.twimg.com/start.jpg", {
      allowedHosts: new Set<string>(IMAGE_FETCH_HOSTS),
    });

    expect(result).toEqual({ ok: false, reason: "disallowed_url" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://pbs.twimg.com/start.jpg",
      expect.objectContaining({ redirect: "manual" })
    );
  });

  it("follows allowlisted relative redirects and enforces maxRedirects", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        new Response(null, {
          status: 301,
          headers: { location: "/media/next.jpg" },
        })
      )
      .mockResolvedValueOnce(new Response("ok", { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    const ok = await fetchAllowlistedUrl("https://pbs.twimg.com/media/first.jpg", {
      allowedHosts: new Set<string>(IMAGE_FETCH_HOSTS),
      maxRedirects: 2,
    });

    expect(ok.ok).toBe(true);
    if (ok.ok) {
      expect(ok.finalUrl).toBe("https://pbs.twimg.com/media/next.jpg");
    }
    expect(fetchMock).toHaveBeenCalledTimes(2);

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      new Response(null, {
        status: 302,
        headers: { location: "https://pbs.twimg.com/media/loop.jpg" },
      })
    );

    const capped = await fetchAllowlistedUrl("https://pbs.twimg.com/media/loop.jpg", {
      allowedHosts: new Set<string>(IMAGE_FETCH_HOSTS),
      maxRedirects: 1,
    });
    expect(capped).toEqual({ ok: false, reason: "too_many_redirects" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});

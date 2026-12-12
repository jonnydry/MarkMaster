import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  getDbUser: vi.fn(async () => ({ id: "user-1" })),
}));

function mockUpstreamResponse(
  body: BodyInit | null,
  init: ResponseInit,
  url = "https://video.twimg.com/video.mp4"
): Response {
  const response = new Response(body, init);
  Object.defineProperty(response, "url", {
    value: url,
    configurable: true,
  });
  return response;
}

describe("/api/media", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    vi.stubGlobal("fetch", vi.fn());

    const { getDbUser } = await import("@/lib/auth");
    vi.mocked(getDbUser).mockResolvedValue({ id: "user-1" });
  });

  it("returns 401 when not authenticated", async () => {
    const { getDbUser } = await import("@/lib/auth");
    vi.mocked(getDbUser).mockResolvedValueOnce(null);

    const { GET } = await import("./route");
    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(401);
  });

  it("returns 400 for a missing url", async () => {
    const { GET } = await import("./route");
    const response = await GET(new NextRequest("http://localhost/api/media"));

    expect(response.status).toBe(400);
    const payload = await response.json();
    expect(payload.error).toBe("Missing url parameter");
  });

  it("returns 400 for a disallowed host, non-default port, or userinfo", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);

    for (const candidate of [
      "https://example.com/video.mp4",
      "https://video.twimg.com:8443/video.mp4",
      "https://user:pass@video.twimg.com/video.mp4",
      "http://video.twimg.com/video.mp4",
    ]) {
      const response = await GET(
        new NextRequest(
          `http://localhost/api/media?url=${encodeURIComponent(candidate)}`
        )
      );

      expect(response.status).toBe(400);
      const payload = await response.json();
      expect(payload.error).toBe("URL not allowed");
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("proxies allowed media with redirect: manual and forwards relevant headers", async () => {
    const { GET } = await import("./route");
    const body = new ReadableStream({
      start(controller) {
        controller.enqueue(new Uint8Array([1, 2, 3]));
        controller.close();
      },
    });
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      mockUpstreamResponse(body, {
        status: 200,
        headers: {
          "content-type": "video/mp4",
          "content-length": "3",
          etag: '"abc"',
        },
      })
    );

    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledWith(
      "https://video.twimg.com/video.mp4",
      expect.objectContaining({ redirect: "manual" })
    );
    expect(response.headers.get("content-type")).toBe("video/mp4");
    expect(response.headers.get("content-length")).toBe("3");
    expect(response.headers.get("etag")).toBe('"abc"');
    expect(response.headers.get("accept-ranges")).toBe("bytes");
    expect(response.headers.get("cache-control")).toBe("private, max-age=86400");
  });

  it("returns 413 for oversized content-length", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      mockUpstreamResponse(null, {
        status: 200,
        headers: {
          "content-type": "video/mp4",
          "content-length": String(200 * 1024 * 1024),
        },
      })
    );

    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(413);
    const payload = await response.json();
    expect(payload.error).toBe("Media too large");
  });

  it("returns 502 for unsupported content-type", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      mockUpstreamResponse(null, {
        status: 200,
        headers: {
          "content-type": "text/html",
        },
      })
    );

    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(502);
    const payload = await response.json();
    expect(payload.error).toBe("Unsupported media type");
  });

  it("blocks a redirect to a disallowed host without fetching the target", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockResolvedValue(
      mockUpstreamResponse(null, {
        status: 302,
        headers: { location: "https://evil.com/video.mp4" },
      })
    );

    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(502);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const payload = await response.json();
    expect(payload.error).toBe("URL not allowed");
  });

  it("follows an allowlisted redirect hop and caps redirect loops", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);
    fetchMock
      .mockResolvedValueOnce(
        mockUpstreamResponse(null, {
          status: 302,
          headers: { location: "https://pbs.twimg.com/media/clip.mp4" },
        })
      )
      .mockResolvedValueOnce(
        mockUpstreamResponse(
          new Uint8Array([1, 2, 3]),
          {
            status: 200,
            headers: { "content-type": "video/mp4", "content-length": "3" },
          },
          "https://pbs.twimg.com/media/clip.mp4"
        )
      );

    const ok = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );
    expect(ok.status).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      "https://pbs.twimg.com/media/clip.mp4",
      expect.objectContaining({ redirect: "manual" })
    );

    fetchMock.mockReset();
    fetchMock.mockResolvedValue(
      mockUpstreamResponse(null, {
        status: 302,
        headers: { location: "https://video.twimg.com/loop.mp4" },
      })
    );

    const loop = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/start.mp4"
      )
    );
    expect(loop.status).toBe(502);
    const loopPayload = await loop.json();
    expect(loopPayload.error).toBe("Too many redirects");
  });

  it("returns 502 for an upstream fetch failure", async () => {
    const { GET } = await import("./route");
    const fetchMock = vi.mocked(fetch);
    fetchMock.mockRejectedValue(new Error("network down"));

    const response = await GET(
      new NextRequest(
        "http://localhost/api/media?url=https://video.twimg.com/video.mp4"
      )
    );

    expect(response.status).toBe(502);
    const payload = await response.json();
    expect(payload.error).toBe("Upstream fetch failed");
  });
});

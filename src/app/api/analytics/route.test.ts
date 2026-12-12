import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth", () => ({
  getDbUser: vi.fn(async () => ({ id: "user-1" })),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    $queryRaw: vi.fn(async () => []),
    tag: { findMany: vi.fn(async () => []) },
  },
}));

vi.mock("@/lib/upstash-cache", () => ({
  getUserCachedJson: vi.fn(
    async (
      _userId: string,
      _key: string,
      _ttl: number,
      producer: () => Promise<unknown>,
    ) => ({ value: await producer(), version: 3 }),
  ),
}));

function flattenSqlCall(call: unknown[]): { sql: string; values: unknown[] } {
  const [first, ...rest] = call;
  const strings: string[] = Array.isArray(first) ? first.map(String) : [String(first ?? "")];
  const values: unknown[] = [];

  for (const part of rest) {
    if (part && typeof part === "object" && "strings" in part && "values" in part) {
      const fragment = part as { strings: readonly string[]; values: readonly unknown[] };
      strings.push(...fragment.strings);
      values.push(...fragment.values);
    } else {
      values.push(part);
    }
  }

  return { sql: strings.join(""), values };
}

describe("/api/analytics", () => {
  beforeEach(() => vi.clearAllMocks());

  it("excludes tag-audit and auto-tag events from scan reject counts via the shared policy filter", async () => {
    const { prisma } = await import("@/lib/prisma");
    const { GET } = await import("./route");
    const response = await GET(new NextRequest("http://localhost/api/analytics"));

    expect(response.status).toBe(200);
    const decisionCall = vi
      .mocked(prisma.$queryRaw)
      .mock.calls.map((call) => flattenSqlCall(call))
      .find((entry) => entry.sql.includes('FROM "OrbitDecisionEvent"'));
    expect(decisionCall).toBeDefined();
    expect(decisionCall!.sql).toMatch(/COALESCE\("source", ''\) NOT IN/);
    expect(decisionCall!.values).toEqual(
      expect.arrayContaining(["tag-audit", "auto-tag"])
    );
  });
});

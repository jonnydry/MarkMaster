import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  prisma: {
    bookmark: {
      findMany: vi.fn(),
    },
    orbitDecisionEvent: {
      createMany: vi.fn(),
      findMany: vi.fn(),
    },
  },
}));

vi.mock("./prisma", () => ({ prisma: mocks.prisma }));

import {
  getOrbitLearningHintsForScan,
  recordOrbitDecisionEvents,
} from "./orbit-decision-events";

describe("orbit decision events", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("records bounded review outcome events", async () => {
    mocks.prisma.bookmark.findMany.mockResolvedValue([{ id: "bookmark-1" }]);
    mocks.prisma.orbitDecisionEvent.createMany.mockResolvedValue({ count: 1 });

    await expect(
      recordOrbitDecisionEvents({
        userId: "user-1",
        events: [
          {
            bookmarkId: "bookmark-1",
            action: "edited",
            source: "orbit-review",
            mode: "deep",
            originalSuggestion: {
              bookmarkId: "bookmark-1",
              confidence: "high",
              reasoning: "Original",
              tags: [],
              collection: null,
            },
            reviewedSuggestion: {
              bookmarkId: "bookmark-1",
              confidence: "high",
              reasoning: "Reviewed",
              tags: [
                {
                  name: "AI",
                  color: "#1d9bf0",
                  reason: "Edited",
                  reuseExisting: true,
                },
              ],
              collection: null,
            },
          },
        ],
      })
    ).resolves.toEqual({ count: 1 });

    expect(mocks.prisma.orbitDecisionEvent.createMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: [
          expect.objectContaining({
            userId: "user-1",
            bookmarkId: "bookmark-1",
            action: "edited",
            source: "orbit-review",
            mode: "deep",
          }),
        ],
      })
    );
  });

  it("rejects decision events for bookmarks outside the user scope", async () => {
    mocks.prisma.bookmark.findMany.mockResolvedValue([]);

    await expect(
      recordOrbitDecisionEvents({
        userId: "user-1",
        events: [
          {
            bookmarkId: "bookmark-1",
            action: "kept",
            source: "orbit-review",
            mode: "deep",
            originalSuggestion: null,
            reviewedSuggestion: null,
          },
        ],
      })
    ).rejects.toMatchObject({
      name: "OrbitDecisionEventOwnershipError",
    });

    expect(mocks.prisma.orbitDecisionEvent.createMany).not.toHaveBeenCalled();
  });

  it("leaves auto-tag events out of learning hints without dropping unscored sources", async () => {
    mocks.prisma.orbitDecisionEvent.findMany.mockResolvedValue([]);

    await getOrbitLearningHintsForScan({
      userId: "user-1",
      bookmarks: [
        {
          id: "bookmark-1",
          authorUsername: "researcher",
          urls: [{ expanded_url: "https://arxiv.org/abs/2" }],
        },
      ],
    });

    expect(mocks.prisma.orbitDecisionEvent.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          OR: [{ source: null }, { source: "" }, { source: { notIn: ["auto-tag"] } }],
        }),
      })
    );
  });

  it("derives positive and negative hints from recent matching decisions", async () => {
    mocks.prisma.orbitDecisionEvent.findMany.mockResolvedValue([
      {
        action: "accepted",
        originalSuggestion: null,
        reviewedSuggestion: {
          bookmarkId: "old-1",
          tags: [{ name: "AI" }],
          collection: { name: "AI Papers" },
        },
        bookmark: {
          authorUsername: "researcher",
          urls: [
            {
              expanded_url: "https://arxiv.org/abs/1",
            },
          ],
          collectionItems: [
            {
              collection: { name: "AI Papers" },
            },
          ],
        },
      },
      {
        action: "kept",
        originalSuggestion: {
          bookmarkId: "old-2",
          tags: [{ name: "Article" }],
          collection: null,
        },
        reviewedSuggestion: null,
        bookmark: {
          authorUsername: "researcher",
          urls: [],
          collectionItems: [],
        },
      },
    ]);

    const hints = await getOrbitLearningHintsForScan({
      userId: "user-1",
      bookmarks: [
        {
          id: "bookmark-1",
          authorUsername: "researcher",
          urls: [{ expanded_url: "https://arxiv.org/abs/2" }],
          xFolderHints: [{ name: "AI Papers" }],
        },
      ],
    });

    expect(hints).toEqual([
      {
        bookmarkId: "bookmark-1",
        matchingTags: ["AI"],
        matchingCollections: ["AI Papers"],
        avoidTags: ["Article"],
        avoidCollections: [],
        reasons: expect.arrayContaining([
          "same author",
          "same X folder: AI Papers",
          "same link domain: arxiv.org",
        ]),
      },
    ]);
  });

  it("derives hints from xTopic entities and content type keys", async () => {
    mocks.prisma.orbitDecisionEvent.findMany.mockResolvedValue([
      {
        action: "accepted",
        originalSuggestion: null,
        reviewedSuggestion: {
          bookmarkId: "old-1",
          tags: [{ name: "Paper" }],
          collection: null,
        },
        bookmark: {
          authorUsername: "researcher",
          tweetText: "🧵",
          media: null,
          urls: [{ expanded_url: "https://example.com" }],
          xMetadata: {
            tweet: {
              note_tweet: {
                text: "Thread about benchmark evaluation papers with a link below.",
              },
              context_annotations: [
                {
                  entity: { name: "Artificial Intelligence" },
                },
              ],
            },
          },
          collectionItems: [],
        },
      },
    ]);

    const hints = await getOrbitLearningHintsForScan({
      userId: "user-1",
      bookmarks: [
        {
          id: "bookmark-1",
          authorUsername: "other",
          tweetText: "🧵",
          media: null,
          urls: [{ expanded_url: "https://example.com/docs" }],
          xMetadata: {
            tweet: {
              note_tweet: {
                text: "Thread about benchmark evaluation papers with a link below.",
              },
              context_annotations: [
                {
                  entity: { name: "Artificial Intelligence" },
                },
              ],
            },
          },
        },
      ],
    });

    expect(hints[0]?.matchingTags).toEqual(["Paper"]);
    expect(hints[0]?.reasons).toEqual(
      expect.arrayContaining([
        "same X topic: Artificial Intelligence",
        "same content type: Thread",
        "same content type: Article",
      ])
    );
  });
});

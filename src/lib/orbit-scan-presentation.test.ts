import { describe, expect, it } from "vitest";

import type { OrbitScanFailure } from "@/hooks/use-orbit-scan";
import { getScanFailurePresentation } from "@/lib/orbit-scan-presentation";

describe("getScanFailurePresentation", () => {
  const kinds: OrbitScanFailure["kind"][] = [
    "auth",
    "model",
    "rate-limit",
    "request",
    "provider",
    "unknown",
  ];

  it("uses semantic design tokens rather than hard-coded palette classes for every failure kind", () => {
    for (const kind of kinds) {
      const presentation = getScanFailurePresentation({
        kind,
        title: "Scan failed",
        message: "Something went wrong.",
      });
      const combined = [
        presentation.badgeClassName,
        presentation.panelClassName,
        presentation.iconClassName,
      ].join(" ");

      expect(combined).not.toMatch(/\b(emerald|amber|red|rose)-[0-9]{2,3}\b/);
    }
  });

  it("uses destructive tokens for provider and unknown failures", () => {
    for (const kind of ["provider", "unknown"] as const) {
      const presentation = getScanFailurePresentation({
        kind,
        title: "Provider error",
        message: "Upstream 503",
      });
      expect(presentation.badgeClassName).toContain("text-destructive");
      expect(presentation.iconClassName).toContain("text-destructive");
    }
  });
});

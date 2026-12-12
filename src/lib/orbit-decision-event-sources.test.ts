import { describe, expect, it } from "vitest";

import {
  autoTagCalibrationEventWhere,
  humanCalibrationEventWhere,
  isHumanOrbitDecision,
  learningHintDecisionSourceWhere,
  ORBIT_DECISION_SOURCE_AUTO_TAG,
  ORBIT_DECISION_SOURCE_TAG_AUDIT,
  ORBIT_INTERNAL_DECISION_SOURCE_POLICY,
  ORBIT_INTERNAL_DECISION_SOURCES,
  scanAnalyticsDecisionSourceSql,
  scanAnalyticsExcludedSources,
} from "@/lib/orbit-decision-event-sources";

describe("orbit-decision-event-sources", () => {
  it("classifies every registered internal source across all three consumers", () => {
    for (const source of ORBIT_INTERNAL_DECISION_SOURCES) {
      const policy = ORBIT_INTERNAL_DECISION_SOURCE_POLICY[source];
      expect(typeof policy.countInScanAnalytics).toBe("boolean");
      expect(typeof policy.countInHumanCalibration).toBe("boolean");
      expect(typeof policy.includeInLearningHints).toBe("boolean");
    }
  });

  it("derives scan analytics SQL exclusions from the policy map", () => {
    const excluded = scanAnalyticsExcludedSources();
    expect(excluded).toEqual([
      ORBIT_DECISION_SOURCE_TAG_AUDIT,
      ORBIT_DECISION_SOURCE_AUTO_TAG,
    ]);

    const fragment = scanAnalyticsDecisionSourceSql();
    expect(fragment.strings.join("?")).toContain('COALESCE("source", \'\') NOT IN');
    expect(fragment.values).toEqual(excluded);
  });

  it("derives calibration and learning-hint Prisma filters from the policy map", () => {
    expect(isHumanOrbitDecision({ source: "orbit-review" })).toBe(true);
    expect(isHumanOrbitDecision({ source: null })).toBe(true);
    expect(isHumanOrbitDecision({ source: ORBIT_DECISION_SOURCE_TAG_AUDIT })).toBe(false);
    expect(isHumanOrbitDecision({ source: ORBIT_DECISION_SOURCE_AUTO_TAG })).toBe(false);

    expect(humanCalibrationEventWhere("user-1")).toEqual({
      userId: "user-1",
      OR: [
        { source: null },
        { source: "" },
        {
          source: {
            notIn: [ORBIT_DECISION_SOURCE_TAG_AUDIT, ORBIT_DECISION_SOURCE_AUTO_TAG],
          },
        },
      ],
    });

    expect(autoTagCalibrationEventWhere("user-1")).toEqual({
      userId: "user-1",
      source: ORBIT_DECISION_SOURCE_AUTO_TAG,
    });

    // tag-audit rejections are human-approved so they stay in learning hints;
    // auto-tag is machine-only and stays out.
    expect(learningHintDecisionSourceWhere()).toEqual({
      OR: [
        { source: null },
        { source: "" },
        { source: { notIn: [ORBIT_DECISION_SOURCE_AUTO_TAG] } },
      ],
    });
  });
});

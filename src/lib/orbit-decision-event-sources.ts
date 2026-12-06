import { Prisma } from "@prisma/client";

export const ORBIT_DECISION_SOURCE_TAG_AUDIT = "tag-audit" as const;
export const ORBIT_DECISION_SOURCE_AUTO_TAG = "auto-tag" as const;

export const ORBIT_INTERNAL_DECISION_SOURCES = [
  ORBIT_DECISION_SOURCE_TAG_AUDIT,
  ORBIT_DECISION_SOURCE_AUTO_TAG,
] as const;

export type OrbitInternalDecisionSource =
  (typeof ORBIT_INTERNAL_DECISION_SOURCES)[number];

export type OrbitDecisionSourcePolicy = {
  /** Whether events from this source count toward scan review acceptance/rejection analytics. */
  countInScanAnalytics: boolean;
  /** Whether events from this source count as human review verdicts in Jev threshold calibration. */
  countInHumanCalibration: boolean;
  /** Whether events from this source inform Orbit scan learning hints (e.g. avoid-tags). */
  includeInLearningHints: boolean;
};

/**
 * Single classification registry for every non-review OrbitDecisionEvent source.
 * Adding a new internal source requires declaring how analytics, calibration,
 * and learning hints treat it — all three query builders derive from this map.
 */
export const ORBIT_INTERNAL_DECISION_SOURCE_POLICY: Record<
  OrbitInternalDecisionSource,
  OrbitDecisionSourcePolicy
> = {
  [ORBIT_DECISION_SOURCE_TAG_AUDIT]: {
    countInScanAnalytics: false,
    countInHumanCalibration: false,
    includeInLearningHints: true,
  },
  [ORBIT_DECISION_SOURCE_AUTO_TAG]: {
    countInScanAnalytics: false,
    countInHumanCalibration: false,
    includeInLearningHints: false,
  },
};

function sourcesExcludedFrom(
  flag: keyof OrbitDecisionSourcePolicy
): OrbitInternalDecisionSource[] {
  return ORBIT_INTERNAL_DECISION_SOURCES.filter(
    (source) => !ORBIT_INTERNAL_DECISION_SOURCE_POLICY[source][flag]
  );
}

function excludedSourceWhere(
  excluded: readonly OrbitInternalDecisionSource[]
): Prisma.OrbitDecisionEventWhereInput {
  if (excluded.length === 0) return {};
  return {
    OR: [
      { source: null },
      { source: "" },
      { source: { notIn: [...excluded] } },
    ],
  };
}

const CALIBRATION_EXCLUDED_SOURCES = new Set<string>(
  sourcesExcludedFrom("countInHumanCalibration")
);

export function isHumanOrbitDecision(event: { source?: string | null }) {
  return (
    event.source == null ||
    event.source === "" ||
    !CALIBRATION_EXCLUDED_SOURCES.has(event.source)
  );
}

export function humanCalibrationEventWhere(
  userId?: string
): Prisma.OrbitDecisionEventWhereInput {
  return {
    ...(userId ? { userId } : {}),
    ...excludedSourceWhere(sourcesExcludedFrom("countInHumanCalibration")),
  };
}

export function autoTagCalibrationEventWhere(
  userId?: string
): Prisma.OrbitDecisionEventWhereInput {
  return {
    ...(userId ? { userId } : {}),
    source: ORBIT_DECISION_SOURCE_AUTO_TAG,
  };
}

export function learningHintDecisionSourceWhere(): Prisma.OrbitDecisionEventWhereInput {
  return excludedSourceWhere(sourcesExcludedFrom("includeInLearningHints"));
}

export function scanAnalyticsExcludedSources(): readonly OrbitInternalDecisionSource[] {
  return sourcesExcludedFrom("countInScanAnalytics");
}

export function scanAnalyticsDecisionSourceSql(): Prisma.Sql {
  const excluded = scanAnalyticsExcludedSources();
  if (excluded.length === 0) return Prisma.empty;
  return Prisma.sql`AND COALESCE("source", '') NOT IN (${Prisma.join(excluded)})`;
}

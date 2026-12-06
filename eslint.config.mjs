import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const orbitDecisionSqlGuardRules = [
  {
    selector:
      "TemplateElement[value.raw=/(?:\"source\"|\\bsource\\b)[\\s\\S]{0,20}(?:<>|!=|=|NOT\\s+IN|IN)[\\s\\S]{0,20}'(?:tag-audit|auto-tag)'/]",
    message:
      "Do not hardcode OrbitDecisionEvent source filters in SQL — use scanAnalyticsDecisionSourceSql() from src/lib/orbit-decision-event-sources.ts.",
  },
];

const orbitDecisionDirectQueryGuardRules = [
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.type='MemberExpression'][callee.object.property.name='orbitDecisionEvent'][callee.property.name=/^(findMany|findFirst|findFirstOrThrow|count|groupBy|aggregate)$/]",
    message:
      "Do not query prisma.orbitDecisionEvent directly — use a scoped reader from src/lib/orbit-decision-events.ts so non-review sources (tag-audit, auto-tag) cannot leak or crowd out human rows.",
  },
];

const orbitDecisionSourceLiteralGuardRules = [
  {
    selector:
      "Property[key.name='source'][value.value=/^(tag-audit|auto-tag)$/]",
    message:
      "Do not hardcode internal OrbitDecisionEvent source strings — import ORBIT_DECISION_SOURCE_* from src/lib/orbit-decision-event-sources.ts so every source is registered in ORBIT_INTERNAL_DECISION_SOURCE_POLICY.",
  },
];

const orbitDecisionSourceGuardRules = [
  ...orbitDecisionDirectQueryGuardRules,
  ...orbitDecisionSqlGuardRules,
];

const designSyntaxRules = [
        {
          selector:
            "Literal[value=/rounded-sm border border-hairline-(soft|strong) bg-surface-/]",
          message:
            "Hand-rolled surface recipe — use a surface-* utility (surface-card/veil/solid/inset/inset-strong/overlay) from globals.css.",
        },
        {
          selector:
            "TemplateElement[value.raw=/rounded-sm border border-hairline-(soft|strong) bg-surface-/]",
          message:
            "Hand-rolled surface recipe — use a surface-* utility (surface-card/veil/solid/inset/inset-strong/overlay) from globals.css.",
        },
        {
          selector:
            "Literal[value=/tracking-.0[.](?!08em|14em)[0-9]+em./]",
          message:
            "Off-contract tracking — labels use tracking-[0.08em] (micro), tracking-wider (sections), or tracking-[0.14em] (chrome).",
        },
        {
          selector: "Literal[value=/focus-visible:ring-primary/]",
          message:
            "Off-contract focus ring — use focus-visible:ring-2 focus-visible:ring-ring/45.",
        },
        {
          selector: "Literal[value=/rounded-(xl|2xl|3xl|4xl)(?![-a-z])/]",
          message:
            "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full).",
        },
        {
          selector: "TemplateElement[value.raw=/rounded-(xl|2xl|3xl|4xl)(?![-a-z])/]",
          message:
            "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full).",
        },
        {
          selector: "Literal[value=/\\brounded-(lg|md)\\b/]",
          message:
            "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full).",
        },
        {
          selector: "TemplateElement[value.raw=/\\brounded-(lg|md)\\b/]",
          message:
            "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full).",
        },
        {
          selector:
            "Literal[value=/\\bbg-surface-[^\\s\"']+.*\\bdark:(?:[^\\s\"']*:)*(?:bg-|border-white)/]",
          message:
            "Dark-modified surface hand-roll — rely on surface-* utilities and theme tokens instead of dark:bg-white/... overrides.",
        },
        {
          selector:
            "TemplateElement[value.raw=/\\bbg-surface-[^\\s\"'`]+.*\\bdark:(?:[^\\s\"'`]*:)*(?:bg-|border-white)/]",
          message:
            "Dark-modified surface hand-roll — rely on surface-* utilities and theme tokens instead of dark:bg-white/... overrides.",
        },
        {
          selector: "Literal[value=/hover:bg-accent-soft/]",
          message:
            "Accent hover wash — hovers are neutral: use hover:bg-hover. The accent is reserved for selected state.",
        },
        {
          selector: "TemplateElement[value.raw=/hover:bg-accent-soft/]",
          message:
            "Accent hover wash — hovers are neutral: use hover:bg-hover. The accent is reserved for selected state.",
        },
        {
          selector: "Literal[value=/\\buppercase\\s+tracking-/]",
          message:
            "Uppercase tracked micro-label — labels are sentence case (SANS_LABEL / useTypography()).",
        },
        {
          selector: "TemplateElement[value.raw=/\\buppercase\\s+tracking-/]",
          message:
            "Uppercase tracked micro-label — labels are sentence case (SANS_LABEL / useTypography()).",
        },
        {
          selector: "Literal[value=/(?:^|\\s)shadow-[\\[]/]",
          message:
            "Custom arbitrary shadow — use surface-overlay or a sanctioned surface utility; only surface-overlay's stage shadow is permitted.",
        },
        {
          selector: "TemplateElement[value.raw=/(?:^|\\s)shadow-[\\[]/]",
          message:
            "Custom arbitrary shadow — use surface-overlay or a sanctioned surface utility; only surface-overlay's stage shadow is permitted.",
        },
];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
  {
    // Design language + Orbit decision source guardrails — see AGENTS.md.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designSyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Tests may construct fixture payloads with raw source strings, but still
    // must go through scoped readers rather than unguarded prisma.orbitDecisionEvent queries.
    files: ["src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designSyntaxRules,
        ...orbitDecisionSourceGuardRules,
      ],
    },
  },
  {
    // Auth splash is allowed intentional glow/shadow effects for marketing chrome.
    files: ["src/components/auth/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Central scoped OrbitDecisionEvent readers live here.
    files: ["src/lib/orbit-decision-events.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designSyntaxRules,
        ...orbitDecisionSqlGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
  ]),
]);

export default eslintConfig;

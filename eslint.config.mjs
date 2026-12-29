import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

function classPatternRule(pattern, message) {
  return [
    { selector: `Literal[value=${pattern}]`, message },
    { selector: `TemplateElement[value.raw=${pattern}]`, message },
  ];
}

// #66 — SSRF. Applies to every src TS/TSX file, including tests and every
// override below. A later block must re-spread these or the ban disappears.
const securitySyntaxRules = [
  {
    selector: "Property[key.name='redirect'][value.value='follow']",
    message:
      "Do not use redirect: \"follow\" in fetch — use redirect: \"manual\" and validate every hop (e.g. fetchAllowlistedUrl in src/lib/image-fetch-allowlist.ts or fetchPublic in src/lib/link-preview.ts) so redirects cannot bypass SSRF checks.",
  },
  {
    selector: "Property[key.value='redirect'][value.value='follow']",
    message:
      "Do not use redirect: \"follow\" in fetch — use redirect: \"manual\" and validate every hop (e.g. fetchAllowlistedUrl in src/lib/image-fetch-allowlist.ts or fetchPublic in src/lib/link-preview.ts) so redirects cannot bypass SSRF checks.",
  },
];

// #67 — Orbit decision source policy.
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

// #17 — Hidden kept pages must not subscribe to live Next.js URL hooks.
const keptRouteUseSearchParamsGuardRules = [
  {
    selector:
      "ImportDeclaration[source.value='next/navigation'] > ImportSpecifier[imported.name='useSearchParams']",
    message:
      "Do not import useSearchParams from next/navigation — use useRouteSearchParams(route) from @/hooks/use-route-search-params so hidden kept pages do not re-render on another route's query change.",
  },
];

const keptRouteUsePathnameGuardRules = [
  {
    selector:
      "ImportDeclaration[source.value='next/navigation'] > ImportSpecifier[imported.name='usePathname']",
    message:
      "Do not import usePathname from next/navigation in kept routes or page hooks — use usePageActive() from @/components/page-activity so hidden kept pages do not re-render on unrelated route changes.",
  },
];

// #68 — Design language contract (see AGENTS.md).
const baseDesignSyntaxRules = [
  ...classPatternRule(
    "/rounded-sm border border-hairline-(soft|strong) bg-surface-/",
    "Hand-rolled surface recipe — use a surface-* utility (surface-card/veil/solid/inset/inset-strong/overlay) from globals.css."
  ),
  {
    selector: "Literal[value=/tracking-.0[.](?!08em|14em)[0-9]+em./]",
    message:
      "Off-contract tracking — labels use tracking-[0.08em] (micro), tracking-wider (sections), or tracking-[0.14em] (chrome).",
  },
  ...classPatternRule(
    "/focus(?:-visible)?:ring-primary/",
    "Off-contract focus ring — use focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/45."
  ),
  ...classPatternRule(
    "/\\bring-(?:3|\\[3px\\])(?![-\\w])/",
    "Off-contract focus ring width — use focus-visible:ring-2 focus-visible:ring-ring/45 (never ring-3 or ring-[3px])."
  ),
  ...classPatternRule(
    "/rounded-(xl|2xl|3xl|4xl)(?![-a-z])/",
    "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full)."
  ),
  ...classPatternRule(
    "/\\brounded-(lg|md)\\b/",
    "Off-contract radius — components use rounded-sm (micro-elements rounded-[2px]; circles rounded-full)."
  ),
  ...classPatternRule(
    "/\\bbg-surface-[^\\s\"'`]+.*\\bdark:(?:[^\\s\"'`]*:)*(?:bg-|border-white)/",
    "Dark-modified surface hand-roll — rely on surface-* utilities and theme tokens instead of dark:bg-white/... overrides."
  ),
  ...classPatternRule(
    "/hover:bg-accent-soft/",
    "Accent hover wash — hovers are neutral: use hover:bg-hover. The accent is reserved for selected state."
  ),
  ...classPatternRule(
    "/\\buppercase\\s+tracking-/",
    "Uppercase tracked micro-label — labels are sentence case (SANS_LABEL / useTypography())."
  ),
  ...classPatternRule(
    "/(?:^|\\s)shadow-[\\[]/",
    "Custom arbitrary shadow — use surface-overlay or a sanctioned surface utility; only surface-overlay's stage shadow is permitted."
  ),
  ...classPatternRule(
    "/(?:^|[\\s:])shadow-(?:2xs|xs|sm|md|lg|xl|2xl)(?![-\\w])/",
    "Off-contract shadow — use flat hairline borders, or surface-overlay for the one sanctioned stage shadow (see Elevation in AGENTS.md)."
  ),
  ...classPatternRule(
    "/(?:^|[\\s:])(?:text|bg|border|ring|from|to|via)-(?:emerald|amber|red|rose)-[0-9]{2,3}\\b/",
    "Hard-coded status palette color — use semantic tokens (success, warning, destructive) instead of emerald/amber/red/rose."
  ),
  ...classPatternRule(
    "/dark:text-white\\//",
    "Hard-coded dark:text-white/* override — use semantic text tokens (foreground, muted-foreground)."
  ),
];

const backdropBlurRules = classPatternRule(
  "/(?:^|[\\s:])backdrop-blur(?:-(?:xs|sm|md|lg|xl|2xl|3xl|\\[[^\\]]+\\]))?(?!-none)(?![-\\w])/",
  "Unsanctioned backdrop-blur — blur is restricted to sticky header chrome (src/lib/app-chrome.ts) and modal backdrops (appOverlayBackdropClassName in src/lib/app-layout.ts)."
);

const viewportHeightRules = [
  ...classPatternRule(
    "/(?:^|[\\s:])(?:min-h-screen|max-h-screen|h-screen)(?![-\\w])/",
    "Hand-rolled viewport height — use AppPageShell or tokens from src/lib/app-layout.ts (see Viewport layout contract in AGENTS.md)."
  ),
  ...classPatternRule(
    "/\\b100d?vh\\b/",
    "Hand-rolled viewport height — use AppPageShell or tokens from src/lib/app-layout.ts (see Viewport layout contract in AGENTS.md)."
  ),
];

// Design + backdrop + viewport. Omitted piecemeal by the exemptions below.
const designContractRules = [
  ...baseDesignSyntaxRules,
  ...backdropBlurRules,
  ...viewportHeightRules,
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
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/client-sign-out.ts", "src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "next-auth/react",
              importNames: ["signOut"],
              message:
                "Import signOut from @/lib/client-sign-out so cached Orbit graph ETags are cleared before signing out.",
            },
          ],
        },
      ],
    },
  },
  {
    // Baseline. Flat config replaces no-restricted-syntax wholesale: every
    // later block re-spreads the rules that must still apply to its files.
    // Order: tests, then auth (auth wins on overlap), then exact-file
    // exemptions that do not overlap each other.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Fixture source literals are allowed. Design, viewport, backdrop, the
    // SSRF ban, the direct-query ban, and the SQL filter ban still apply.
    // Kept before the auth block so auth tests do not regain design rules.
    files: ["src/**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
      ],
    },
  },
  {
    // Kept-route pages, shared components, and hooks must read route-scoped
    // query params via useRouteSearchParams(route) instead of live useSearchParams.
    files: [
      "src/app/(main)/**/*.{ts,tsx}",
      "src/components/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
    ],
    ignores: [
      "src/**/*.test.{ts,tsx}",
      "src/components/auth/**",
      "src/hooks/use-route-search-params.tsx",
      "src/hooks/use-orbit-map-url.ts",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
        ...keptRouteUseSearchParamsGuardRules,
      ],
    },
  },
  {
    // Kept routes and their hooks must not subscribe to live usePathname either;
    // use usePageActive() from @/components/page-activity instead.
    files: [
      "src/app/(main)/dashboard/**/*.{ts,tsx}",
      "src/app/(main)/orbit/orbit-client.tsx",
      "src/app/(main)/orbit/page.tsx",
      "src/app/(main)/collections/collections-client.tsx",
      "src/app/(main)/collections/page.tsx",
      "src/app/(main)/analytics/**/*.{ts,tsx}",
      "src/app/(main)/settings/**/*.{ts,tsx}",
      "src/hooks/**/*.{ts,tsx}",
    ],
    ignores: [
      "src/**/*.test.{ts,tsx}",
      "src/hooks/use-route-search-params.tsx",
      "src/hooks/use-orbit-map-url.ts",
      "src/hooks/use-collection-detail-page.ts",
    ],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
        ...keptRouteUseSearchParamsGuardRules,
        ...keptRouteUsePathnameGuardRules,
      ],
    },
  },
  {
    // Auth splash may use intentional glow and shadow. Design, backdrop, and
    // viewport rules are omitted. SSRF and Orbit guardrails (direct query,
    // SQL filter, and source literals) stay on, including for auth tests,
    // because this block replaces the test override for src/components/auth/**.
    files: ["src/components/auth/**"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Scoped OrbitDecisionEvent readers live here, so the direct-query ban is
    // omitted. Design, backdrop, viewport, SSRF, SQL filters, and source
    // literals still apply. Exact path, so it does not match the *.test file.
    files: ["src/lib/orbit-decision-events.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSqlGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Sticky header chrome is a sanctioned backdrop-blur surface, so those
    // rules are omitted. Design, viewport, SSRF, and Orbit rules stay.
    files: ["src/lib/app-chrome.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseDesignSyntaxRules,
        ...viewportHeightRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    // Shared layout tokens own modal backdrop blur and viewport height math,
    // so both of those rule groups are omitted. Design, SSRF, and Orbit stay.
    files: ["src/lib/app-layout.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseDesignSyntaxRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
      ],
    },
  },
  {
    files: ["src/app/api/**/route.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...designContractRules,
        ...securitySyntaxRules,
        ...orbitDecisionSourceGuardRules,
        ...orbitDecisionSourceLiteralGuardRules,
        {
          selector:
            "CallExpression[arguments.length=0][callee.type='MemberExpression'][callee.property.name='json'][callee.object.name=/^(?:req|request|nextRequest)$/i]",
          message:
            "Use readJsonBody(req) from @/lib/request-body instead of req.json() so API request bodies enforce size limits and uniform 400/413 errors.",
        },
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

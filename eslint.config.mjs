import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

function classPatternRule(pattern, message) {
  return [
    { selector: `Literal[value=${pattern}]`, message },
    { selector: `TemplateElement[value.raw=${pattern}]`, message },
  ];
}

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

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      "@next/next/no-img-element": "off",
    },
  },
  {
    // Design language & viewport layout guardrails — see AGENTS.md.
    files: ["src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseDesignSyntaxRules,
        ...backdropBlurRules,
        ...viewportHeightRules,
      ],
    },
  },
  {
    // Sticky header chrome is one of the two sanctioned backdrop-blur surfaces.
    files: ["src/lib/app-chrome.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...baseDesignSyntaxRules,
        ...viewportHeightRules,
      ],
    },
  },
  {
    // Shared layout tokens own modal backdrop blur and viewport height math.
    files: ["src/lib/app-layout.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...baseDesignSyntaxRules],
    },
  },
  {
    // Auth splash is allowed intentional glow/shadow effects for marketing chrome.
    files: ["src/components/auth/**"],
    rules: {
      "no-restricted-syntax": "off",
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

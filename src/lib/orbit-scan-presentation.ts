import type { ElementType } from "react";
import { AlertTriangle, Gauge, KeyRound } from "lucide-react";

import { OrbitLogoMark } from "@/components/brands/orbit-logo-mark";
import type { OrbitScanFailure } from "@/hooks/use-orbit-scan";

function formatRetryAfter(seconds: number | undefined) {
  if (!seconds) return null;
  if (seconds < 60) return `${seconds}s`;

  const minutes = Math.ceil(seconds / 60);
  return `${minutes}m`;
}

export function getScanFailurePresentation(error: OrbitScanFailure): {
  Icon: ElementType<{ className?: string }>;
  label: string;
  badgeClassName: string;
  panelClassName: string;
  iconClassName: string;
  helper: string;
} {
  const retryAfter = formatRetryAfter(error.retryAfterSeconds);

  switch (error.kind) {
    case "auth":
      return {
        Icon: KeyRound,
        label: "Auth",
        badgeClassName: "border-destructive/30 bg-destructive/10 text-destructive",
        panelClassName: "border-destructive/25 bg-destructive/10",
        iconClassName: "text-destructive",
        helper: "Check the server xAI key and model access, then retry.",
      };
    case "model":
      return {
        Icon: OrbitLogoMark,
        label: "Model",
        badgeClassName: "border-primary/30 bg-primary/10 text-primary",
        panelClassName: "border-primary/25 bg-primary/10",
        iconClassName: "text-primary",
        helper: "Update XAI_ORBIT_MODEL or enable the configured model for this key.",
      };
    case "rate-limit":
      return {
        Icon: Gauge,
        label: "Rate limit",
        badgeClassName: "border-warning/30 bg-warning/10 text-warning",
        panelClassName: "border-warning/25 bg-warning/10",
        iconClassName: "text-warning",
        helper: retryAfter
          ? `xAI asked MarkMaster to wait about ${retryAfter}. A smaller selected pass may clear sooner.`
          : "xAI asked MarkMaster to slow down. A smaller selected pass may clear sooner.",
      };
    case "request":
      return {
        Icon: AlertTriangle,
        label: "Request",
        badgeClassName: "surface-inset-strong text-foreground/80",
        panelClassName: "surface-inset text-foreground/80",
        iconClassName: "text-muted-foreground",
        helper: "Refresh the page scope or scan a selected subset.",
      };
    case "provider":
    case "unknown":
    default:
      return {
        Icon: AlertTriangle,
        label: "Provider",
        badgeClassName: "border-destructive/30 bg-destructive/10 text-destructive",
        panelClassName: "border-destructive/25 bg-destructive/10",
        iconClassName: "text-destructive",
        helper: "Retry the pass, or scan a smaller selected set while xAI recovers.",
      };
  }
}

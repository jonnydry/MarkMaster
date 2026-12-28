"use client";

import { signOut as nextAuthSignOut, type SignOutParams } from "next-auth/react";

import { clearOrbitGraphEtags } from "@/hooks/use-orbit-graph";

/** Sign out and drop this browser's orbit-graph ETags first. */
export function signOut(options?: SignOutParams<true>): Promise<void>;
export function signOut(
  options: SignOutParams<false>
): ReturnType<typeof nextAuthSignOut>;
export function signOut(options?: SignOutParams<boolean>) {
  clearOrbitGraphEtags();
  if (options?.redirect === false) {
    return nextAuthSignOut(options as SignOutParams<false>);
  }
  return nextAuthSignOut(options as SignOutParams<true> | undefined);
}

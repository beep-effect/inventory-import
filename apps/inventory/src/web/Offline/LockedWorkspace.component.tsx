/**
 * A closed workspace can offer recovery without displaying private data.
 *
 * @packageDocumentation
 */

import * as HashSet from "effect/HashSet"

import { Button } from "@inventory/ui/components/button"

import { openWorkspace } from "./Offline.runtime.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

/**
 * The access failure and the connection-aware retry for this tab.
 *
 * @category models
 */
export interface LockedWorkspaceProps {
  readonly problem: OfflineRefusal
  readonly onRetry: () => void
}

/** What another try can end. */
const retried = HashSet.make<ReadonlyArray<OfflineRefusal["reason"]>>(
  "Cleanup",
  "Storage",
  "OpenElsewhere",
  "NotUpgraded",
  "NotPrepared",
  "Unopened",
  "Full",
  "Save",
  "Busy",
  "Unanswered"
)

function LockedAction({ problem, onRetry }: LockedWorkspaceProps) {
  const { reason } = problem
  if (HashSet.has(retried, reason)) return <Button onClick={onRetry}>Retry</Button>
  // Nothing on this device helps against a newer version. The link below gets it.
  if (reason === "Browser" || reason === "Unprepared" || reason === "Removed" || reason === "Newer") return null
  return <Button onClick={() => openWorkspace("Recheck")}>Check access online</Button>
}

/**
 * Offer a fresh permission check or retry a failed storage operation.
 *
 * @category constructors
 */
export function LockedWorkspace({ problem, onRetry }: LockedWorkspaceProps) {
  return (
    <main className="mx-auto flex max-w-lg flex-col items-start gap-5 px-5 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Offline import</h1>
      <p role="alert">{OfflineRefusal.explain(problem)}</p>
      <LockedAction problem={problem} onRetry={onRetry} />
      <a href="/prepare-offline-import" className="underline underline-offset-4">
        Prepare online
      </a>
    </main>
  )
}

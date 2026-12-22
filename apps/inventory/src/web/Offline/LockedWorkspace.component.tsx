/**
 * A closed workspace can offer recovery without displaying private data.
 *
 * @packageDocumentation
 */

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

function LockedAction({ problem, onRetry }: LockedWorkspaceProps) {
  const { reason } = problem
  if (reason === "Cleanup" || reason === "Upgrade" || reason === "Storage")
    return <Button onClick={onRetry}>Retry</Button>
  if (reason === "Unprepared" || reason === "Removed") return null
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

/**
 * The static workspace draws no file content until both the access check and the private read have succeeded.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"

import { LockedWorkspace } from "./LockedWorkspace.component.tsx"
import { View, view } from "./Offline.runtime.ts"
import { WorkspacePage } from "./WorkspacePage.component.tsx"

/**
 * Retry entry according to the current connection state.
 *
 * @category models
 */
export interface OfflineProps {
  readonly onRetry: () => void
}

/**
 * Leave the workspace disabled on a failed cleanup and let the person try again.
 *
 * @category constructors
 */
export function Offline({ onRetry }: OfflineProps) {
  const state = useAtomValue(view)
  if (View.$is("Opening")(state))
    return (
      <main className="mx-auto max-w-lg p-8" role="status">
        Checking offline access…
      </main>
    )
  if (View.$is("Locked")(state)) return <LockedWorkspace problem={state.problem} onRetry={onRetry} />
  return <WorkspacePage state={state} />
}

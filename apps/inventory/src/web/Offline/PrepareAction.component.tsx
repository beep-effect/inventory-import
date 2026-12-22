/**
 * Prepare one browser for an editor and show the verified offline deadline.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { MemberKey } from "@inventory/kernel/Member"
import { Button } from "@inventory/ui/components/button"

import { Deadline } from "./Deadline.component.tsx"
import { prepareBrowser } from "./Prepare.atoms.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

/**
 * The selected member and their current permission to prepare files.
 *
 * @category models
 */
export interface PrepareActionProps {
  readonly member: MemberKey
  readonly viewer: boolean
}

/**
 * Announce readiness only after verifying files and reopening the worker.
 *
 * @category constructors
 */
export function PrepareAction({ member, viewer }: PrepareActionProps) {
  const start = useAtomSet(prepareBrowser)
  const status = useAtomValue(prepareBrowser)
  if (viewer) return <p>Ask for edit access to prepare a new file.</p>
  if (status.waiting) return <Button disabled>Checking storage and offline files…</Button>
  const failure = AsyncResult.error(status)
  if (AsyncResult.isSuccess(status) && status.value.access.row.member === member)
    return (
      <div className="flex w-full flex-col items-start gap-3 rounded-lg bg-muted p-5" role="status">
        <h2 className="text-lg font-semibold">Ready for offline import</h2>
        <p>
          Access ends <Deadline at={status.value.access.deadline} />.
        </p>
        <p>
          {status.value.persistent
            ? "Persistent storage granted."
            : "Browser storage can be cleared under disk pressure. Keep your original CSV."}
        </p>
        <a href="/offline-import/" className="font-medium underline underline-offset-4">
          Open offline import
        </a>
      </div>
    )
  return (
    <>
      {O.isSome(failure) ? <p role="alert">{OfflineRefusal.explain(failure.value)}</p> : null}
      <Button onClick={() => start(member)}>Prepare this browser</Button>
    </>
  )
}

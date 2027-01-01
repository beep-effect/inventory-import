/**
 * The press that prepares this browser, or renews what it has, and the verified deadline that follows.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import type * as Atom from "effect/reactivity/Atom"

import type { MemberKey } from "@inventory/kernel/Member"
import { Button } from "@inventory/ui/components/button"

import { Deadline } from "./Deadline.component.tsx"
import type { Preparation } from "./Enrollment.browser.ts"
import { noRoomToSave, savedWorkOpen } from "./SharedWords.data.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

/**
 * The selected member, what the press runs for them and its label.
 *
 * @category models
 */
export interface PrepareActionProps {
  readonly member: MemberKey
  readonly label: string
  readonly request: Atom.AtomResultFn<MemberKey, Preparation, OfflineRefusal>
}

/** A browser without room shows what it keeps and saves nothing new, so it is not called ready. */
function Standing({ saves }: Pick<Preparation, "saves">) {
  const isReady = saves === "Writing"
  return (
    <>
      <h2 className="text-lg font-semibold">{isReady ? "Ready for offline import" : savedWorkOpen}</h2>
      {isReady ? null : <p>{noRoomToSave}</p>}
    </>
  )
}

/**
 * Announce readiness only after verifying files and reopening the worker.
 *
 * @category constructors
 */
export function PrepareAction({ label, member, request }: PrepareActionProps) {
  const start = useAtomSet(request)
  const status = useAtomValue(request)
  if (status.waiting) return <Button disabled>Checking storage and offline files…</Button>
  const failure = AsyncResult.error(status)
  if (AsyncResult.isSuccess(status) && status.value.access.row.member === member)
    return (
      <div className="flex w-full flex-col items-start gap-3 rounded-lg bg-muted p-5" role="status">
        <Standing saves={status.value.saves} />
        <p>
          Access ends <Deadline at={status.value.access.deadline} />.
        </p>
        <p>
          {status.value.persistent
            ? "Persistent storage granted."
            : "Browser storage can be cleared under disk pressure. Keep the original file."}
        </p>
        <a href="/offline-import/" className="font-medium underline underline-offset-4">
          Open offline import
        </a>
      </div>
    )
  return (
    <>
      {O.isSome(failure) ? <p role="alert">{OfflineRefusal.explain(failure.value)}</p> : null}
      <Button onClick={() => start(member)}>{label}</Button>
    </>
  )
}

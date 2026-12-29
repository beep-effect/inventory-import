/**
 * Review directory assertions in {@link HeldDirectoryChangesPanel} on the organization's People page.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { HeldDirectoryChange } from "@inventory/access-contract/People/values/HeldDirectoryChange.value"
import { StatusPill } from "@inventory/ui/StatusPill.component"
import { Button } from "@inventory/ui/components/button"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { peopleLabels } from "./Groups.atoms.ts"
import { confirmDirectoryChange, directoryChanges, dismissDirectoryChange } from "./HeldDirectoryChanges.atoms.ts"
import { directoryChangeWords } from "./HeldDirectoryChanges.data.ts"
import { peopleWritable } from "./People.atoms.ts"

const actLabel = HeldDirectoryChange.match({
  Deactivation: () => directoryChangeWords.Deactivation,
  Reactivation: ({ role }) => (O.isSome(role) ? directoryChangeWords.Reactivation : directoryChangeWords.noGrant),
  ViewerGrant: () => directoryChangeWords.ViewerGrant
})

/** Show admins each {@link HeldDirectoryChange} from {@link directoryChanges} on the People page. They can
 * accept it with {@link confirmDirectoryChange}, offered where {@link peopleWritable}, or dismiss it with
 * {@link dismissDirectoryChange}.
 *
 * @category constructors
 */
export function HeldDirectoryChangesPanel() {
  const say = useAtomValue(peopleLabels)
  const result = useAtomValue(directoryChanges)
  const [confirmed, confirm] = useAtom(confirmDirectoryChange)
  const [dismissed, dismiss] = useAtom(dismissDirectoryChange)
  const writable = useAtomValue(peopleWritable)
  const saving = confirmed.waiting || dismissed.waiting
  return AsyncResult.match(result, {
    onInitial: () => <Skeleton className="mx-4 h-9" />,
    onFailure: () => <p className="px-4 py-2 text-sm text-destructive">{say("DirectoryFailed")}</p>,
    onSuccess: ({ value }) =>
      A.isReadonlyArrayEmpty(value) ? null : (
        <section className="space-y-2 px-4 py-3" aria-label={directoryChangeWords.heading}>
          <h2 className="text-sm font-medium">{directoryChangeWords.heading}</h2>
          <ul className="divide-y rounded-md border">
            {A.map(value, (change) => (
              <li
                key={`${change.key.linkId}/${change.key.revision}`}
                className="flex flex-wrap items-center gap-3 px-3 py-2 text-sm"
              >
                <span className="font-medium">{change.name}</span>
                <span>{actLabel(change)}</span>
                <time dateTime={DateTime.formatIso(change.arrivedAt)} className="text-muted-foreground">
                  {DateTime.formatIsoDate(change.arrivedAt)}
                </time>
                <StatusPill tone="Warning">{directoryChangeWords.pending}</StatusPill>
                <div className="ms-auto flex gap-2">
                  <Button size="touch" variant="ghost" disabled={saving} onClick={() => dismiss(change.key)}>
                    {say("Dismiss")}
                  </Button>
                  {writable ? (
                    <Button
                      size="touch"
                      variant="outline"
                      disabled={saving || (HeldDirectoryChange.guards.Reactivation(change) && O.isNone(change.role))}
                      onClick={() => confirm(change.key)}
                    >
                      {say("Confirm")}
                    </Button>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )
  })
}

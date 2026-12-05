/**
 * Private account activity in the member's authenticator settings.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { useState } from "react"

import { readerFormatters } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { recoveryHistory } from "./Authenticator.atoms.ts"

/**
 * Show the operator and the time for each recorded authenticator reset on this account.
 *
 * @category constructors
 */
export function RecoveryHistory() {
  const [history] = useState(recoveryHistory)
  const result = useAtomValue(history)
  const retry = useAtomRefresh(history)
  const format = useAtomValue(readerFormatters)
  if (AsyncResult.isFailure(result))
    return (
      <p role="alert">
        Could not read account activity.{" "}
        <Button variant="outline" onClick={retry}>
          Try again
        </Button>
      </p>
    )
  if (!AsyncResult.isSuccess(result)) return <p role="status">Loading account activity…</p>
  return (
    <section aria-label="Account activity" className="grid gap-2">
      <h3 className="font-medium">Account activity</h3>
      {A.isReadonlyArrayEmpty(result.value) ? (
        <p>No operator has reset your authenticator.</p>
      ) : (
        <ul className="grid gap-2">
          {A.map(result.value, (entry) => {
            const time = DateTime.formatIso(entry.createdAt)
            return (
              <li key={entry.actorId + time}>
                {entry.actorName} reset your authenticator.{" "}
                <time dateTime={time}>{format.moment(entry.createdAt)}</time>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}

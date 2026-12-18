/**
 * Keep the operator's way back to their account in reach on every page.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/admin/stop-impersonating.tsx

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { actingAs, stopActingAs } from "./OperatorBanner.atoms.ts"
import { OperatorBannerCopy, operatorBannerBook } from "./OperatorBanner.catalog.ts"

const copy = OperatorBannerCopy.cases

/** Name the account from {@link actingAs} and let the operator return to their own through
 * {@link stopActingAs}. @category constructors */
export function OperatorBanner() {
  const account = useAtomValue(actingAs)
  const [result, stop] = useAtom(stopActingAs)
  const say = useAtomValue(readerWording).say(operatorBannerBook)
  if (O.isNone(account)) return null
  return (
    <aside className="flex shrink-0 flex-wrap items-center justify-center gap-x-4 gap-y-1 border-b bg-warning/15 px-4 py-1 text-sm">
      <p className="min-w-0 wrap-anywhere" role="status">
        {say(copy.ActingAs.make({}))} <bdi>{Redacted.value(account.value)}</bdi>
      </p>
      <Button type="button" variant="outline" size="touch" disabled={result.waiting} onClick={() => stop(undefined)}>
        {say(result.waiting ? copy.Stopping.make({}) : copy.Stop.make({}))}
      </Button>
      {AsyncResult.isFailure(result) && !result.waiting ? <p role="alert">{say(copy.Failed.make({}))}</p> : null}
    </aside>
  )
}

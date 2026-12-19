/**
 * The copy action for a private setup key or set of recovery codes.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import type * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { AuthenticatorCopy as Copy, authenticatorBook } from "./Authenticator.catalog.ts"
import { ClipboardScope } from "./AuthenticatorCopy.atoms.ts"

type AuthenticatorCopyProps = { readonly secret: Redacted.Redacted<string>; readonly label: string }
type CopyButtonProps = { readonly label: string }

function CopyButton({ label }: CopyButtonProps) {
  const [result, copy] = useAtom(ClipboardScope.use())
  const say = useAtomValue(readerWording).say(authenticatorBook)
  return (
    <div className="grid justify-items-start gap-1">
      <Button size="touch" variant="outline" disabled={result.waiting} onClick={() => copy(undefined)}>
        {label}
      </Button>
      <div role="status" className="text-sm">
        {AsyncResult.isSuccess(result) ? say(Copy.cases.Copied.make({})) : null}
        {AsyncResult.isFailure(result) ? say(Copy.cases.CopyFailed.make({})) : null}
      </div>
    </div>
  )
}

/**
 * Copy private text on demand through {@link ClipboardScope} and report whether the clipboard accepted it.
 *
 * @category constructors
 */
export function AuthenticatorCopy({ secret, label }: AuthenticatorCopyProps) {
  return (
    <ClipboardScope.Provider value={secret}>
      <CopyButton label={label} />
    </ClipboardScope.Provider>
  )
}

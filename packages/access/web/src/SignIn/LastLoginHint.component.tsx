import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { LoginMethod } from "@beep/better-auth/LastLoginMethod"

import { readerWording } from "@inventory/client/Reader.atoms"

import { lastLoginBook } from "./LastLogin.catalog.ts"
import { previousLogin } from "./SignIn.atoms.ts"

/**
 * Identifies the last successful method beside its form on this browser.
 *
 * @category constructors
 */
export function LastLoginHint({ method }: { readonly method: LoginMethod }) {
  const lastMethod = useAtomValue(previousLogin)
  const words = useAtomValue(readerWording)
  return O.contains(lastMethod, method) ? (
    <p className="text-sm text-muted-foreground">{words.say(method, lastLoginBook)}</p>
  ) : null
}

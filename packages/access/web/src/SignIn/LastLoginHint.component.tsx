/**
 * Display the browser’s last successful sign-in method beside its form.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { LoginMethod } from "@beep/better-auth/ClientSchema"

import { readerWording } from "@inventory/client/Reader.atoms"

import { lastLoginBook } from "./LastLogin.catalog.ts"
import { previousLogin } from "./SignIn.atoms.ts"

type LastLoginHintProps = { readonly method: LoginMethod }

/**
 * Identifies the last successful method beside its form on this browser.
 *
 * @category constructors
 */
export function LastLoginHint({ method }: LastLoginHintProps) {
  const lastMethod = useAtomValue(previousLogin)
  const words = useAtomValue(readerWording)
  return O.contains(lastMethod, method) ? (
    <p className="text-sm text-muted-foreground">{words.say(method, lastLoginBook)}</p>
  ) : null
}

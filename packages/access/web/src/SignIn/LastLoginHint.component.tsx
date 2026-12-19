/**
 * Display the browser’s last successful sign-in method on its control.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/last-login-method/last-used-badge.tsx#L1

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type { LoginMethod } from "@beep/better-auth/ClientSchema"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Badge } from "@inventory/ui/components/badge"

import { lastLoginBook } from "./LastLogin.catalog.ts"
import { previousLogin } from "./SignIn.atoms.ts"

type LastLoginHintProps = { readonly method: LoginMethod }

/**
 * Mark the control whose {@link LoginMethod} matches this browser's last successful method in
 * {@link previousLogin}.
 *
 * @category constructors
 */
export function LastLoginHint({ method }: LastLoginHintProps) {
  const lastMethod = useAtomValue(previousLogin)
  const words = useAtomValue(readerWording)
  return O.contains(lastMethod, method) ? (
    <Badge variant="secondary">{words.say("LastUsed", lastLoginBook)}</Badge>
  ) : null
}

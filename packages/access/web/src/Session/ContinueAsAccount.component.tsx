/**
 * The signed-out page offers the accounts still signed in on this browser when the active one's session ended.
 *
 * @packageDocumentation
 */

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"

import { continueAsAccount, remainingAccounts } from "./BrowserAccounts.atoms.ts"

/**
 * One button per account in {@link remainingAccounts}, each calling {@link continueAsAccount} for that
 * account. Nothing opens until someone chooses an account; nothing is drawn when no account remains or the
 * list cannot be read (the sign-in form below still works).
 *
 * @category constructors
 */
export function ContinueAsAccount() {
  const result = useAtomValue(remainingAccounts)
  const choose = useAtomSet(continueAsAccount)
  const choosing = useAtomValue(continueAsAccount)
  if (!AsyncResult.isSuccess(result) || A.isReadonlyArrayEmpty(result.value.accounts)) return null
  return (
    <Card className="mx-auto w-full max-w-sm">
      <CardHeader>
        <CardTitle>Still signed in on this browser</CardTitle>
        <CardDescription>The previous account was signed out. Choose an account to continue.</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="grid gap-3">
          {A.map(result.value.accounts, (account) => (
            <div key={account.id} className="grid gap-1">
              <Button disabled={choosing.waiting} onClick={() => choose(account.id)}>
                Continue as {account.name}
              </Button>
              <span className="text-sm text-muted-foreground">{Redacted.value(account.email)}</span>
            </div>
          ))}
          {AsyncResult.isFailure(choosing) ? (
            <p role="alert">That account is no longer signed in here. Sign in below.</p>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

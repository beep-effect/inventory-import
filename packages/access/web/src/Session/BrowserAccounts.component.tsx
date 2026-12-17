/**
 * A member chooses an account already signed in on this browser or opens the site's sign-in form to add one.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import type { UserId } from "@inventory/kernel/Ids"
import { Button } from "@inventory/ui/components/button"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"

import { SignIn } from "../SignIn/SignIn.screen.tsx"
import { shownForm } from "../SignIn/SignInView.atoms.ts"
import { ShownForm } from "../SignIn/values/ShownForm.value.ts"
import { browserAccounts, browserAccountsOpen, changeBrowserAccount, rememberAccount } from "./BrowserAccounts.atoms.ts"
import { sessionView, stalePage } from "./Session.atoms.ts"

function AccountAction({
  current,
  id,
  name,
  pending
}: {
  readonly current: UserId
  readonly id: UserId
  readonly name: string
  readonly pending: boolean
}) {
  const change = useAtomSet(changeBrowserAccount)
  if (id === current) return <span className="text-sm">Current account</span>
  return (
    <div className="flex gap-2">
      <Button disabled={pending} onClick={() => change({ path: "select", current, account: id })}>
        Switch to {name}
      </Button>
      <Button variant="outline" disabled={pending} onClick={() => change({ path: "remove", current, account: id })}>
        Sign out {name}
      </Button>
    </div>
  )
}

function AccountChoices() {
  const result = useAtomValue(browserAccounts)
  const retry = useAtomRefresh(browserAccounts)
  return AsyncResult.match(result, {
    onInitial: () => <p role="status">Loading accounts…</p>,
    onFailure: () => (
      <div role="alert">
        Could not read these accounts. <Button onClick={retry}>Try again</Button>
      </div>
    ),
    onSuccess: (success) => <AvailableAccounts shown={success.value} />
  })
}

function AvailableAccounts({ shown }: { readonly shown: Atom.Success<typeof browserAccounts> }) {
  const { accounts, current } = shown
  const changing = useAtomValue(changeBrowserAccount)
  const remember = useAtomSet(rememberAccount)
  const adding = useAtomValue(rememberAccount)
  const form = useAtomSet(shownForm)
  const { features } = useAtomValue(sessionView)
  if (AsyncResult.isSuccess(adding))
    return (
      <SignIn
        features={O.map(features, (site) =>
          SignInFeatures.make(Struct.assign(site, { signUp: SignUpOffer.Enum.Closed, testAccounts: O.none() }))
        )}
      />
    )
  const pending = adding.waiting || changing.waiting
  return (
    <div className="grid gap-4">
      <ul className="grid gap-3">
        {A.map(accounts, (account) => (
          <li key={account.id} className="grid gap-1">
            <span>{account.name}</span>
            <span className="text-sm text-muted-foreground">{Redacted.value(account.email)}</span>
            <AccountAction current={current} id={account.id} name={account.name} pending={pending} />
          </li>
        ))}
      </ul>
      {AsyncResult.isFailure(changing) || AsyncResult.isFailure(adding) ? (
        <p role="alert">The accounts could not be changed. Open the account menu again.</p>
      ) : null}
      <Button
        disabled={pending}
        onClick={() => {
          form(ShownForm.Enum.SignIn)
          remember(current)
        }}
      >
        Sign in to another account
      </Button>
    </div>
  )
}

/**
 * Show the accounts present on this browser without revealing session credentials.
 *
 * @category constructors
 */
export function BrowserAccountsDialog() {
  const [requested, setOpen] = useAtom(browserAccountsOpen)
  const stale = useAtomValue(stalePage)
  const open = requested && O.isNone(stale)
  const reset = useAtomSet(rememberAccount)
  const resetChange = useAtomSet(changeBrowserAccount)
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        reset(Atom.Reset)
        resetChange(Atom.Reset)
        setOpen(next)
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Accounts on this browser</DialogTitle>
          <DialogDescription>Switch to an account or sign in to another one.</DialogDescription>
        </DialogHeader>
        {open ? <AccountChoices /> : null}
      </DialogContent>
    </Dialog>
  )
}

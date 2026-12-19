/**
 * A member chooses an account already signed in on this browser or opens the site's sign-in form to add one.
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Struct from "effect/Struct"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import { SignInFeatures, SignUpOffer } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { readerWording } from "@inventory/client/Reader.atoms"
import type { UserId } from "@inventory/kernel/Ids"
import { Button } from "@inventory/ui/components/button"

import { SignIn } from "../SignIn/SignIn.screen.tsx"
import { shownForm } from "../SignIn/SignInView.atoms.ts"
import { ShownForm } from "../SignIn/values/ShownForm.value.ts"
import { browserAccounts, changeBrowserAccount, rememberAccount } from "./BrowserAccounts.atoms.ts"
import { sessionView } from "./Session.atoms.ts"
import { settingsBook } from "./Settings.catalog.ts"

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
  const say = useAtomValue(readerWording).say(settingsBook)
  const change = useAtomSet(changeBrowserAccount)
  if (id === current) return <span className="text-sm">{say("Current")}</span>
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        disabled={pending}
        onClick={() => change({ path: "select", current, account: id })}
      >
        {say("Select")} {name}
      </Button>
      <Button
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        variant="outline"
        disabled={pending}
        onClick={() => change({ path: "remove", current, account: id })}
      >
        {say("Remove")} {name}
      </Button>
    </div>
  )
}

function AccountChoices() {
  const say = useAtomValue(readerWording).say(settingsBook)
  const result = useAtomValue(browserAccounts)
  const retry = useAtomRefresh(browserAccounts)
  return AsyncResult.match(result, {
    onInitial: () => <p role="status">{say("Loading")}</p>,
    onFailure: () => (
      <div role="alert">
        {say("ReadFailed")}{" "}
        <Button size="touch" className="h-auto min-h-11 whitespace-normal" onClick={retry}>
          {say("Retry")}
        </Button>
      </div>
    ),
    onSuccess: (success) => <AvailableAccounts shown={success.value} />
  })
}

function AvailableAccounts({ shown }: { readonly shown: Atom.Success<typeof browserAccounts> }) {
  const say = useAtomValue(readerWording).say(settingsBook)
  const { accounts, current } = shown
  const changing = useAtomValue(changeBrowserAccount)
  const remember = useAtomSet(rememberAccount)
  const adding = useAtomValue(rememberAccount)
  const form = useAtomSet(shownForm)
  const { features } = useAtomValue(sessionView)
  if (AsyncResult.isSuccess(adding))
    return (
      <>
        <SignIn
          features={O.map(features, (site) =>
            SignInFeatures.make(Struct.assign(site, { signUp: SignUpOffer.Enum.Closed, testAccounts: O.none() }))
          )}
        />
        <Button
          size="touch"
          className="h-auto min-h-11 whitespace-normal"
          variant="outline"
          onClick={() => remember(Atom.Reset)}
        >
          {say("Cancel")}
        </Button>
      </>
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
      {AsyncResult.isFailure(changing) || AsyncResult.isFailure(adding) ? <p role="alert">{say("Failed")}</p> : null}
      <Button
        size="touch"
        className="h-auto min-h-11 whitespace-normal"
        disabled={pending}
        onClick={() => {
          form(ShownForm.Enum.SignIn)
          remember(current)
        }}
      >
        {say("Add")}
      </Button>
    </div>
  )
}

/**
 * In Sessions, switch between entries in {@link browserAccounts} with {@link changeBrowserAccount} or keep the
 * current account with {@link rememberAccount} and add another through {@link SignIn}.
 *
 * @category constructors
 */
export function BrowserAccounts() {
  const say = useAtomValue(readerWording).say(settingsBook)
  return (
    <section className="grid gap-4">
      <h2 className="font-semibold">{say("Accounts")}</h2>
      <AccountChoices />
    </section>
  )
}

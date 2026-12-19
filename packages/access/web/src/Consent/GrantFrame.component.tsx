/**
 * The account and organization that will own the grant, with in-place choices through {@link changeBrowserAccount}
 * and {@link switchOrganization}.
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type * as React from "react"

import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@inventory/ui/components/collapsible"

import { browserAccounts, changeBrowserAccount } from "../Session/BrowserAccounts.atoms.ts"
import { sessionView, switchOrganization } from "../Session/Session.atoms.ts"
import { grantLabels, grantLocked } from "./Grant.atoms.ts"

function GrantFrameChoices() {
  const say = useAtomValue(grantLabels)
  const view = useAtomValue(sessionView)
  const accounts = useAtomValue(browserAccounts)
  const retry = useAtomRefresh(browserAccounts)
  const [account, select] = useAtom(changeBrowserAccount)
  const [organization, change] = useAtom(switchOrganization)
  const locked = useAtomValue(grantLocked)
  const alternatives = A.filter(view.organizations, (org) =>
    O.exists(view.actor, (actor) => actor.organizationId !== org.id)
  )
  if (
    AsyncResult.isSuccess(accounts) &&
    !A.some(accounts.value.accounts, (row) => row.id !== accounts.value.current) &&
    A.isReadonlyArrayEmpty(alternatives)
  )
    return null

  return (
    <Collapsible defaultOpen={false}>
      <CollapsibleTrigger
        render={<Button type="button" size="touch" variant="link" className="h-auto min-h-11 whitespace-normal" />}
      >
        {say("Switch")}
      </CollapsibleTrigger>
      <CollapsiblePanel>
        <div className="grid min-w-0 gap-2">
          {A.map(alternatives, (org) => (
            <Button
              key={org.id}
              type="button"
              variant="outline"
              size="touch"
              className="h-auto min-h-11 whitespace-normal"
              disabled={locked}
              onClick={() => change(org.id)}
            >
              {org.name}
            </Button>
          ))}
          {AsyncResult.match(accounts, {
            onInitial: () => <p role="status">{say("AccountLoading")}</p>,
            onFailure: () => (
              <div role="alert">
                {say("AccountsFailed")}{" "}
                <Button type="button" size="touch" variant="outline" onClick={retry}>
                  {say("Retry")}
                </Button>
              </div>
            ),
            onSuccess: ({ value: { accounts, current } }) =>
              A.map(
                A.filter(accounts, (row) => row.id !== current),
                (row) => (
                  <Button
                    key={row.id}
                    type="button"
                    variant="outline"
                    size="touch"
                    className="h-auto min-h-11 min-w-0 whitespace-normal"
                    disabled={locked}
                    onClick={() => select({ path: "select", current, account: row.id })}
                  >
                    {Redacted.value(row.email)}
                  </Button>
                )
              )
          })}
          <SwitchStatus
            locked={locked}
            failed={AsyncResult.isFailure(account) || AsyncResult.isFailure(organization)}
          />
        </div>
      </CollapsiblePanel>
    </Collapsible>
  )
}

type GrantFrameProps = {
  readonly title: string
  readonly busy: boolean
  readonly children: React.ReactNode
}

/** Show the granting identity from {@link sessionView} above the request without workspace navigation.
 * @category constructors
 */
export function GrantFrame({ title, busy, children }: GrantFrameProps) {
  const say = useAtomValue(grantLabels)
  const { email, actor } = useAtomValue(sessionView)
  if (O.isNone(email) || O.isNone(actor)) return null
  return (
    <Card className="mx-auto my-8 w-full max-w-md min-w-0 wrap-anywhere">
      <CardHeader>
        <CardTitle>
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
        </CardTitle>
        <dl className="grid min-w-0 gap-1 text-sm">
          <dt className="text-muted-foreground">{say("Account")}</dt>
          <dd>{Redacted.value(email.value)}</dd>
          <dt className="text-muted-foreground">{say("Organization")}</dt>
          <dd>{actor.value.organizationName}</dd>
        </dl>
        {busy ? null : <GrantFrameChoices />}
      </CardHeader>
      <CardContent>
        <div className="grid min-w-0 gap-3">{children}</div>
      </CardContent>
    </Card>
  )
}

function SwitchStatus({ locked, failed }: { readonly locked: boolean; readonly failed: boolean }) {
  const say = useAtomValue(grantLabels)
  if (locked) return <p role="status">{say("Switching")}</p>
  return failed ? <p role="alert">{say("SwitchFailed")}</p> : null
}

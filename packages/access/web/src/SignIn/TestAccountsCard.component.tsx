/**
 * Development accounts offered by the local Inventory site.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Redacted from "effect/Redacted"

import type { TestAccount } from "@inventory/access-contract/Session/values/TestAccount.value"
import type { TestAccountsOffer } from "@inventory/access-contract/Session/values/TestAccountsOffer.value"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Item, ItemActions, ItemContent, ItemDescription, ItemTitle } from "@inventory/ui/components/item"
import { Spinner } from "@inventory/ui/components/spinner"

import { membershipsOf } from "./SignIn.rules.ts"
import { signInLabels } from "./SignInWords.atoms.ts"

type TestAccountsCardProps = {
  readonly offer: TestAccountsOffer
  readonly pending: boolean
  readonly busy: (account: TestAccount) => boolean
  readonly submit: (account: TestAccount) => void
}

/**
 * Sign in as one of the test accounts in the server's {@link TestAccountsOffer}.
 *
 * @category constructors
 */
export function TestAccountsCard({ offer, pending, busy, submit }: TestAccountsCardProps) {
  const say = useAtomValue(signInLabels)
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2 className="text-base font-semibold">{say("TestAccounts")}</h2>
        </CardTitle>
        <CardDescription>
          {say("TestPassword")} <code className="font-mono text-foreground">{offer.password}</code>.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {A.isReadonlyArrayEmpty(offer.accounts) ? (
          <p className="text-sm text-muted-foreground">
            {say("Empty")} <code className="font-mono">bun run dev</code> {say("Seed")}
          </p>
        ) : (
          <div role="list" className="flex flex-col gap-2">
            {A.map(offer.accounts, (account) => (
              <Item key={Redacted.value(account.email)} role="listitem" variant="outline" size="sm">
                <ItemContent className="min-w-0">
                  <ItemTitle>{account.name}</ItemTitle>
                  {A.map(membershipsOf(account), (line) => (
                    <ItemDescription key={line}>{line}</ItemDescription>
                  ))}
                </ItemContent>
                <ItemActions>
                  <Button variant="outline" size="touch" disabled={pending} onClick={() => submit(account)}>
                    {busy(account) ? <Spinner /> : null}
                    {say("SignIn")}
                    <span className="sr-only">
                      {" "}
                      {say("As")} {account.name}
                    </span>
                  </Button>
                </ItemActions>
              </Item>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  )
}

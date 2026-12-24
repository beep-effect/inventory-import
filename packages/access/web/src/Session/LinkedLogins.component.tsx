/**
 * Show which social providers the active account can use to sign in.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/settings/security/linked-accounts.tsx#L29-L118

import { useAtom, useAtomRefresh, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import type { Email } from "@beep/schema/Email"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { connectDiscordOf, discordLinkFailed, linkedLoginsOf } from "./LinkedLogins.atoms.ts"
import { linkedLoginsBook } from "./LinkedLogins.catalog.ts"
import { providerWords } from "./LinkedLogins.data.ts"
import { sessionView } from "./Session.atoms.ts"

interface LinkedLoginsListProps {
  readonly account: Email
}

function LinkedLoginsList({ account }: LinkedLoginsListProps) {
  const { features } = useAtomValue(sessionView)
  const discord = O.exists(features, (site) => site.discord)
  const [link, connect] = useAtom(connectDiscordOf(account))
  const returned = useAtomValue(discordLinkFailed)
  const read = linkedLoginsOf(account)
  const result = useAtomValue(read)
  const retry = useAtomRefresh(read)
  const say = useAtomValue(readerWording).say(linkedLoginsBook)
  return (
    <section aria-labelledby="linked-logins-title" className="grid gap-3">
      <h3 id="linked-logins-title" className="font-medium">
        {say("Title")}
      </h3>
      {AsyncResult.matchWithWaiting(result, {
        onWaiting: () => <p role="status">{say("Loading")}</p>,
        onError: () => (
          <div className="grid gap-2">
            <p role="alert">{say("Unavailable")}</p>
            <Button variant="outline" className="min-h-11 justify-self-start" onClick={retry}>
              {say("Retry")}
            </Button>
          </div>
        ),
        onDefect: () => <p role="alert">{say("Unavailable")}</p>,
        onSuccess: ({ value }) =>
          A.match(A.dedupe(value), {
            onEmpty: () => <p>{say("Empty")}</p>,
            onNonEmpty: (providers) => (
              <ul className="divide-y rounded-md border">
                {A.map(providers, (provider) => (
                  <li key={provider} className="px-3 py-2">
                    {say(providerWords[provider])}
                  </li>
                ))}
              </ul>
            )
          })
      })}
      {discord && AsyncResult.isSuccess(result) && !A.contains(result.value, "discord") ? (
        <div className="grid gap-2">
          <Button
            type="button"
            variant="outline"
            size="touch"
            className="justify-self-start"
            disabled={link.waiting}
            onClick={() => connect()}
          >
            {say("ConnectDiscord")}
          </Button>
          {AsyncResult.isFailure(link) || (AsyncResult.isInitial(link) && returned) ? (
            <p role="alert" className="text-sm text-destructive">
              {say("ConnectFailed")}
            </p>
          ) : null}
        </div>
      ) : null}
    </section>
  )
}

/** Show the list from {@link linkedLoginsOf} for the current {@link sessionView} on stages where the
 * parent settings screen enables it.
 * @category constructors
 */
export function LinkedLogins() {
  const { email } = useAtomValue(sessionView)
  return O.match(email, {
    onNone: () => null,
    onSome: (account) => <LinkedLoginsList account={account} />
  })
}

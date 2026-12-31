/**
 * The devices signed in to this account, with a sign-out action for each.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/settings/security/active-sessions.tsx

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"
import { Badge } from "@inventory/ui/components/badge"

import { accountSessions } from "./AccountSessions.atoms.ts"
import { AccountSessionsCopy, accountSessionsBook } from "./AccountSessions.catalog.ts"
import { listLabels, sessionDevice } from "./AccountSessions.rules.ts"
import { AccountSessionsList } from "./AccountSessionsList.component.tsx"

const copy = AccountSessionsCopy.cases

/**
 * What the session of this browser does when it is chosen.
 *
 * @category models
 */
export interface AccountSessionsProps {
  /** Signs this browser out as the app's own Sign out does, with what that asks and erases. */
  readonly onSignOut: () => void
}

/** Show and revoke {@link accountSessions} in {@link AccountSessionsList}. @category constructors */
export function AccountSessions({ onSignOut }: AccountSessionsProps) {
  const panel = useAtomValue(accountSessions)
  const say = useAtomValue(readerWording).say(accountSessionsBook)
  const { moment } = useAtomValue(readerFormatters)
  if (O.isNone(panel)) return null

  const unknownDevice = () => say(copy.UnknownDevice.make({}))
  const title = (device: O.Option<string>) =>
    device.pipe(
      O.match({
        onNone: unknownDevice,
        onSome: (agent) => {
          const { browser, platform } = sessionDevice(agent)
          if (O.isSome(browser) && O.isSome(platform))
            return say(copy.BrowserAndPlatform.make({ browser: browser.value, platform: platform.value }))
          if (O.isSome(browser)) return browser.value
          return O.isSome(platform) ? platform.value : unknownDevice()
        }
      })
    )

  return (
    <AccountSessionsList
      title={say(copy.Title.make({}))}
      list={panel.value.list}
      words={listLabels(say)}
      describe={(row) => {
        const device = title(row.device)
        return {
          title: device,
          confirm: say(copy.Confirm.make({ device })),
          consequence: say(row.current ? copy.ConsequenceHere.make({}) : copy.Consequence.make({})),
          instead: row.current ? O.some(onSignOut) : O.none(),
          details: (
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted-foreground">
              {row.current ? <Badge variant="outline">{say(copy.Current.make({}))}</Badge> : null}
              <span>{say(copy.Updated.make({ time: moment(row.updatedAt) }))}</span>
              <span>{say(copy.Expires.make({ time: moment(row.expiresAt) }))}</span>
            </div>
          )
        }
      }}
    />
  )
}

/**
 * The applications that have permission to use this account.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/oauth-provider/authorized-applications.tsx

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as O from "effect/Option"

import { readerFormatters, readerWording } from "@inventory/client/Reader.atoms"

import { listLabels } from "./AccountSessions.rules.ts"
import { AccountSessionsList } from "./AccountSessionsList.component.tsx"
import { connectedApps } from "./ConnectedApps.atoms.ts"
import { ConnectedAppsCopy, connectedAppsBook } from "./ConnectedApps.catalog.ts"
import { sessionView } from "./Session.atoms.ts"

const copy = ConnectedAppsCopy.cases

/** Show the consents from {@link connectedApps} in {@link AccountSessionsList} and allow individual grants to be
 * revoked, inline in Settings. @category constructors */
export function ConnectedApps() {
  const panel = useAtomValue(connectedApps)
  const { organizations } = useAtomValue(sessionView)
  const say = useAtomValue(readerWording).say(connectedAppsBook)
  const formatList = useAtomValue(readerFormatters).list
  if (O.isNone(panel)) return null

  return (
    <AccountSessionsList
      title={say(copy.Title.make({}))}
      list={panel.value.list}
      words={listLabels(say)}
      describe={(row) => {
        const title = O.isSome(row.name) ? row.name.value : row.clientId
        return {
          title,
          confirm: say(copy.Confirm.make({ app: title })),
          consequence: say(copy.Consequence.make({})),
          instead: O.none(),
          details: (
            <div className="grid gap-1 text-sm text-muted-foreground">
              {O.match(row.referenceId, {
                onNone: () => null,
                onSome: (id) => {
                  const name = A.findFirst(organizations, (organization) => organization.id === id).pipe(
                    O.match({ onNone: () => id, onSome: (organization) => organization.name })
                  )
                  return <p>{say(copy.Workspace.make({ name }))}</p>
                }
              })}
              {A.isReadonlyArrayNonEmpty(row.scopes) ? (
                <p>{say(copy.Permissions.make({ scopes: formatList(row.scopes) }))}</p>
              ) : null}
            </div>
          )
        }
      }}
    />
  )
}

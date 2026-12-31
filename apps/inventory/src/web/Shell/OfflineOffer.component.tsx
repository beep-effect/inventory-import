/**
 * The way from the import page to preparing this browser for work without a connection.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"

/**
 * A quiet link where the site offers it to this member, and nothing anywhere else.
 *
 * **Details**
 *
 * It is shown in every browser. The page it opens says which ones can do it, before anything is stored.
 *
 * @category constructors
 */
export function OfflineOffer() {
  const { features } = useAtomValue(sessionView)
  if (!O.exists(features, (site) => O.contains(site.offlineImport, true))) return null
  return (
    <a href="/prepare-offline-import" className="self-start text-sm text-muted-foreground underline underline-offset-4">
      Work without a connection
    </a>
  )
}

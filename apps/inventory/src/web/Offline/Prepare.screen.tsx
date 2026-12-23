/**
 * Explicit device opt-in, shown only by the signed-in local rehearsal.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { Member } from "@inventory/kernel/Member"

import { PrepareAction } from "./PrepareAction.component.tsx"

/**
 * Readiness means the static files installed and a new worker read the saved test write.
 *
 * @category constructors
 */
export function Prepare() {
  const { actor } = useAtomValue(sessionView)
  if (O.isNone(actor)) return null
  const member = Member.key(actor.value)
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start gap-5 px-5 py-10">
      <div>
        <p className="text-sm text-muted-foreground">Local test · Synthetic CSV only</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Prepare this browser for offline import</h1>
      </div>
      <p>
        <strong>
          {actor.value.name} · {actor.value.organizationName}
        </strong>
      </p>
      <p>
        This browser will keep your file, column choices and edits for this organization. This rehearsal never shares
        your work, even after you reconnect. Inventory comparisons are unavailable.
      </p>
      <p>
        Use a private profile. Anyone who controls it can read the stored files. Stay online on a shared terminal. The
        browser cannot learn about lost access while disconnected.
      </p>
      <p>
        Access lasts up to 24 hours and ends sooner if your session expires. After that, sign in online to reopen your
        work. Signing out clears this account’s local files. Keep the original CSV. If the browser clears its data, the
        server has no copy to restore.
      </p>
      <PrepareAction member={member} viewer={actor.value.role === "viewer"} />
      <a className="text-sm text-muted-foreground underline underline-offset-4" href="/">
        Stay online
      </a>
    </section>
  )
}

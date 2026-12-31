/**
 * Explicit device opt-in, shown only by the signed-in local rehearsal.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import { Member } from "@inventory/kernel/Member"

import { Kept, KeptCopy, KeptUnknown } from "./Kept.component.tsx"
import { browserKeeps } from "./Prepare.atoms.ts"
import { PrepareAction } from "./PrepareAction.component.tsx"
import { chooseNote } from "./SharedWords.data.ts"

/**
 * Readiness means the static files installed and a new worker read the saved test write.
 *
 * @category constructors
 */
export function Prepare() {
  const { actor } = useAtomValue(sessionView)
  const kept = AsyncResult.value(useAtomValue(browserKeeps))
  if (O.isNone(actor)) return null
  const member = Member.key(actor.value)
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start gap-5 px-5 py-10">
      <div>
        <p className="text-sm text-muted-foreground">Local test · Any .csv or .xlsx</p>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Prepare this browser for offline import</h1>
      </div>
      <p>
        <strong>
          {actor.value.name} · {actor.value.organizationName}
        </strong>
      </p>
      {O.isSome(kept) ? <Kept {...kept.value} /> : null}
      <p>
        Use a private profile. Anyone who controls it can read the stored files. Stay online on a shared terminal. The
        browser cannot learn about lost access while disconnected.
      </p>
      <p>
        Access lasts up to 24 hours and ends sooner if your session expires. After that, sign in online to reopen your
        work. Signing out clears this account’s local files.{" "}
        {O.isSome(kept) ? <KeptCopy sharing={kept.value.sharing} /> : null} {chooseNote}
      </p>
      {O.isSome(kept) ? <PrepareAction member={member} viewer={actor.value.role === "viewer"} /> : <KeptUnknown />}
      <a className="text-sm text-muted-foreground underline underline-offset-4" href="/">
        Stay online
      </a>
    </section>
  )
}

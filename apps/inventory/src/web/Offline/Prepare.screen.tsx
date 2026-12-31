/**
 * Where a person decides to let this browser keep an import, after reading what stays on the device.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import type * as React from "react"

import { sessionView } from "@inventory/access-web/Session/Session.atoms"
import type { MemberKey } from "@inventory/kernel/Member"
import { Member } from "@inventory/kernel/Member"

import { NotOffered } from "./NotOffered.component.tsx"
import { Offered } from "./Offered.component.tsx"
import { canKeepOffline } from "./Permission.browser.ts"
import { OfflineRefusal } from "./values/OfflineRefusal.value.ts"

const bodyFor = (input: { readonly member: MemberKey; readonly offered: boolean }): React.ReactNode => {
  if (!canKeepOffline()) return <p>{OfflineRefusal.explain(OfflineRefusal.make({ reason: "Browser" }))}</p>
  return input.offered ? <Offered member={input.member} /> : <NotOffered member={input.member} />
}

/**
 * What this browser would keep and the press that prepares it, or why it cannot be prepared.
 *
 * **Details**
 *
 * Nothing is stored before the press. Ready means that the page's files are installed and that a new worker read back
 * what it had saved.
 *
 * @category constructors
 */
export function Prepare() {
  const { actor, features } = useAtomValue(sessionView)
  if (O.isNone(actor)) return null
  return (
    <section className="mx-auto flex max-w-xl flex-col items-start gap-5 px-5 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Prepare this browser for offline import</h1>
      <p>
        <strong>
          {actor.value.name} · {actor.value.organizationName}
        </strong>
      </p>
      {bodyFor({
        member: Member.key(actor.value),
        offered: O.exists(features, (site) => O.contains(site.offlineImport, true))
      })}
      <a className="text-sm text-muted-foreground underline underline-offset-4" href="/">
        Stay online
      </a>
    </section>
  )
}

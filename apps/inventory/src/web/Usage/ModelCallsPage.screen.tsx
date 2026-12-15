/**
 * The admin's page "Model calls today": how many of the organization's forty model calls a UTC day are used and how
 * many are left, live, before a feature falls back to its rules. The one thing a reader must not break: it shows the
 * signed-in member's own organization, and nothing until who is signed in is known.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { actor as signedIn } from "@inventory/access-web/Session/Session.atoms"

import { ModelCalls } from "./ModelCalls.component.tsx"
import { ModelCallsSkeleton } from "./ModelCallsSkeleton.component.tsx"

/**
 * The page for the signed-in member's organization: its skeleton until who is signed in is known.
 *
 * @category constructors
 */
export function ModelCallsPage() {
  const who = useAtomValue(signedIn)
  return who.pipe(
    O.match({
      onNone: () => <ModelCallsSkeleton />,
      onSome: (member) => <ModelCalls member={member} />
    })
  )
}

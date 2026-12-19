/**
 * Each {@link PeopleView} has its own address so history can restore the admin's place.
 *
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/organization/organization.tsx

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"

import { Button } from "@inventory/ui/components/button"

import { peopleLabels } from "./Groups.atoms.ts"
import { PeopleView } from "./values/PeopleView.value.ts"

interface PeopleViewsProps {
  readonly admin: boolean
  readonly current: PeopleView
  readonly onViewChange: ((view: PeopleView) => void) | undefined
}
/** Offer admins the three organization views defined by {@link PeopleView}.
 * @category constructors
 */
export function PeopleViews({ admin, current, onViewChange }: PeopleViewsProps) {
  const say = useAtomValue(peopleLabels)
  if (!admin) return null
  return (
    <nav aria-label={say("Views")} className="mx-4 mb-4 flex flex-wrap gap-1 border-b pb-2 sm:mx-9">
      {A.map(PeopleView.literals, (choice) => (
        <Button
          key={choice}
          variant={choice === current ? "secondary" : "ghost"}
          size="touch"
          aria-current={choice === current ? "page" : false}
          onClick={() => onViewChange?.(choice)}
        >
          {PeopleView.match(choice, {
            people: () => say("People"),
            teams: () => say("Teams"),
            roles: () => say("Roles")
          })}
        </Button>
      ))}
    </nav>
  )
}

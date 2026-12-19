/**
 * The permission, the two choices and their outcome.
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"

import { Button } from "@inventory/ui/components/button"

import { grantLabels, grantLocked } from "./Grant.atoms.ts"
import * as GrantState from "./Grant.state.ts"

type GrantDecisionProps = {
  readonly client: { readonly id: string; readonly name: O.Option<string> }
  readonly state: GrantState.State
  readonly device: boolean
  readonly onChoose: (accept: boolean) => void
}

/** Only offer the grant after the public client has been read. The choices appear in the Review and Refused cases
 * of {@link GrantState.State}. Both choices stay disabled while {@link grantLocked} is true.
 * @category constructors
 */
export function GrantDecision({ client, state, device, onChoose }: GrantDecisionProps) {
  const say = useAtomValue(grantLabels)
  const locked = useAtomValue(grantLocked)
  const actions = (
    <div className="flex flex-wrap justify-end gap-2">
      <Button type="button" size="touch" variant="outline" disabled={locked} onClick={() => onChoose(false)}>
        {say("Deny")}
      </Button>
      <Button type="button" size="touch" disabled={locked} onClick={() => onChoose(true)}>
        {say(device ? "Approve" : "Allow")}
      </Button>
    </div>
  )
  return (
    <>
      <div>
        <p className="font-semibold">
          {O.match(client.name, {
            onNone: () => <code dir="ltr">{client.id}</code>,
            onSome: (name) => <bdi>{name}</bdi>
          })}
        </p>
        <p>{say("Request")}</p>
      </div>
      {device ? null : <p className="text-sm text-muted-foreground">{say("Revoke")}</p>}
      {GrantState.State.match(state, {
        Waiting: () => <p role="status">{say("Loading")}</p>,
        Review: () => actions,
        Saving: () => <p role="status">{say("Saving")}</p>,
        Refused: () => (
          <>
            <p role="alert">{say("Unsaved")}</p>
            {actions}
          </>
        ),
        Finished: ({ accept }) => <p role="status">{say(device ? (accept ? "Approved" : "Denied") : "Return")}</p>
      })}
    </>
  )
}

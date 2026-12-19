/**
 * Review a signed OAuth request before granting permission to read inventory.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/oauth-provider/oauth-consent.tsx

import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"

import { consentGrant, consentReview, consentTitle } from "./Consent.atoms.ts"
import { grantLabels } from "./Grant.atoms.ts"
import * as GrantState from "./Grant.state.ts"
import { GrantDecision } from "./GrantDecision.component.tsx"
import { GrantFrame } from "./GrantFrame.component.tsx"

/** Allow or deny the application named on this address. {@link consentReview} loads the request and {@link consentGrant} records the choice.
 * @category constructors
 */
export function Consent() {
  const title = useAtomValue(consentTitle)
  const say = useAtomValue(grantLabels)
  const review = useAtomValue(consentReview)
  const retry = useAtomRefresh(consentReview)
  const state = useAtomValue(consentGrant.state)
  const choose = useAtomSet(consentGrant.choose)
  return (
    <GrantFrame title={title} busy={GrantState.State.isAnyOf(["Saving", "Finished"])(state)}>
      {AsyncResult.matchWithWaiting(review, {
        onWaiting: () => <p role="status">{say("Loading")}</p>,
        onDefect: () => <p role="alert">{say("LoadFailed")}</p>,
        onError: () => (
          <>
            <p role="alert">{say("LoadFailed")}</p>
            <Button size="touch" type="button" onClick={retry}>
              {say("Retry")}
            </Button>
          </>
        ),
        onSuccess: ({ value }) =>
          O.isSome(value) ? (
            <GrantDecision client={value.value.client} state={state} device={false} onChoose={choose} />
          ) : (
            <p role="alert">{say("Missing")}</p>
          )
      })}
    </GrantFrame>
  )
}

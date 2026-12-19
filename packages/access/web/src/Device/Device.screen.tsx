/**
 * Confirm the account before claiming a device code. A failed lookup leaves the {@link DeviceCode} form available
 * in {@link GrantFrame}.
 * @packageDocumentation
 */

// better-auth-ui source https://github.com/better-auth-ui/better-auth-ui/blob/11c508bc31d618060e5ee8108fdbceeab3a3b50b/examples/start-shadcn-example/src/components/auth/device-authorization/device-authorization.tsx

import { useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import { Button } from "@inventory/ui/components/button"

import { grantLabels, grantLocked } from "../Consent/Grant.atoms.ts"
import * as GrantState from "../Consent/Grant.state.ts"
import { GrantDecision } from "../Consent/GrantDecision.component.tsx"
import { GrantFrame } from "../Consent/GrantFrame.component.tsx"
import { deviceGrant, deviceReview, deviceTitle, submitDevice } from "./Device.atoms.ts"
import { DeviceCode } from "./DeviceCode.component.tsx"

/** Check a code with {@link DeviceCode}, then approve or deny the device with {@link GrantDecision}.
 * @category constructors
 */
export function Device() {
  const title = useAtomValue(deviceTitle)
  const say = useAtomValue(grantLabels)
  const submit = useAtomSet(submitDevice)
  const review = useAtomValue(deviceReview)
  const state = useAtomValue(deviceGrant.state)
  const choose = useAtomSet(deviceGrant.choose)
  const locked = useAtomValue(grantLocked)
  const busy = review.waiting || GrantState.State.isAnyOf(["Saving", "Finished"])(state)
  const found = AsyncResult.value(review).pipe(O.flatten)
  if (O.isNone(found))
    return (
      <GrantFrame title={title} busy={busy}>
        <DeviceCode busy={busy} failed={AsyncResult.isFailure(review)} />
      </GrantFrame>
    )
  return (
    <GrantFrame title={title} busy={busy}>
      <GrantDecision client={found.value.client} state={state} device onChoose={choose} />
      {busy ? null : (
        <Button type="button" variant="outline" size="touch" disabled={locked} onClick={() => submit(O.none())}>
          {say("Another")}
        </Button>
      )}
    </GrantFrame>
  )
}

/**
 * {@link DomainProof} shows the TXT record for the installed SSO plugin's default verification prefix.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomValue } from "@effect/atom-react"
import * as Redacted from "effect/Redacted"

import type { OrganizationConnection } from "@beep/better-auth/Client"

import { readerWording } from "@inventory/client/Reader.atoms"
import { Button } from "@inventory/ui/components/button"

import { AuthenticatorCopy } from "../Session/AuthenticatorCopy.component.tsx"
import * as DomainProofState from "./DomainProof.state.ts"
import { proofOf } from "./Organization.atoms.ts"
import { organizationBook } from "./Organization.catalog.ts"

interface DomainProofProps {
  readonly connection: OrganizationConnection
  readonly busy: boolean
}

/** Copy each DNS field separately with {@link AuthenticatorCopy} and retry the check through {@link proofOf}
 * without registering again.
 * @category constructors
 */
export function DomainProof({ connection, busy }: DomainProofProps) {
  const { domain, providerId, domainVerified } = connection
  const [state, tell] = useAtom(proofOf(providerId))
  const say = useAtomValue(readerWording).say(organizationBook)
  const request = () => tell(DomainProofState.Message.cases.Request.make({}))
  if (domainVerified || DomainProofState.State.guards.Verified(state)) return <p role="status">{say("Verified")}</p>
  if (DomainProofState.State.isAnyOf(["Pending", "Asking", "Missing"])(state))
    return <RequestRecord state={state} busy={busy} request={request} />
  const host = `_better-auth-token-${providerId}.${domain}`
  const checking = DomainProofState.State.guards.Checking(state)
  return (
    <div className="grid gap-3">
      <p className="text-sm">{say("Dns")}</p>
      <div className="grid gap-1">
        <p className="font-medium">{say("Host")}</p>
        <code className="wrap-anywhere select-all">{host}</code>
        <AuthenticatorCopy secret={Redacted.make(host)} label={say("CopyHost")} />
      </div>
      <div className="grid gap-1">
        <p className="font-medium">{say("Value")}</p>
        <code className="wrap-anywhere select-all">{Redacted.value(state.token)}</code>
        <AuthenticatorCopy secret={state.token} label={say("CopyValue")} />
      </div>
      <div className="flex flex-wrap gap-2">
        <Button
          size="touch"
          variant="outline"
          disabled={busy || checking}
          onClick={() => tell(DomainProofState.Message.cases.Verify.make({}))}
        >
          {say(checking ? "Checking" : "Verify")}
        </Button>
        {DomainProofState.State.guards.Failed(state) ? (
          <>
            {" "}
            <p role="alert" className="w-full text-destructive">
              {say("Failed")}
            </p>
            <Button size="touch" variant="outline" disabled={busy} onClick={request}>
              {say("Refresh")}
            </Button>
          </>
        ) : null}
      </div>
    </div>
  )
}

function RequestRecord({
  state,
  busy,
  request
}: {
  readonly state: DomainProofState.State
  readonly busy: boolean
  readonly request: () => void
}) {
  const say = useAtomValue(readerWording).say(organizationBook)
  const waiting = DomainProofState.State.guards.Asking(state)
  return (
    <div className="grid justify-items-start gap-2">
      {DomainProofState.State.guards.Missing(state) ? (
        <p role="alert" className="text-destructive">
          {say("Missing")}
        </p>
      ) : null}
      <Button size="touch" variant="outline" disabled={busy || waiting} onClick={request}>
        {say(waiting ? "Asking" : "Show")}
      </Button>
    </div>
  )
}

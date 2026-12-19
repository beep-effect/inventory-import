/**
 * {@link settingsOf} groups settings by organization and {@link proofOf} tracks DNS checks by provider.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Redacted from "effect/Redacted"
import * as Atom from "effect/reactivity/Atom"

import type { OrganizationRegistration } from "@beep/better-auth/Client"
import { organizationClient } from "@beep/better-auth/Client"
import { perKey } from "@beep/browser/PerKey"

import { refreshSession } from "../Session/Session.atoms.ts"
import * as DomainProofState from "./DomainProof.state.ts"

/** Rename the organization and list or register connections through {@link organizationClient}.
 * Refresh the shell's membership through {@link refreshSession} after rename and the connections after registration.
 * @category constants
 */
export const settingsOf = perKey((organizationId: string) => {
  const rename = Atom.fn((name: string, get) =>
    organizationClient
      .rename({ organizationId, name })
      .pipe(Effect.tap(() => Effect.sync(() => get.set(refreshSession, undefined))))
  )
  const connections = Atom.make(organizationClient.list(organizationId))
  const providerId = Atom.make("")
  const completed = Atom.make(0)
  const register = Atom.fn((registration: OrganizationRegistration, get) =>
    organizationClient.register({ organizationId, registration }).pipe(
      Effect.tap(() =>
        Effect.sync(() => {
          get.refresh(connections)
          get.set(providerId, "")
          get.set(completed, get(completed) + 1)
        })
      ),
      Effect.ensuring(Effect.sync(() => Redacted.wipeUnsafe(registration.clientSecret)))
    )
  )
  return { rename, connections, providerId, register, completed }
})

const answers = DomainProofState.Message.cases

/** Hold each provider's {@link DomainProofState.State} and accept a {@link DomainProofState.Message}.
 * Run the DNS requests chosen by {@link DomainProofState.update} through {@link organizationClient}.
 * @category constants
 */
export const proofOf = perKey((providerId: string) => {
  const held = Atom.make(DomainProofState.initial)
  const run = Atom.fn((intent: DomainProofState.Intent, get) =>
    DomainProofState.Intent.match(intent, {
      Request: () => organizationClient.proof(providerId).pipe(Effect.map((token) => answers.Received.make({ token }))),
      Verify: () => organizationClient.verify(providerId).pipe(Effect.as(answers.Verified.make({})))
    }).pipe(
      Effect.orElseSucceed(() => answers.Failed.make({})),
      Effect.tap((message) => Effect.sync(() => get.set(held, DomainProofState.update(get(held), message).state)))
    )
  ).pipe(Atom.keepAlive)
  const state: Atom.Writable<DomainProofState.State, DomainProofState.Message> = Atom.writable(
    (get) => {
      get(run)
      return get(held)
    },
    (ctx, message) => {
      const next = DomainProofState.update(ctx.get(held), message)
      ctx.set(held, next.state)
      for (const intent of next.intents) ctx.set(run, intent)
    }
  )
  return state
})

/**
 * The action for a signed-in account to create its first organization.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"

import { betterAuthClient } from "@beep/better-auth/Client"
import { BetterAuthRefused, NewOrganization } from "@beep/better-auth/ClientSchema"

import { withPageContext } from "../Access/PageContext.runtime.ts"
import { organizationSlug } from "./organizationSlug.ts"

const createFirstOrganization = Effect.fn("SignIn.createOrganization")(function* (sent: {
  readonly name: string
  readonly onCreated: () => void
}): Effect.fn.Return<void, BetterAuthRefused> {
  const slug = yield* organizationSlug(sent.name)
  yield* betterAuthClient.createOrganization(NewOrganization.make({ name: sent.name, slug }))
  yield* Effect.sync(sent.onCreated)
})

/** Creates the organization, then asks the shell to follow the new session. */
export const createOrganization = Atom.fn((sent: Parameters<typeof createFirstOrganization>[0]) =>
  withPageContext(createFirstOrganization(sent))
)

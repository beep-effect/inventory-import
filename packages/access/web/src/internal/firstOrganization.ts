/**
 * The action for a signed-in account to create its first organization.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as Atom from "effect/reactivity/Atom"

import { betterAuthClient } from "@beep/better-auth/Client"
import { NewOrganization } from "@beep/better-auth/ClientSchema"

import { organizationSlug } from "./organizationSlug.ts"
import { withPageContext } from "./pageContext.ts"

/** Creates the organization, then asks the shell to follow the new session. */
export const createOrganization = Atom.fn((sent: { readonly name: string; readonly onCreated: () => void }) =>
  organizationSlug(sent.name).pipe(
    Effect.flatMap((slug) => betterAuthClient.createOrganization(NewOrganization.make({ name: sent.name, slug }))),
    Effect.tap(() => Effect.sync(sent.onCreated)),
    withPageContext
  )
)

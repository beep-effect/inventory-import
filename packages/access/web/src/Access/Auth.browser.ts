/**
 * Better Auth's browser client as the access screens ask it: the driver's, with a client that could not be fetched
 * failing as the app's `ChunkNotLoaded`, which every screen says as a newer version with Reload (`newerVersion`). The
 * one thing a reader must not break: the client is still fetched only when first asked (or preloaded), never as this
 * module loads, so the sign-in page's first download does not carry it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"

import { ChallengeResponse } from "@beep/better-auth/ChallengeResponse"
import type { BetterAuthClient } from "@beep/better-auth/Client"
import { betterAuthClient } from "@beep/better-auth/Client"
import type { BetterAuthClientNotLoaded, BetterAuthRefused } from "@beep/better-auth/ClientSchema"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { takeChallenge } from "../SignIn/Turnstile.browser.ts"

/** A step of the driver's client, failing with `ChunkNotLoaded` where its client could not be fetched. */
const asChunk = <A>(
  step: Effect.Effect<A, BetterAuthRefused | BetterAuthClientNotLoaded>
): Effect.Effect<A, BetterAuthRefused | ChunkNotLoaded> =>
  Effect.catchTag(step, "BetterAuthClientNotLoaded", ({ cause }) => Effect.fail(ChunkNotLoaded.make({ cause })))

const protectedRequest = <A>(step: Effect.Effect<A, BetterAuthRefused | BetterAuthClientNotLoaded>) =>
  Effect.flatMap(takeChallenge, (token) => asChunk(step).pipe(Effect.provideService(ChallengeResponse, token)))

/** The page's Better Auth client, for the access screens. */
export const auth: BetterAuthClient<ChunkNotLoaded> = {
  preload: betterAuthClient.preload,
  signIn: flow(betterAuthClient.signIn, protectedRequest),
  requestCode: flow(betterAuthClient.requestCode, protectedRequest),
  redeemCode: flow(betterAuthClient.redeemCode, protectedRequest),
  signUp: flow(betterAuthClient.signUp, protectedRequest),
  signOut: asChunk(betterAuthClient.signOut),
  createOrganization: flow(betterAuthClient.createOrganization, asChunk),
  setActiveOrganization: flow(betterAuthClient.setActiveOrganization, asChunk)
}

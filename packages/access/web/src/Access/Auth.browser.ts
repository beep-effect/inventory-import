/**
 * Better Auth's browser client as the access screens ask it: the driver's {@link betterAuthClient}, with a client
 * that could not be fetched failing as the app's {@link ChunkNotLoaded}, which every screen says as a newer
 * version with Reload (`newerVersion`). The
 * one thing a reader must not break: the client is still fetched only when first asked (or preloaded), never as this
 * module loads, so the sign-in page's first download does not carry it.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import type * as Redacted from "effect/Redacted"

import type { BetterAuthClient } from "@beep/better-auth/Client"
import { betterAuthClient, signInSocial as startSocial, signInSso as startSso } from "@beep/better-auth/Client"
import type { BetterAuthClientNotLoaded, BetterAuthRefused, SocialProviderName } from "@beep/better-auth/ClientSchema"
import { ChallengeResponse } from "@beep/better-auth/ClientSchema"

import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"

import { takeChallenge } from "../SignIn/Turnstile.browser.ts"

/** A step of the driver's client, failing with {@link ChunkNotLoaded} when the driver reports
 * {@link BetterAuthClientNotLoaded}. */
const asChunk = <A>(
  step: Effect.Effect<A, BetterAuthRefused | BetterAuthClientNotLoaded>
): Effect.Effect<A, BetterAuthRefused | ChunkNotLoaded> =>
  Effect.catchTag(step, "BetterAuthClientNotLoaded", ({ cause }) => Effect.fail(ChunkNotLoaded.make({ cause })))

const protectedRequest = <A>(step: Effect.Effect<A, BetterAuthRefused | BetterAuthClientNotLoaded>) =>
  asChunk(step).pipe(Effect.provideServiceEffect(ChallengeResponse, takeChallenge))

/**
 * Starts Google or Microsoft sign-in with {@link startSocial}, sending the page's challenge from
 * {@link takeChallenge} when the site shows one.
 *
 * @category programs
 */
export const signInSocial = (provider: SocialProviderName) => protectedRequest(startSocial(provider))

/**
 * Starts single sign-on for a work email with {@link startSso}. When the site presents a challenge,
 * {@link takeChallenge} supplies the response before the browser goes to the organization's sign-in page.
 *
 * @category programs
 */
export const signInSso = (email: Redacted.Redacted<string>) => startSso(email).pipe(protectedRequest)

/**
 * The access screens' {@link BetterAuthClient} wraps {@link betterAuthClient} and reports a failed client download
 * as {@link ChunkNotLoaded}.
 *
 * @category constants
 */
export const auth: BetterAuthClient<ChunkNotLoaded> = {
  preload: betterAuthClient.preload,
  signIn: flow(betterAuthClient.signIn, protectedRequest),
  signInUsername: flow(betterAuthClient.signInUsername, protectedRequest),
  verifySecondFactor: flow(betterAuthClient.verifySecondFactor, asChunk),
  currentUsername: asChunk(betterAuthClient.currentUsername),
  claimUsername: flow(betterAuthClient.claimUsername, asChunk),
  requestCode: flow(betterAuthClient.requestCode, protectedRequest),
  redeemCode: flow(betterAuthClient.redeemCode, protectedRequest),
  requestVerification: flow(betterAuthClient.requestVerification, protectedRequest),
  verifyEmail: flow(betterAuthClient.verifyEmail, protectedRequest),
  requestPasswordReset: flow(betterAuthClient.requestPasswordReset, protectedRequest),
  resetPassword: flow(betterAuthClient.resetPassword, protectedRequest),
  requestEmailChange: flow(betterAuthClient.requestEmailChange, protectedRequest),
  changeEmail: flow(betterAuthClient.changeEmail, protectedRequest),
  signUp: flow(betterAuthClient.signUp, protectedRequest),
  signOut: asChunk(betterAuthClient.signOut),
  createOrganization: flow(betterAuthClient.createOrganization, asChunk),
  setActiveOrganization: flow(betterAuthClient.setActiveOrganization, asChunk)
}

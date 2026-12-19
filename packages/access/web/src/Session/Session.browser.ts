/**
 * The session's browser half: the flags kept in storage (whether this browser was signed in, whether the person signed
 * out in this tab, where a session ended), the {@link changedKey} signal to other tabs, leaving the page, and Better Auth's sign-in
 * and sign-out. The rule this file protects: every stored key and every stored text keeps its bytes, since a browser
 * keeps them from one deploy to the next.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"
import * as SecureRandom from "effect/crypto/SecureRandom"

import type { BetterAuthRefused } from "@beep/better-auth/ClientSchema"
import { Credentials, SignInOutcome } from "@beep/better-auth/ClientSchema"
import type { BrowserStorage } from "@beep/browser/Storage"
import { sharedStorage, tabStorage } from "@beep/browser/Storage"
import { withStatics } from "@beep/schema/SchemaUtils"

import { forgetReads } from "@inventory/client/Api.runtime"
import type { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { keyOfMember } from "@inventory/client/Member.rules"
import type { Member } from "@inventory/kernel/Member"
import { MemberKey } from "@inventory/kernel/Member"
import { leaveApp } from "@inventory/ui/Route.browser"

import { auth } from "../Access/Auth.browser.ts"
import { authSentence } from "../Access/AuthWords.rules.ts"
import type { AuthStep } from "../Access/values/AuthStep.value.ts"
import { signInPaths } from "../SignIn/SignInAddress.data.ts"
import { $I } from "../internal/identity.ts"
import { changedKey } from "./Session.data.ts"
import { SessionRefused } from "./values/SessionRefused.value.ts"

const signedInKey = "signed-in"
const signedOutKey = "signed-out-here"

/** A flag kept in storage: the word "yes" while it is set, and no key at all while it is not. */
const StoredFlag = S.Option(S.String).pipe(
  S.decodeTo(
    S.Boolean,
    SchemaTransformation.transform({
      decode: O.contains("yes"),
      encode: (set: boolean): O.Option<string> => (set ? O.some("yes") : O.none())
    })
  ),
  $I.annotate("StoredFlag", { description: "A flag kept in storage: yes while set, no key while not." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)

/**
 * Whether this browser was signed in when it last asked. It decides only what is drawn before the session answer
 * comes (the sign-in page at once, or a placeholder for the app); it grants nothing, and the answer always wins.
 * {@link rememberSignedIn} records the last answer.
 *
 * @category predicates
 */
export const wasSignedIn = (): boolean =>
  sharedStorage.read(signedInKey).pipe(StoredFlag.decodeOption, O.contains(true))

/** Writes the flag when {@link StoredFlag} encodes a value and removes its key otherwise. */
const rememberedFlag =
  ({ storage, key }: { readonly storage: BrowserStorage; readonly key: string }) =>
  (flag: boolean) =>
    StoredFlag.encodeOption(flag).pipe(
      O.flatten,
      O.match({
        onNone: () => storage.remove(key),
        onSome: (text) => storage.write(key, text)
      })
    )

/**
 * Keeps whether someone is signed in so {@link wasSignedIn} can read it on the next page load. Private windows
 * can refuse storage: the placeholder is then drawn until the answer comes. Outside this file, for
 * `Session.runtime.ts` only: the app reads who is signed in through the atoms.
 *
 * @category programs
 */
export const rememberSignedIn = rememberedFlag({ storage: sharedStorage, key: signedInKey })

/**
 * Whether the person signed out in this tab. In development the app's sign-in gate calls
 * {@link signInWithPassword} for the first test account automatically. After a sign-out it skips that call so
 * the person can choose another account on the sign-in page.
 *
 * @category predicates
 */
export const signedOutHere = (): boolean =>
  tabStorage.read(signedOutKey).pipe(StoredFlag.decodeOption, O.contains(true))

// Without storage a sign-out in development is followed by the first test account again: nothing is lost.
const rememberSignedOut = rememberedFlag({ storage: tabStorage, key: signedOutKey })

/**
 * Writes a fresh value under {@link changedKey} to tell the other tabs of this browser that who is signed in
 * may have changed. Outside this file, for `Session.atoms.ts` only.
 *
 * @category programs
 */
export const sayChanged = (): void => {
  // Storage refused: the other tabs ask again when they are next shown.
  sharedStorage.write(changedKey, SecureRandom.uuidV4Unsafe())
}

const endedKey = "session-ended"

/** The two lines kept when a session ends: whose it was (none before joining an organization), and where they were. */
const EndedSession = S.String.pipe(
  S.decodeTo(
    S.Struct({
      of: S.Option(MemberKey).pipe(
        S.annotateKey({ description: "The previous member's key; none before joining an organization" })
      ),
      at: S.String.pipe(S.annotateKey({ description: "The address of the page that was left" }))
    }),
    SchemaTransformation.transform({
      decode: (text) => {
        const parts = Str.split(text, "\n")
        return {
          of: O.filter(A.get(parts, 0), Str.isNonEmpty),
          at: O.match(A.get(parts, 1), { onNone: () => "", onSome: identity })
        }
      },
      encode: ({ of, at }) => `${O.getOrElse(of, () => "")}\n${at}`
    })
  ),
  $I.annotate("EndedSession", { description: "The two lines kept when a session ends." }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    encodeOption: S.encodeOption(schema)
  }))
)
const ReturnPath = S.String.check(S.isPattern(/^\/(?!\/)/)).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * Records a session ending in this tab so {@link sessionEnded} can tell the sign-in page to say so and
 * {@link takeEnded} can return the address to that member alone. Two lines: the member, and the address.
 * Before storing the address, it calls {@link sayChanged} to notify other tabs that the session may have changed.
 * Outside this file, for `Session.atoms.ts` only.
 *
 * @category programs
 */
export const rememberEnded = (who: O.Option<Member>) => {
  sayChanged()
  // Without storage the sign-in page says nothing, and signing in again lands on the first screen. Where the page has
  // no address to read (no window), nothing is kept either.
  O.liftThrowable(() => `${window.location.pathname}${window.location.search}`)().pipe(
    O.flatMap((at) => EndedSession.encodeOption({ of: keyOfMember(who), at })),
    O.map((stored) => tabStorage.write(endedKey, stored))
  )
}

/** Whether this tab still holds the session ending recorded by {@link rememberEnded} and cleared by
 * {@link takeEnded}.
 *
 * @category predicates
 */
export const sessionEnded = (): boolean => O.isSome(tabStorage.read(endedKey))

/**
 * Takes the address {@link rememberEnded} kept for `who` in this tab, once only. Anybody else gets none and
 * lands on the first screen. Outside this file, for `Session.runtime.ts` only.
 *
 * @category programs
 */
export const takeEnded = (who: O.Option<Member>): O.Option<string> => {
  const kept = tabStorage.read(endedKey)
  // Where the browser refuses to forget it, it is not taken: nothing is said, and the first screen is the landing.
  if (O.isNone(tabStorage.remove(endedKey))) return O.none()
  return kept.pipe(
    O.flatMap(EndedSession.decodeOption),
    // Kept for a member, and that member is `who`: an ending kept for nobody leads nowhere, whoever signs in.
    O.filter(({ of }) =>
      who.pipe(
        keyOfMember,
        O.exists((mine) => O.contains(of, mine))
      )
    ),
    O.flatMap(({ at }) => ReturnPath.decodeOption(at))
  )
}

const leaveFor = (path: string): void => {
  forgetReads()
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) window.location.reload()
  })
  leaveApp(path)
}

/**
 * Leaves this page for a fresh one, on purpose: nothing asks first, the previous person's reads leave memory,
 * and a browser that brings the page back as it was (its back button) loads it again instead. Outside this
 * file, for `Session.atoms.ts` only: the app leaves the page through {@link signOut}, {@link signOutAfter},
 * {@link signInAs} or the atoms.
 *
 * @category programs
 */
export const leavePage = (): void => leaveFor("/")

// A pending challenge is signed out. Do not start another automatic development sign-in on the verifier.
const leaveForChallenge = () => {
  rememberSignedIn(false)
  rememberSignedOut(true)
  leaveFor(signInPaths.SecondFactor)
}

/**
 * Clear the sign-in flag with {@link rememberSignedIn}, mark this tab signed out, notify other tabs
 * with {@link sayChanged} and leave through {@link leavePage}.
 */
const leaveSignedOut = (): void => {
  sharedStorage.remove("reader-language")
  rememberSignedIn(false)
  rememberSignedOut(true)
  sayChanged()
  leavePage()
}

/** For a menu action, turn a {@link BetterAuthRefused} into a {@link SessionRefused} using {@link authSentence}. */
const refusedAs =
  (step: AuthStep) =>
  (refused: BetterAuthRefused): SessionRefused =>
    SessionRefused.make({ reason: authSentence({ refused, step }) })

/**
 * Signs in as another account (a test account, from the person's menu): out of this one, into that one, then a
 * full reload, so nothing the previous person saw stays in memory. A sign-out Better Auth refused does not
 * stop it: the sign-in that follows replaces the session either way. When the sign-out went through and the
 * sign-in is refused, the page returns to sign-in and the other tabs refresh their sessions. If both requests
 * fail, the original account remains signed in and the caller displays the reason from {@link SessionRefused}.
 * If the client fails to load, {@link ChunkNotLoaded} leaves the session unchanged.
 *
 * **Details**
 *
 * decision: 2026-12-03-a-failed-sign-in-as-lands-on-a-plain-sign-in-page
 *
 * @category programs
 */
export const signInAs = Effect.fn("Session.signInAs")(function* (
  account: Pick<Credentials, "email" | "password"> & { readonly forgetProgress: Effect.Effect<void> }
): Effect.fn.Return<void, SessionRefused | ChunkNotLoaded> {
  const signedOut = yield* auth.signOut.pipe(
    Effect.as(true),
    Effect.catchTag("BetterAuthRefused", () =>
      Effect.logWarning("Signing out before signing in as another account was refused").pipe(
        Effect.annotateLogs("error.type", "BetterAuthRefused"),
        Effect.as(false)
      )
    )
  )
  yield* auth.signIn(Credentials.make({ email: account.email, password: account.password })).pipe(
    Effect.catchTag("BetterAuthRefused", flow(refusedAs("SignInAs"), Effect.fail)),
    Effect.matchEffect({
      onSuccess: (outcome) =>
        SignInOutcome.guards.SecondFactorAsked(outcome)
          ? Effect.sync(leaveForChallenge)
          : Effect.andThen(
              account.forgetProgress,
              Effect.sync(() => {
                sharedStorage.remove("reader-language")
                rememberSignedOut(false)
                sayChanged()
                leavePage()
              })
            ),
      onFailure: (failure) =>
        signedOut
          ? Effect.logWarning("Signing in as another account was refused after signing out").pipe(
              Effect.annotateLogs("error.type", failure.name),
              Effect.andThen(account.forgetProgress),
              Effect.andThen(Effect.sync(leaveSignedOut))
            )
          : Effect.fail(failure)
    })
  )
})

/**
 * Signs out, then a full reload: nothing the previous person saw stays in memory for the next one. On refusal,
 * {@link SessionRefused} carries the message {@link authSentence} selects for the code.
 *
 * @category programs
 */
export const signOutAfter = (
  forgetProgress: Effect.Effect<void>
): Effect.Effect<void, SessionRefused | ChunkNotLoaded> =>
  Effect.uninterruptibleMask((restore) =>
    restore(auth.signOut).pipe(
      Effect.catchTag("BetterAuthRefused", flow(refusedAs("SignOut"), Effect.fail)),
      Effect.andThen(forgetProgress),
      Effect.andThen(Effect.sync(leaveSignedOut))
    )
  )

/**
 * Signs out when the caller has no app progress to clear. Use {@link signOutAfter} to clear progress before
 * reloading.
 *
 * @category programs
 */
export const signOut = signOutAfter(Effect.void)

/**
 * Signs in with an email and a password through Better Auth's own sign-in: a real session, the one the sign-in page
 * makes. For the app's development sign-in as the first test account; the page then asks who is signed in again.
 * The page skips automatic sign-in when {@link signedOutHere} returns true.
 * Sign-in propagates {@link BetterAuthRefused} directly. A client load failure raises
 * {@link ChunkNotLoaded}.
 *
 * @category programs
 */
export const signInWithPassword = Effect.fn("Session.signInWithPassword")(function* (
  account: Pick<Credentials, "email" | "password">
): Effect.fn.Return<void, BetterAuthRefused | ChunkNotLoaded> {
  const outcome = yield* auth.signIn(Credentials.make(account))
  if (SignInOutcome.guards.SecondFactorAsked(outcome)) leaveForChallenge()
})

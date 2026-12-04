/**
 * The sign-in page is drawn with the first paint for a browser that was not signed in last time, without waiting for
 * the session answer: Lighthouse on a phone measured mobile Performance at 76 for a sign-in page drawn only once that
 * answer (or its own chunk) had arrived, and at 97 drawn at once. Better Auth's browser client is what stays out of
 * the first page (`import()` in the session controller and the page, @inventory/access-web).
 *
 * IN DEVELOPMENT the app opens signed in: when the dev server's session answer offers test accounts (TEST_ACCOUNTS,
 * on in development, off in production) and nobody is signed in, the first test account signs in on its own, with
 * its password, through Better Auth's own sign-in: a real session, the same one the button on the sign-in page makes.
 * The other test accounts are in the person's menu. After a sign-out in this tab it does not happen again, so the
 * sign-in page can be seen. A production build has no such branch (`import.meta.env.DEV` is a constant false there).
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as S from "effect/Schema"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"

import * as React from "react"

import { LiteralKit } from "@beep/schema/LiteralKit"

import {
  refreshSession,
  reloadStalePage,
  session,
  sessionView,
  stalePage
} from "@inventory/access-web/Session/Session.atoms"
import { sessionEnded, signInWithPassword, signOut, signedOutHere } from "@inventory/access-web/Session/Session.browser"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { CreateOrganization } from "@inventory/access-web/SignIn/CreateOrganization.screen"
import { SignIn } from "@inventory/access-web/SignIn/SignIn.screen"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { memberKey } from "@inventory/client/Member.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { reloadAction } from "@inventory/client/Toast.browser"
import { AccessReason, NotSignedIn } from "@inventory/kernel/AccessError"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { AppShell } from "./AppShell.component.tsx"

import "@/lib/Actor.atoms"

/** The sign-in card's place, in grey, while the session answer is on its way to a browser that was signed in. */
const Waiting = () => <Skeleton className="mx-auto h-80 w-full max-w-sm" aria-label="Loading who you are" />

/**
 * Signs in as the first test account once, in development, when nobody is signed in and nobody signed out here: an
 * atom that does it when read, then asks who is signed in again. "Failed" draws the sign-in page instead, with the
 * test accounts on it; the reason is for whoever is debugging.
 */
/** Signing out from the page that asks for a first organization. A refusal leaves the person where they are. */
const signOutHere = Atom.fn((_: void) => Effect.ignore(signOut, { log: "Warn", message: "Signing out was refused" }))

/** Where the development sign-in as the first test account stands. */
const DevelopmentSignIn = LiteralKit(["Idle", "Failed", "SigningIn"]).annotate({
  description: "The development sign-in: not wanted or ended, failed, or on its way"
})

const developmentSignIn = Atom.make((get) => {
  const view = get(sessionView)
  // The first test account the answer offers, with the password they share.
  const first = O.flatMap(
    O.flatMap(view.features, (features) => features.testAccounts),
    (offer) => O.map(A.head(offer.accounts), (account) => ({ email: account.email, password: offer.password }))
  )
  if (!import.meta.env.DEV || !SessionView.guards.SignedOut(view) || O.isNone(first)) {
    return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  }
  if (signedOutHere()) return Effect.succeed(DevelopmentSignIn.Enum.Idle)
  const { email, password } = first.value
  return signInWithPassword({ email, password: Redacted.make(password) }).pipe(
    Effect.andThen(Effect.sync(() => get.set(refreshSession, undefined))),
    Effect.as(DevelopmentSignIn.Enum.Idle),
    Effect.catch((failure) =>
      Effect.logError("Signing in as the first test account failed").pipe(
        Effect.annotateLogs("error.type", failure.name),
        Effect.as(DevelopmentSignIn.Enum.Failed)
      )
    )
  )
})

/** Said above the sign-in form when the page before this one was left because its member's session had ended. */
const Ended = () => (
  <Alert className="mx-auto mb-6 max-w-sm">
    <AlertTitle>You were signed out</AlertTitle>
    <AlertDescription>
      Sign in again to go on where you were. Decisions that were not saved yet are kept in this browser, for you.
    </AlertDescription>
  </Alert>
)

/**
 * The words of a stale page, said once per change: the refusal the server would give its next request, in `sayError`'s
 * words (decision "NotSignedIn keeps its tag and gains a cause").
 */
const staleWords = Atom.map(
  stalePage,
  O.map(({ cause }) =>
    sayError(NotSignedIn.make({ detail: AccessReason.cases.AnotherMember.make({}), cause }), { fields: {} })
  )
)

/**
 * Said over a page that is no longer its member's (the browser's session became somebody else's, or ended), with the
 * one way on: Reload. The page under it stays as it was and sends nothing as whoever is signed in now.
 */
export function StalePage() {
  const stale = useAtomValue(staleWords)
  const reload = useAtomSet(reloadStalePage)
  return O.match(stale, {
    onNone: () => null,
    onSome: (said) => (
      <div className="pointer-events-none fixed inset-x-0 top-4 z-50 flex justify-center px-4">
        <Alert aria-live="assertive" className="pointer-events-auto max-w-md">
          <AlertTitle>{said.title}</AlertTitle>
          <AlertDescription>
            <p>{said.sentence}</p>
            <Button variant="outline" size="sm" onClick={() => reload()}>
              {reloadAction.label}
            </Button>
          </AlertDescription>
        </Alert>
      </div>
    )
  })
}

/**
 * Shows its children only to a signed-in member of an organization. Anyone else gets the sign-in screen, or the
 * screen that creates their first organization. The server enforces the same rule on every request. Once drawn, they
 * stay drawn while the session is asked again, and are drawn anew, with nothing typed or open in them, for another
 * organization the person switches to.
 */
export function SignedIn(props: { readonly title: string; readonly children: React.ReactNode }) {
  const view = useAtomValue(sessionView)
  const { error, features, probablySignedOut } = view
  const retry = useAtomRefresh(session)
  const refresh = useAtomSet(refreshSession)
  const leave = useAtomSet(signOutHere)
  const signingIn = useAtomValue(developmentSignIn)
  const drawnFor = useAtomValue(memberKey)
  // On its way while the sign-in runs; "Idle" or "Failed" once it has ended or was not wanted.
  const development =
    AsyncResult.isSuccess(signingIn) && !signingIn.waiting ? signingIn.value : DevelopmentSignIn.Enum.SigningIn
  // Drawn anew for each member: keyed by the member's key, and by an empty key while the page has none yet.
  if (SessionView.guards.Ready(view))
    return O.match(drawnFor, {
      onNone: () => <React.Fragment key="">{props.children}</React.Fragment>,
      onSome: (key) => <React.Fragment key={key}>{props.children}</React.Fragment>
    })
  // Until the answer comes, `features` is none: the test accounts appear with it. A good sign-in asks who is signed in
  // again itself (`refreshSession`, set by the sign-in forms), which this component keeps mounted.
  const signInPage = () => (
    <>
      {sessionEnded() ? <Ended /> : null}
      <SignIn features={features} />
    </>
  )
  return (
    <AppShell title={props.title}>
      {O.isSome(error) ? (
        <Alert variant="destructive" className="mx-auto max-w-sm">
          {/* A piece of the page's code that did not load says so ("A newer version is out"), not that it failed. */}
          <AlertTitle>
            {S.is(ChunkNotLoaded)(error.value) ? sayError(error.value, { fields: {} }).title : "Could not open the app"}
          </AlertTitle>
          <AlertDescription>
            <p>
              {sayError(error.value, { fields: {} }).sentence}
              <ReferenceLine reference={sayError(error.value, { fields: {} }).reference} />
            </p>
            <div className="flex gap-2">
              {/* A piece of the page's code that did not load comes back only with a reload: asking again cannot. */}
              {S.is(ChunkNotLoaded)(error.value) ? (
                <Button variant="outline" size="sm" onClick={reloadAction.onClick}>
                  {reloadAction.label}
                </Button>
              ) : (
                <Button variant="outline" size="sm" onClick={retry}>
                  Try again
                </Button>
              )}
            </div>
          </AlertDescription>
        </Alert>
      ) : DevelopmentSignIn.is.SigningIn(development) ? (
        <Waiting />
      ) : (
        SessionView.match(view, {
          SignedOut: signInPage,
          // In development the first test account is about to sign in: the placeholder, not a form that vanishes.
          Loading: () => (probablySignedOut && !(import.meta.env.DEV && !signedOutHere()) ? signInPage() : <Waiting />),
          NoOrganization: () => <CreateOrganization onCreated={() => refresh()} onSignOut={() => leave()} />,
          Ready: () => <Waiting />
        })
      )}
    </AppShell>
  )
}

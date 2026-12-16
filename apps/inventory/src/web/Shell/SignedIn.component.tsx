/**
 * The sign-in page is drawn with the first paint for a browser that was not signed in last time, without waiting for
 * the session answer: Lighthouse on a phone measured mobile Performance at 76 for a sign-in page drawn only once that
 * answer (or its own chunk) had arrived, and at 97 drawn at once. Better Auth's browser client is what stays out of
 * the first page (`import()` in the session controller and the sign-in page).
 *
 * **Details**
 *
 * In development the app opens signed in: when the dev server's session answer offers test accounts (TEST_ACCOUNTS,
 * on in development, off in production) and nobody is signed in, the first test account signs in on its own, with
 * its password, through Better Auth's own sign-in: a real session, the same one the button on the sign-in page makes.
 * The other test accounts are in the person's menu. After a sign-out in this tab it does not happen again, so the
 * sign-in page can be seen. A production build has no such branch (`import.meta.env.DEV` is a constant false there).
 *
 * @packageDocumentation
 */

import { useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import type { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { authenticatorOpen } from "@inventory/access-web/Session/Authenticator.atoms"
import { AuthenticatorDialog } from "@inventory/access-web/Session/Authenticator.component"
import { ContinueAsAccount } from "@inventory/access-web/Session/ContinueAsAccount.component"
import { refreshSession, session, sessionView } from "@inventory/access-web/Session/Session.atoms"
import { sessionEnded, signedOutHere } from "@inventory/access-web/Session/Session.browser"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { CreateOrganization } from "@inventory/access-web/SignIn/CreateOrganization.screen"
import { SignIn } from "@inventory/access-web/SignIn/SignIn.screen"
import { WaitForOrganization } from "@inventory/access-web/SignIn/WaitForOrganization.component"
import { ChunkNotLoaded } from "@inventory/client/Chunk.browser"
import { memberKey } from "@inventory/client/Member.atoms"
import { sayError } from "@inventory/client/SayError.rules"
import { reloadAction } from "@inventory/client/Toast.browser"
import { ReferenceLine } from "@inventory/ui/ReferenceLine.component"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Button } from "@inventory/ui/components/button"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { AppShell } from "./AppShell.component.tsx"
import { developmentSignIn, signOutHere } from "./Shell.atoms.ts"
import { SignOutConfirmation } from "./SignOutConfirmation.component.tsx"
import { DevelopmentSignIn } from "./values/DevelopmentSignIn.value.ts"

import "@/Runtime/Session.runtime"

/** The sign-in card's place, in grey, while the session answer is on its way to a browser that was signed in. */
const Waiting = () => <Skeleton className="mx-auto h-80 w-full max-w-sm" aria-label="Loading who you are" />

/** Said above the sign-in form when the page before this one was left because its member's session had ended. */
const Ended = () => (
  <Alert className="mx-auto mb-6 max-w-sm">
    <AlertTitle>You were signed out</AlertTitle>
    <AlertDescription>
      Sign in again to go on where you were. Decisions that were not saved yet are kept in this browser, for you.
    </AlertDescription>
  </Alert>
)

/** Where the development sign-in is: on its way while it runs; "Idle" or "Failed" once it has ended or was not wanted. */
const developmentState = (signingIn: AsyncResult.AsyncResult<DevelopmentSignIn, unknown>): DevelopmentSignIn =>
  AsyncResult.isSuccess(signingIn) && !signingIn.waiting ? signingIn.value : DevelopmentSignIn.Enum.SigningIn

/** Why the app could not open, and how to ask again. */
type SignedInFailedProps = { readonly error: unknown; readonly retry: () => void }

/** Why the app could not open, in the person's words, with the one way back that can work. */
function SignedInFailed({ error, retry }: SignedInFailedProps) {
  return (
    <Alert variant="destructive" className="mx-auto max-w-sm">
      {/* A piece of the page's code that did not load says so ("A newer version is out"), not that it failed. */}
      <AlertTitle>
        {ChunkNotLoaded.is(error) ? sayError(error, { fields: {} }).title : "Could not open the app"}
      </AlertTitle>
      <AlertDescription>
        <p>
          {sayError(error, { fields: {} }).sentence}
          <ReferenceLine reference={sayError(error, { fields: {} }).reference} />
        </p>
        <div className="flex gap-2">
          {/* A piece of the page's code that did not load comes back only with a reload: asking again cannot. */}
          {ChunkNotLoaded.is(error) ? (
            <Button variant="outline" size="sm" onClick={reloadAction.onAction}>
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
  )
}

/** Authenticator settings and operator recovery for a signed-in account with no organization. */
function NoOrganizationAuthenticator({ features }: { readonly features: O.Option<SignInFeatures> }) {
  const openAuthenticator = useAtomSet(authenticatorOpen)
  return (
    <div className="mx-auto mt-4 flex w-full max-w-sm justify-center">
      <Button type="button" variant="outline" onClick={() => openAuthenticator(true)}>
        Authenticator app
      </Button>
      <AuthenticatorDialog features={features} />
    </div>
  )
}

/**
 * The page title and content to show after sign-in.
 *
 * @category models
 */
export type SignedInProps = { readonly title: string; readonly children: React.ReactNode }

/**
 * Shows its children only to a signed-in member of an organization. Anyone else gets the sign-in screen, or the
 * screen that creates their first organization. The server enforces the same rule on every request. Once drawn, they
 * stay drawn while the session is asked again, and are drawn anew, with nothing typed or open in them, for another
 * organization the person switches to.
 *
 * @category constructors
 */
export function SignedIn(props: SignedInProps) {
  const view = useAtomValue(sessionView)
  const { error, features, probablySignedOut } = view
  const retry = useAtomRefresh(session)
  const refresh = useAtomSet(refreshSession)
  const leave = useAtomSet(signOutHere)
  const signingIn = useAtomValue(developmentSignIn)
  const drawnFor = useAtomValue(memberKey)
  const development = developmentState(signingIn)
  // Drawn anew for each member: keyed by the member's key, and by an empty key while the page has none yet.
  if (SessionView.guards.Ready(view))
    return O.match(drawnFor, {
      onNone: () => (
        <React.Fragment key="">
          {props.children}
          <SignOutConfirmation />
        </React.Fragment>
      ),
      onSome: (key) => (
        <React.Fragment key={key}>
          {props.children}
          <SignOutConfirmation />
        </React.Fragment>
      )
    })
  // Until the answer comes, `features` is none: the test accounts appear with it. A good sign-in asks who is signed in
  // again itself (`refreshSession`, set by the sign-in forms), which this component keeps mounted.
  const signInPage = () => (
    <>
      {sessionEnded() ? <Ended /> : null}
      <ContinueAsAccount />
      <SignIn features={features} />
    </>
  )
  return (
    <AppShell title={props.title}>
      <SignOutConfirmation />
      {O.isSome(error) ? (
        <SignedInFailed error={error.value} retry={retry} />
      ) : DevelopmentSignIn.is.SigningIn(development) ? (
        <Waiting />
      ) : (
        SessionView.match(view, {
          SignedOut: signInPage,
          // In development the first test account is about to sign in: the placeholder, not a form that vanishes.
          Loading: () => (probablySignedOut && !(import.meta.env.DEV && !signedOutHere()) ? signInPage() : <Waiting />),
          NoOrganization: ({ email }) => (
            <>
              {O.exists(features, (site) => site.canCreateOrganization) ? (
                <CreateOrganization onCreated={() => refresh()} onSignOut={() => leave()} />
              ) : (
                <WaitForOrganization onSignOut={() => leave()} />
              )}
              {O.exists(features, (site) => O.contains(site.authenticator, true))
                ? O.match(email, {
                    onNone: () => <NoOrganizationAuthenticator key="" features={features} />,
                    onSome: (account) => (
                      <NoOrganizationAuthenticator key={Redacted.value(account)} features={features} />
                    )
                  })
                : null}
            </>
          ),
          Ready: () => <Waiting />
        })
      )}
    </AppShell>
  )
}

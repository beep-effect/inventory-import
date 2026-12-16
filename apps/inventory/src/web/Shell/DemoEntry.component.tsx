/**
 * Confirm an emailed invitation before the workspace opens, then offer an optional passkey.
 *
 * @packageDocumentation
 */

import { useAtom, useAtomRefresh, useAtomSet, useAtomValue } from "@effect/atom-react"
import * as O from "effect/Option"
import * as AsyncResult from "effect/reactivity/AsyncResult"

import * as React from "react"

import { session, sessionView, signedInAsked, stalePage } from "@inventory/access-web/Session/Session.atoms"
import { DemoSignIn } from "@inventory/access-web/Session/values/DemoSignIn.value"
import { SessionView } from "@inventory/access-web/Session/values/SessionView.value"
import { demoSampleFor } from "@inventory/catalog-web/Upload/DemoSample.atoms"
import { Button } from "@inventory/ui/components/button"
import { Card, CardContent, CardHeader, CardTitle } from "@inventory/ui/components/card"
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@inventory/ui/components/dialog"

import { AppShell } from "./AppShell.component.tsx"
import { addDemoPasskey, currentDemo, demoRedemption, openDemo } from "./DemoEntry.atoms.ts"
import { demoEntry, forgetDemoEntry } from "./DemoLaunch.browser.ts"

interface Dismiss {
  readonly close: () => void
}

function PasskeyOffer({ close }: Dismiss) {
  const [passkey, addPasskey] = useAtom(addDemoPasskey)
  const checking = useAtomValue(signedInAsked)
  React.useEffect(() => {
    if (AsyncResult.isSuccess(passkey)) close()
  }, [close, passkey])

  return (
    <Dialog
      open
      onOpenChange={(next) => {
        if (!next && !passkey.waiting) close()
      }}
    >
      <DialogContent showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>Add a passkey</DialogTitle>
          <DialogDescription>Use this device to sign in next time, or keep using email links.</DialogDescription>
        </DialogHeader>
        {AsyncResult.isFailure(passkey) ? (
          <p role="alert">We couldn't add a passkey. Try again or skip for now.</p>
        ) : null}
        <Button
          type="button"
          focusableWhenDisabled
          disabled={checking || passkey.waiting}
          data-agent-confirm="Adds a passkey to this account"
          onClick={(event) => {
            if (event.nativeEvent.isTrusted) addPasskey()
          }}
        >
          {passkey.waiting ? "Adding passkey…" : "Add a passkey"}
        </Button>
        <Button type="button" variant="quiet" disabled={passkey.waiting} onClick={close}>
          Skip for now
        </Button>
      </DialogContent>
    </Dialog>
  )
}

function OpenButton({ close }: Dismiss) {
  const open = useAtomSet(openDemo)
  const state = useAtomValue(demoRedemption)
  return (
    <>
      <p>Review three sample items from a food supplier in your own catalog. You choose whether to import them.</p>
      {DemoSignIn.is.Unavailable(state) ? (
        <p role="alert">We couldn't open the link. Try again in a minute, or request a fresh sign-in link.</p>
      ) : null}
      {DemoSignIn.is.SlowDown(state) ? <p role="alert">Too many attempts. Wait a minute and try again.</p> : null}
      <Button
        type="button"
        data-agent-confirm="Signs in and opens the workspace from this email link"
        onClick={(event) => open(event.nativeEvent.isTrusted)}
      >
        Open my workspace
      </Button>
      <Button variant="quiet" type="button" onClick={close}>
        Return to sign in
      </Button>
    </>
  )
}

function CheckAgain({ close }: Dismiss) {
  const askAgain = useAtomRefresh(session)
  return (
    <>
      <p role="alert">We couldn't verify the session for this workspace. No sample has been started.</p>
      <Button type="button" variant="outline" onClick={askAgain}>
        Check session again
      </Button>
      <Button variant="quiet" type="button" onClick={close}>
        Continue to Inventory
      </Button>
    </>
  )
}

function LinkBody({ close }: Dismiss) {
  const view = useAtomValue(sessionView)
  const checking = useAtomValue(signedInAsked)
  const state = useAtomValue(demoRedemption)
  const matched = useAtomValue(currentDemo)
  if (DemoSignIn.is.Opening(state)) return <p role="status">Opening your workspace…</p>
  if (O.isSome(view.error)) return <CheckAgain close={close} />
  if (checking || SessionView.guards.Loading(view)) return <p role="status">Checking your session…</p>
  if (DemoSignIn.is.Opened(state))
    return O.isSome(matched) ? <p role="status">Opening your workspace…</p> : <CheckAgain close={close} />
  if (!SessionView.guards.SignedOut(view) || DemoSignIn.is.AccountOpen(state))
    return (
      <>
        <p>
          You're already signed in here. Open the email link in a private window, or save your work, sign out, and
          reopen the link from your email.
        </p>
        <Button variant="quiet" type="button" onClick={close}>
          Return to your current session
        </Button>
      </>
    )
  if (O.isNone(demoEntry()))
    return (
      <>
        <p role="alert">This link is invalid, expired, or already used.</p>
        <p>
          If you’ve opened your workspace before, choose “Email me a sign-in link” on the sign-in page. For an unused
          invitation, ask the sender for a new one.
        </p>
        <Button variant="quiet" type="button" onClick={close}>
          Return to sign in
        </Button>
      </>
    )
  return <OpenButton close={close} />
}

function useDemoOpening({ close, active }: Dismiss & { readonly active: boolean }) {
  const opened = useAtomValue(currentDemo)
  const checking = useAtomValue(signedInAsked)
  const offerSample = useAtomSet(demoSampleFor)
  const view = useAtomValue(sessionView)
  const [entered, setEntered] = React.useState(false)
  React.useEffect(() => {
    if (!active || entered || checking || O.isNone(opened)) return
    if (!SessionView.guards.Ready(view) || O.isSome(view.error)) return
    setEntered(true)
    if (opened.value.firstUse) offerSample(O.some(opened.value.member))
    if (!opened.value.firstUse || !O.exists(view.features, (site) => O.contains(site.passkey, true))) close()
  }, [active, checking, close, entered, offerSample, opened, view])
  return entered
}

/**
 * Wait for the signed-in member to match the receipt before offering the food sample or a passkey.
 *
 * @category constructors
 */
export default function DemoEntryScreen({ children }: { readonly children: React.ReactNode }) {
  const [closed, setClosed] = React.useState(false)
  const close = React.useCallback(() => {
    forgetDemoEntry()
    setClosed(true)
  }, [])
  const stale = useAtomValue(stalePage)
  const view = useAtomValue(sessionView)
  const matching = useAtomValue(currentDemo)
  const disabled = O.exists(view.features, (site) => !O.contains(site.demoLinks, true))
  const entered = useDemoOpening({ close, active: !closed && !disabled && O.isNone(stale) })
  React.useEffect(() => {
    if (disabled) close()
  }, [close, disabled])

  if (closed || disabled) return <>{children}</>
  if (entered)
    return (
      <>
        {children}
        {O.isSome(matching) && O.isNone(stale) ? <PasskeyOffer close={close} /> : null}
      </>
    )

  return (
    <AppShell title="Inventory import">
      <Card className="mx-auto w-full max-w-sm">
        <CardHeader>
          <CardTitle>
            <h1 className="text-xl font-semibold tracking-tight">Open your demo workspace</h1>
          </CardTitle>
        </CardHeader>
        <CardContent className="grid gap-3 text-sm">
          <LinkBody close={close} />
        </CardContent>
      </Card>
    </AppShell>
  )
}

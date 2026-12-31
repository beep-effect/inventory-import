/**
 * In account settings, {@link accountSessions} and {@link connectedApps} each keep one selected row
 * and release it with the panel or account.
 * @packageDocumentation
 */

import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as AsyncResult from "effect/reactivity/AsyncResult"
import * as Atom from "effect/reactivity/Atom"
import * as AtomRegistry from "effect/reactivity/AtomRegistry"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { beforeEach, vi } from "vitest"

import {
  AccountSession,
  BetterAuthRefused,
  ConsentedApp,
  FreshSignInNeeded,
  SignInOutcome
} from "@beep/better-auth/ClientSchema"

import { NoOrganization } from "@inventory/access-contract/Session/SessionState.read"
import { SignInFeatures } from "@inventory/access-contract/Session/values/SignInFeatures.value"
import { AccountEmail } from "@inventory/access-contract/values/AccountEmail.value"
import * as AccountSessionsListState from "@inventory/access-web/Session/AccountSessionsList.state"
import * as FreshSignInState from "@inventory/access-web/Session/FreshSignIn.state"
import type { AlertDialog } from "@inventory/ui/components/alert-dialog"

import { sessionDevice } from "../../src/Session/AccountSessions.rules.ts"

const fixture = vi.hoisted(() => ({
  fresh: true,
  activeEmail: "one@example.test",
  refused: false,
  reads: 0,
  refreshes: 0,
  revokeSession: vi.fn(),
  revokeConsent: vi.fn()
}))

const address = (email: string) => O.getOrThrow(AccountEmail.decodeOption(email))
const first = address("one@example.test")
const second = address("two@example.test")
const signedIn = (email: AccountEmail) =>
  NoOrganization.make({
    email,
    organizations: [],
    features: SignInFeatures.make({ testAccounts: O.none(), pwnedPasswordCheck: false })
  })

const firstSession = signedIn(first)
const page = Atom.make(AsyncResult.success(firstSession))
const switched = Atom.make(false)
const current = AccountSession.make({
  id: "current",
  token: Redacted.make("current-session-secret"),
  device: O.none(),
  current: true,
  updatedAt: DateTime.makeUnsafe(0),
  expiresAt: DateTime.makeUnsafe(10)
})
const other = AccountSession.make({
  id: "other",
  token: Redacted.make("other-session-secret"),
  device: O.some("iPhone FxiOS/150"),
  current: false,
  updatedAt: DateTime.makeUnsafe(1),
  expiresAt: DateTime.makeUnsafe(11)
})
const apps = [
  ConsentedApp.make({
    id: "grant-1",
    clientId: "app",
    name: O.some("Inventory client"),
    scopes: ["items:read"],
    referenceId: O.none()
  }),
  ConsentedApp.make({
    id: "grant-2",
    clientId: "app",
    name: O.some("Inventory client"),
    scopes: ["items:write"],
    referenceId: O.none()
  })
]

type DrawnDialog = React.ComponentProps<typeof AlertDialog>
// Each dialog the last drawing made. Node has no page to press its buttons on, so the test answers in their place.
const dialogs = vi.hoisted((): Array<DrawnDialog> => [])
vi.mock("@inventory/ui/components/alert-dialog", () => {
  const part = ({ children }: React.PropsWithChildren) => children
  return {
    AlertDialog: (props: DrawnDialog) => {
      dialogs.push(props)
      return props.children
    },
    AlertDialogClose: part,
    AlertDialogContent: part,
    AlertDialogDescription: part,
    AlertDialogFooter: part,
    AlertDialogHeader: part,
    AlertDialogTitle: part,
    AlertDialogTrigger: part
  }
})

vi.mock("@inventory/access-web/Session/Session.atoms", () => ({
  get changedAccountHere() {
    return switched
  },
  accountChangeCompleted: Atom.fnSync((_: void, get) => get.set(switched, true)),
  stalePage: Atom.make(O.none()),
  get session() {
    return page
  },
  sessionView: Atom.make(() => ({ email: O.some(first), actor: O.none(), features: O.none(), organizations: [] })),
  confirmingAccount: Atom.make(false),
  refreshSession: Atom.fnSync((_: void, get) => {
    fixture.refreshes += 1
    get.set(page, AsyncResult.waiting(get(page)))
  })
}))

vi.mock("../../src/Session/Session.runtime.ts", () => ({
  askSession: () => Effect.suspend(() => Effect.succeed(firstSession))
}))
vi.mock("../../src/Session/SessionBrowser.browser.ts", () => ({
  sessionBrowser: {
    current: Effect.succeed("original"),
    remember: () => Effect.void,
    list: Effect.sync(() => ({
      current: "original",
      accounts: [{ id: "original", name: "Member", email: address(fixture.activeEmail) }]
    }))
  }
}))
vi.mock("../../src/Access/Auth.browser.ts", () => ({
  auth: {
    signIn: () =>
      Effect.sync(() => {
        fixture.fresh = true
        return SignInOutcome.cases.SignedIn.make({})
      })
  }
}))

vi.mock("@beep/better-auth/Client", () => ({
  memberPasskeys: {},
  withFreshAccount:
    () =>
    <A>(action: A) =>
      action,
  accountSettings: {
    listSessions: Effect.suspend(() => {
      fixture.reads += 1
      return fixture.fresh ? Effect.succeed([other, current]) : Effect.fail(FreshSignInNeeded.make({}))
    }),
    revokeSession: (token: Redacted.Redacted<string>) => Effect.sync(() => fixture.revokeSession(token)),
    listConsentedApps: Effect.suspend(() => Effect.succeed(apps)),
    revokeConsent: (id: string) =>
      Effect.suspend(() => {
        fixture.revokeConsent(id)
        return fixture.refused ? Effect.fail(BetterAuthRefused.unanswered()) : Effect.void
      })
  }
}))

import { accountSessions } from "@inventory/access-web/Session/AccountSessions.atoms"
import { AccountSessions } from "@inventory/access-web/Session/AccountSessions.component"
import { connectedApps } from "@inventory/access-web/Session/ConnectedApps.atoms"
import { ConnectedApps } from "@inventory/access-web/Session/ConnectedApps.component"
import { freshSignIn } from "@inventory/access-web/Session/FreshSignIn.atoms"

beforeEach(() => {
  fixture.activeEmail = "one@example.test"
  fixture.fresh = true
  fixture.refused = false
  fixture.reads = 0
  fixture.refreshes = 0
  fixture.revokeSession.mockClear()
  fixture.revokeConsent.mockClear()
})

const waitFor = (check: () => void) => Effect.promise(() => vi.waitFor(check))
const withRegistry = Effect.acquireRelease(
  Effect.sync(() => AtomRegistry.make()),
  (registry) => Effect.sync(() => registry.dispose())
)
const listOf = <R>(
  panel: O.Option<{
    readonly list: Atom.Writable<AccountSessionsListState.State<R>, AccountSessionsListState.Message<R>>
  }>
) => O.getOrThrow(panel).list

it.effect(
  "loads a stale session list after proof without replacing the no-organization panel",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    fixture.fresh = false
    const registry = yield* withRegistry
    registry.mount(accountSessions)
    const list = listOf(registry.get(accountSessions))
    registry.mount(list)
    yield* waitFor(() => expect(FreshSignInState.State.guards.Asking(registry.get(freshSignIn))).toBe(true))
    expect(registry.get(list)).toEqual(AccountSessionsListState.initial)
    registry.set(freshSignIn, FreshSignInState.Message.cases.PasswordGiven.make({ password: Redacted.make("fixture") }))
    yield* waitFor(() =>
      expect(registry.get(list)).toEqual(
        AccountSessionsListState.State.Ready({ rows: [current, other], notice: O.none() })
      )
    )
    expect(listOf(registry.get(accountSessions))).toBe(list)
    expect(fixture.reads).toBe(2)
    expect(fixture.refreshes).toBe(1)
  })
)

it.effect(
  "closing the panel dismisses its prompt and reopening reads again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    fixture.fresh = false
    const registry = yield* withRegistry
    const unmount = registry.mount(accountSessions)
    const list = listOf(registry.get(accountSessions))
    const releaseList = registry.mount(list)
    yield* waitFor(() => expect(FreshSignInState.State.guards.Asking(registry.get(freshSignIn))).toBe(true))
    releaseList()
    unmount()
    yield* waitFor(() => expect(FreshSignInState.State.guards.Closed(registry.get(freshSignIn))).toBe(true))
    fixture.fresh = true
    registry.mount(accountSessions)
    const reopened = listOf(registry.get(accountSessions))
    registry.mount(reopened)
    expect(reopened).not.toBe(list)
    expect(registry.get(reopened)).toEqual(
      AccountSessionsListState.State.Ready({ rows: [current, other], notice: O.none() })
    )
    expect(fixture.reads).toBe(2)
  })
)

it.effect(
  "retrying a cancelled sign-in reads the list again",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    fixture.fresh = false
    const registry = yield* withRegistry
    registry.mount(accountSessions)
    const list = listOf(registry.get(accountSessions))
    registry.mount(list)
    yield* waitFor(() => expect(FreshSignInState.State.guards.Asking(registry.get(freshSignIn))).toBe(true))
    registry.set(freshSignIn, FreshSignInState.Message.cases.Closed.make({}))
    yield* waitFor(() => expect(registry.get(list)).toEqual(AccountSessionsListState.State.LoadFailed()))
    fixture.fresh = true
    registry.set(list, AccountSessionsListState.Message.Retry())
    expect(registry.get(list)).toEqual(
      AccountSessionsListState.State.Ready({ rows: [current, other], notice: O.none() })
    )
    expect(fixture.reads).toBe(2)
  })
)

it.effect(
  "revokes only the selected redacted session and reads a new list after the account changes",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* withRegistry
    registry.mount(accountSessions)
    const list = listOf(registry.get(accountSessions))
    registry.mount(list)
    registry.set(list, AccountSessionsListState.Message.Choose({ id: other.id }))
    registry.set(list, AccountSessionsListState.Message.Cancel())
    expect(fixture.revokeSession).not.toHaveBeenCalled()
    registry.set(list, AccountSessionsListState.Message.Choose({ id: other.id }))
    registry.set(list, AccountSessionsListState.Message.Confirm())
    registry.set(list, AccountSessionsListState.Message.Confirm())
    expect(fixture.revokeSession).toHaveBeenCalledExactlyOnceWith(other.token)
    expect(registry.get(list)).toEqual(
      AccountSessionsListState.State.Ready({
        rows: [current],
        notice: O.some(AccountSessionsListState.Notice.Removed())
      })
    )
    expect(fixture.refreshes).toBe(0)

    fixture.activeEmail = "two@example.test"
    registry.set(page, second.pipe(signedIn, AsyncResult.success))
    const next = listOf(registry.get(accountSessions))
    registry.mount(next)
    expect(next).not.toBe(list)
    expect(fixture.reads).toBe(2)
    expect(registry.get(next)).toEqual(
      AccountSessionsListState.State.Ready({ rows: [current, other], notice: O.none() })
    )
  })
)

// Breaks when this browser's own session is ended past the sign-out that asks about unsent work and erases it.
it.effect(
  "signs this browser out as the app does for its own session, and removes only another one",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* withRegistry
    registry.mount(accountSessions)
    const list = listOf(registry.get(accountSessions))
    registry.mount(list)
    const onSignOut = vi.fn<() => void>()
    const confirms = (id: string) => {
      registry.set(list, AccountSessionsListState.Message.Choose({ id }))
      dialogs.splice(0)
      const markup = ReactDOMServer.renderToStaticMarkup(
        React.createElement(
          RegistryContext.Provider,
          { value: registry },
          React.createElement(AccountSessions, { onSignOut })
        )
      )
      const open = A.findFirst(dialogs, (dialog) => dialog.open === true).pipe(O.getOrThrow)
      open.onOpenChange?.(false, {
        reason: "close-press",
        source: "mouse",
        cancel: () => undefined,
        canceled: false,
        returnValue: "confirm"
      })
      return markup
    }
    expect(confirms(current.id)).toContain("This signs you out of all accounts on this browser.")
    expect(onSignOut).toHaveBeenCalledOnce()
    expect(fixture.revokeSession).not.toHaveBeenCalled()
    confirms(other.id)
    expect(onSignOut).toHaveBeenCalledOnce()
    expect(fixture.revokeSession).toHaveBeenCalledExactlyOnceWith(other.token)
  })
)

it.effect(
  "a refused consent can be retried and leaves another grant for the same app",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    fixture.refused = true
    const registry = yield* withRegistry
    registry.mount(connectedApps)
    const list = listOf(registry.get(connectedApps))
    registry.mount(list)
    registry.set(list, AccountSessionsListState.Message.Choose({ id: "grant-1" }))
    registry.set(list, AccountSessionsListState.Message.Confirm())
    expect(registry.get(list)).toEqual(
      AccountSessionsListState.State.Ready({
        rows: apps,
        notice: O.some(AccountSessionsListState.Notice.RemoveFailed())
      })
    )
    fixture.refused = false
    registry.set(list, AccountSessionsListState.Message.Choose({ id: "grant-1" }))
    registry.set(list, AccountSessionsListState.Message.Confirm())
    expect(fixture.revokeConsent.mock.calls).toEqual([["grant-1"], ["grant-1"]])
    expect(registry.get(list)).toEqual(
      AccountSessionsListState.State.Ready({
        rows: A.drop(apps, 1),
        notice: O.some(AccountSessionsListState.Notice.Removed())
      })
    )
  })
)

it.effect(
  "refuses a grant removal if another tab switched accounts before confirmation",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* withRegistry
    registry.mount(connectedApps)
    const list = listOf(registry.get(connectedApps))
    registry.mount(list)
    registry.set(list, AccountSessionsListState.Message.Choose({ id: "grant-1" }))
    fixture.activeEmail = "two@example.test"
    registry.set(list, AccountSessionsListState.Message.Confirm())
    expect(fixture.revokeConsent).not.toHaveBeenCalled()
    expect(registry.get(list)).toEqual(
      AccountSessionsListState.State.Ready({
        rows: apps,
        notice: O.some(AccountSessionsListState.Notice.RemoveFailed())
      })
    )
  })
)

it.effect(
  "renders the current marker and grants without placing session credentials in markup",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const registry = yield* withRegistry
    const markup = ReactDOMServer.renderToStaticMarkup(
      React.createElement(
        RegistryContext.Provider,
        { value: registry },
        React.createElement(AccountSessions, { onSignOut: () => undefined }),
        React.createElement(ConnectedApps)
      )
    )
    expect(markup).toContain("Current session")
    expect(markup).toContain("Firefox on iPhone")
    expect(markup).toContain("Inventory client")
    expect(markup).toContain("items:read")
    expect(markup).not.toContain("session-secret")
  })
)

it("recognizes the device without printing the full user agent", () => {
  expect(sessionDevice("Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile Safari/537 EdgA/130")).toEqual({
    browser: O.some("Microsoft Edge"),
    platform: O.some("Android")
  })
  expect(sessionDevice("unknown")).toEqual({ browser: O.none(), platform: O.none() })
})

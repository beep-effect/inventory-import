/**
 * Chooses between sign-in, the signed-in workspace and the development galleries.
 * The one thing a reader must not break: sign-in can load without the workspace chunk.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as React from "react"

import { browserWindow } from "@beep/browser/Window"

import { consentTitle } from "@inventory/access-web/Consent/Consent.atoms"
import { Consent } from "@inventory/access-web/Consent/Consent.screen"
import { deviceTitle } from "@inventory/access-web/Device/Device.atoms"
import { Device } from "@inventory/access-web/Device/Device.screen"
import { OperatorBanner } from "@inventory/access-web/Session/OperatorBanner.component"
import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { location } from "@inventory/ui/Route.atoms"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { signingPathPrefix, signingWords } from "@/Knowledge/Signing.data"
import { ready } from "@/Runtime/Api.runtime"

import { AppShell } from "./AppShell.component.tsx"
import { openedFromDemoLink } from "./DemoLaunch.browser.ts"
import { settingsPages } from "./Pages.data.ts"
import { workspace } from "./Preload.browser.ts"
import { SignedIn } from "./SignedIn.component.tsx"
import { StalePage } from "./StalePage.component.tsx"

// The first download is the sign-in screen and what it needs: React, the atoms, the session request and the
// sign-in page. Everything a signed-in member sees (the shell's sidebar and every page) is the workspace's chunk,
// fetched once someone is signed in; the API's clients are the runtime's, fetched as it is built.
// A workspace whose code did not load (a deploy replaced it) reads "A newer version is out" in its place. It is drawn
// once the runtime's clients are here too (`ready`): they are asked for at the page's start and arrive beside it.
const workspaceScreen = Effect.all([loadChunk(workspace), ready], { concurrency: "unbounded" }).pipe(
  Effect.map(([module]) => module.default)
)

// The opt-in screen exists only in an isolated build served on the local IPv4 loopback address.
const prepareScreen =
  import.meta.env.MODE === "offline-rehearsal" &&
  O.exists(browserWindow(), (page) => page.location.hostname === "127.0.0.1")
    ? O.some(loadChunk(() => import("@/Offline/Prepare.screen")).pipe(Effect.map((module) => module.Prepare)))
    : O.none()

const settingsScreen = loadChunk(() => import("./Settings.screen.tsx")).pipe(Effect.map((module) => module.Settings))

// The signing page is its own chunk, drawn once the runtime's clients are here: its read and its rulings run there.
const signingScreen = Effect.all([loadChunk(() => import("@/Knowledge/SigningPage.screen")), ready], {
  concurrency: "unbounded"
}).pipe(Effect.map(([module]) => module.SigningPage))

const demoEntryScreen = loadChunk(() => import("./DemoEntry.component.tsx")).pipe(
  Effect.map((module) => module.DemoEntryScreen)
)

// Development only: the review region's gallery at /gallery/review. In a production build the condition is a
// constant false, so the page and its made-up data are not in the bundle.
const reviewGallery = import.meta.env.DEV
  ? loadChunk(() => import("@/Gallery/ReviewGallery.screen")).pipe(
      Effect.map((module) => module.default),
      O.some
    )
  : O.none()
// Development only too: the data grid's typing page at /gallery/grid, which `bun run grid:keys` drives in a browser.
const gridGallery = import.meta.env.DEV
  ? loadChunk(() => import("@/Gallery/GridGallery.screen")).pipe(
      Effect.map((module) => module.default),
      O.some
    )
  : O.none()

const developmentGallery = (path: string) => {
  if (O.isSome(reviewGallery) && Str.startsWith("/gallery/review")(path)) {
    return O.some(
      <React.Suspense fallback={null}>
        <LazyScreen key="/gallery/review" screen={reviewGallery.value} props={{}} />
      </React.Suspense>
    )
  }
  if (O.isSome(gridGallery) && Str.startsWith("/gallery/grid")(path)) {
    return O.some(
      <React.Suspense fallback={null}>
        <LazyScreen key="/gallery/grid" screen={gridGallery.value} props={{}} />
      </React.Suspense>
    )
  }
  return O.none()
}

const preparationPage = (path: string) => {
  if (import.meta.env.MODE !== "offline-rehearsal" || path !== "/prepare-offline-import" || O.isNone(prepareScreen))
    return O.none()
  return O.some(
    <SignedIn title="Offline import">
      <AppShell title="Offline import">
        <React.Suspense fallback={<Skeleton aria-label="Loading" className="mx-auto mt-8 h-64 max-w-xl" />}>
          <LazyScreen screen={prepareScreen.value} props={{}} />
        </React.Suspense>
      </AppShell>
    </SignedIn>
  )
}

function SignedInPage({ path }: { readonly path: string }) {
  const allow = useAtomValue(consentTitle)
  const connect = useAtomValue(deviceTitle)
  const settings = A.findFirst(settingsPages, (entry) => entry.path === path)
  const preparation = preparationPage(path)
  if (O.isSome(preparation)) return preparation.value
  if (O.isSome(settings))
    return (
      <SignedIn title="Inventory" accountPage>
        <OperatorBanner />
        <React.Suspense fallback={<Skeleton className="mx-auto mt-8 h-64 max-w-xl" />}>
          <LazyScreen screen={settingsScreen} props={{ section: settings.value.label }} />
        </React.Suspense>
      </SignedIn>
    )
  if (Str.startsWith(signingPathPrefix)(path))
    return (
      <SignedIn title={signingWords.title}>
        <OperatorBanner />
        <AppShell title="Inventory import">
          <React.Suspense fallback={<Skeleton aria-label="Loading" className="mx-4 mt-6 h-80 sm:mx-9" />}>
            <LazyScreen screen={signingScreen} props={{}} />
          </React.Suspense>
        </AppShell>
      </SignedIn>
    )
  if (path === "/consent")
    return (
      <SignedIn title={allow}>
        <OperatorBanner />
        <Consent />
      </SignedIn>
    )
  if (path === "/device")
    return (
      <SignedIn title={connect}>
        <OperatorBanner />
        <Device />
      </SignedIn>
    )
  return (
    <SignedIn title="Inventory import">
      <React.Suspense
        fallback={
          // The workspace's code is on its way: the shell's frame with a page-sized placeholder, nothing that moves.
          <AppShell title="Inventory import">
            <Skeleton aria-label="Loading" className="mx-4 mt-6 h-80 sm:mx-9" />
          </AppShell>
        }
      >
        <LazyScreen screen={workspaceScreen} props={{}} />
      </React.Suspense>
    </SignedIn>
  )
}

/**
 * The app: the sign-in screen for anyone not signed in, the workspace for a member of an organization.
 *
 * @category constructors
 */
export default function App() {
  const { path } = useAtomValue(location)
  const gallery = developmentGallery(path)
  if (O.isSome(gallery)) return gallery.value
  const signedIn = <SignedInPage path={path} />
  return (
    <>
      <StalePage />
      {openedFromDemoLink ? (
        <React.Suspense
          fallback={
            <AppShell title="Inventory import">
              <Skeleton aria-label="Loading" className="mx-auto h-48 w-full max-w-sm" />
            </AppShell>
          }
        >
          <LazyScreen screen={demoEntryScreen} props={{ children: signedIn }} />
        </React.Suspense>
      ) : (
        signedIn
      )}
    </>
  )
}

/**
 * Chooses between sign-in, the signed-in workspace and the development galleries.
 * The one thing a reader must not break: sign-in can load without the workspace chunk.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Str from "effect/String"

import * as React from "react"

import { lazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.atoms"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { location } from "@inventory/ui/Route.atoms"
import { Skeleton } from "@inventory/ui/components/skeleton"

import { AppShell } from "@/components/app/AppShell.component"
import { SignedIn, StalePage } from "@/components/app/SignedIn.component"

import { workspace } from "./Preload.browser.ts"

// The first download is the sign-in screen and what it needs: React, the atoms, the session request and the
// sign-in page. Everything a signed-in member sees (the shell's sidebar, the API client and every page) is the
// workspace's chunk, fetched once someone is signed in (Preload.browser.ts, started by @/lib/actor on a hint or the answer).
// A workspace whose code did not load (a deploy replaced it) reads "A newer version is out" in its place.
const Workspace = lazyScreen(loadChunk(workspace).pipe(Effect.map((module) => module.default)))

// Development only: the review region's gallery at /gallery/review. In a production build the condition is a
// constant false, so the page and its made-up data are not in the bundle.
const ReviewGallery = import.meta.env.DEV
  ? loadChunk(() => import("@/pages/ReviewGallery.screen")).pipe(
      Effect.map((module) => module.default),
      lazyScreen,
      O.some
    )
  : O.none()
// Development only too: the data grid's typing page at /gallery/grid, which `bun run grid:keys` drives in a browser.
const GridGallery = import.meta.env.DEV
  ? loadChunk(() => import("@/pages/GridGallery.screen")).pipe(
      Effect.map((module) => module.default),
      lazyScreen,
      O.some
    )
  : O.none()

/** The app: the sign-in screen for anyone not signed in, the workspace for a member of an organization. */
export default function App() {
  const { path } = useAtomValue(location)
  if (O.isSome(ReviewGallery) && Str.startsWith("/gallery/review")(path)) {
    return (
      <React.Suspense fallback={null}>
        <ReviewGallery.value />
      </React.Suspense>
    )
  }
  if (O.isSome(GridGallery) && Str.startsWith("/gallery/grid")(path)) {
    return (
      <React.Suspense fallback={null}>
        <GridGallery.value />
      </React.Suspense>
    )
  }
  return (
    <>
      <StalePage />
      <SignedIn title="Inventory import">
        <React.Suspense
          fallback={
            // The workspace's code is on its way: the shell's frame with a page-sized placeholder, nothing that moves.
            <AppShell title="Inventory import">
              <Skeleton aria-label="Loading" className="mx-4 mt-6 h-80 sm:mx-9" />
            </AppShell>
          }
        >
          <Workspace />
        </React.Suspense>
      </SignedIn>
    </>
  )
}

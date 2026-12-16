/**
 * Purchasing is an optional, same-origin part of the workspace. Load its client only
 * after the website confirms the binding and a member opens an exercise page.
 *
 * @packageDocumentation
 */

import { useAtomValue } from "@effect/atom-react"
import * as Effect from "effect/Effect"

import * as React from "react"

import { LazyScreen } from "@inventory/catalog-web/Catalog/LazyScreen.component"
import { loadChunk } from "@inventory/client/Chunk.browser"
import { purchasingAvailable, purchasingChecking } from "@inventory/client/Purchasing.atoms"
import { Alert, AlertDescription, AlertTitle } from "@inventory/ui/components/alert"
import { Skeleton } from "@inventory/ui/components/skeleton"

function Exercise() {
  return (
    <>
      <link rel="stylesheet" href="/purchasing/workspace.css" precedence="qualification" />
      {React.createElement("supplier-qualification", { "aria-label": "Supplier qualification", role: "region" })}
    </>
  )
}

// This asset comes from the same Purchasing service as the exercise API.
// Keep it out of the website bundle and give a failed load the usual Reload action.
const exerciseScreen = loadChunk<unknown>(
  () => import(/* @vite-ignore */ new URL("/purchasing/workspace.js", window.location.origin).href)
).pipe(Effect.as(Exercise))

/**
 * The signed-in wrapper owns loading and availability. The exercise owns its data.
 *
 * @category constructors
 */
export function Qualification() {
  const checking = useAtomValue(purchasingChecking)
  const available = useAtomValue(purchasingAvailable)
  if (checking) return <Skeleton aria-label="Loading supplier qualification" className="mx-4 mt-6 h-80 sm:mx-9" />
  if (!available)
    return (
      <div className="p-4 sm:p-9">
        <Alert>
          <AlertTitle>Purchasing is unavailable on this site</AlertTitle>
          <AlertDescription>Reload to try again, or open Import to continue working on the catalog.</AlertDescription>
        </Alert>
      </div>
    )
  return <LazyScreen screen={exerciseScreen} props={{}} />
}

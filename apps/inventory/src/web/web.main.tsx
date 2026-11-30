/**
 * Starts the browser app, installs error messages and starts telemetry when enabled.
 * The one thing a reader must not break: Root owns the page's only atom registry.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMClient from "react-dom/client"

import { modelSentences } from "@inventory/catalog-web/AnsweredByWords"
import { prefetchChunk } from "@inventory/client/Chunk"
import { installPageRuntime } from "@inventory/client/PageRuntime"
import { installFailureReporting, installTroubleSentences } from "@inventory/client/SayError"
import { installPageRuntime as installUiRuntime } from "@inventory/ui/PageRuntime"

import { appRuntime } from "@/lib/Api.runtime"
import { failureReporting } from "@/lib/Failures.browser"
import { startTelemetry } from "@/lib/Telemetry.layer"

import { Root } from "./Root.component.tsx"

import "./index.css"

// Development only: hold a key and click any element to copy its component and source location for a coding agent.
// It is never part of a production build.
if (import.meta.env.DEV) {
  prefetchChunk(() => import("react-grab"))
}

// A model failure is said in the contract's sentences, by kind.
installTroubleSentences(modelSentences)

// Work that is not an atom's (a timer, a chunk fetched ahead, a file handed over) runs on the page's one runtime, in
// the web packages and in the UI packages alike: each family reaches it through its own holder.
installPageRuntime(appRuntime)
installUiRuntime(appRuntime)

// A failure that is said is logged on the page's runtime, and a defect is reported under a trace of its own.
installFailureReporting(failureReporting)

// Traces and logs to a collector when the server says telemetry is on (@/lib/telemetry); off, one small request.
void appRuntime.runPromise(startTelemetry)

// The page, in its one atom registry (`Root`): this file makes none. With no root there is nowhere to draw it: the
// fault is logged as fatal, to the console and to the collector when telemetry is on.
O.match(O.fromNullOr(document.getElementById("root")), {
  onNone: () => {
    void appRuntime.runPromise(Effect.logFatal("The page's root element is missing."))
  },
  onSome: (root) =>
    ReactDOMClient.createRoot(root).render(
      <React.StrictMode>
        <Root />
      </React.StrictMode>
    )
})

/**
 * Starts the browser app, installs error messages and starts telemetry when enabled.
 * The one thing a reader must not break: Root owns the page's only atom registry.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"

import * as React from "react"
import * as ReactDOMClient from "react-dom/client"

import { installPageRuntime } from "@beep/browser/PageRuntime.runtime"

import { modelSentences, modelTroubles } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { installReviewActFailures } from "@inventory/catalog-web/Draft/ReviewActFailure.rules"
import { prefetchChunk } from "@inventory/client/Chunk.browser"
import { installFailureReporting, installTroubleSentences } from "@inventory/client/SayError.runtime"

import { appRuntime } from "@/Runtime/Api.runtime"
import { failureReporting } from "@/Telemetry/Failures.browser"
import { startTelemetry } from "@/Telemetry/Telemetry.layer"

import { Root } from "./Shell/Root.component.tsx"

import "./index.css"

// Development only: hold a key and click any element to copy its component and source location for a coding agent.
// It is never part of a production build.
if (import.meta.env.DEV) {
  prefetchChunk(() => import("react-grab"))
}

// Install the model and Review messages before drawing the app.
installTroubleSentences((reader) => R.map(modelSentences, (_english, kind) => reader.say(kind, modelTroubles)))
installReviewActFailures()

// Work that is not an atom's (a timer, a chunk fetched ahead, a file handed over) runs on the page's one runtime, in
// the web packages and in the UI packages alike: every package reaches it through @beep/browser's one holder.
installPageRuntime(appRuntime)

// A failure that is said is logged on the page's runtime, and a defect is reported under a trace of its own.
installFailureReporting(failureReporting)

// Traces and logs to a collector when the server says telemetry is on; off, one small request.
appRuntime.runFork(startTelemetry)

// The page, in its one atom registry (`Root`): this file makes none. With no root there is nowhere to draw it: the
// fault is logged as fatal, to the console and to the collector when telemetry is on.
O.match(O.fromNullOr(document.getElementById("root")), {
  onNone: () => {
    appRuntime.runFork(Effect.logFatal("The page's root element is missing."))
  },
  onSome: (root) =>
    ReactDOMClient.createRoot(root).render(
      <React.StrictMode>
        <Root />
      </React.StrictMode>
    )
})

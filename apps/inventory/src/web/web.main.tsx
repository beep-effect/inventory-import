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

import { installPageRuntime } from "@beep/browser/PageRuntime"

import { modelSentences, modelTroubles } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { prefetchChunk } from "@inventory/client/Chunk.browser"
import { installFailureReporting, installTroubleSentences } from "@inventory/client/SayError.runtime"

import { appRuntime } from "@/Runtime/Api.runtime"
import { redrawOnAccountChange } from "@/Runtime/Inventory.runtime"
import { failureReporting } from "@/Telemetry/Failures.browser"
import { startTelemetry } from "@/Telemetry/Telemetry.layer"

import { asksForAgent, installAgentBridge } from "./Shell/AgentBridge.browser.ts"
import { Root } from "./Shell/Root.component.tsx"

// Scrub an emailed demo link before imports that start the browser runtime.
import "./Shell/DemoLaunch.browser.ts"
import "./index.css"

// Install the model's trouble messages before drawing the app.
installTroubleSentences((reader) => R.map(modelSentences, (_english, kind) => reader.say(kind, modelTroubles)))

// Work that is not an atom's (a timer, a chunk fetched ahead, a file handed over) runs on the page's one runtime, in
// the web packages and in the UI packages alike: every package reaches it through @beep/browser's one holder.
installPageRuntime(appRuntime)

// Hold Ctrl+C over an element to copy feedback. Vite drops this import from staging and production.
if (import.meta.env.DEV || import.meta.env.MODE === "qa-preview") {
  prefetchChunk(() => import("react-grab"))
}

// A failure that is said is logged on the page's runtime, and a defect is reported under a trace of its own.
installFailureReporting(failureReporting)

// Traces and logs to a collector when the server says telemetry is on; off, one small request.
appRuntime.runFork(startTelemetry)

// The page, in its one atom registry (`Root`): this file makes none. With no root there is nowhere to draw it: the
// fault is logged as fatal, to the console and to the collector when telemetry is on.
const drawPage = (): void =>
  O.match(O.fromNullOr(document.getElementById("root")), {
    onNone: () => {
      appRuntime.runFork(Effect.logFatal("The page's root element is missing."))
    },
    onSome: (root) => {
      const tree = ReactDOMClient.createRoot(root)
      redrawOnAccountChange({ unmount: () => tree.unmount(), draw: drawPage })
      tree.render(
        <React.StrictMode>
          <Root />
        </React.StrictMode>
      )
    }
  })

// `?agent` in the address loads ui-sdk's agent bridge before the page is drawn, since it only hears components made
// after it (the agent test); a bridge that fails to load is logged and the page is drawn without it.
if (asksForAgent(globalThis.location.search)) {
  appRuntime.runFork(
    installAgentBridge.pipe(
      Effect.ignore({ log: "Warn", message: "The agent bridge did not load" }),
      Effect.andThen(Effect.sync(drawPage))
    )
  )
} else {
  drawPage()
}

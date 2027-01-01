/**
 * What a test reads of an offline page and of the browser behind it, and the first steps of a person who has no draft.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"

import * as React from "react"
import * as ReactDOMServer from "react-dom/server"
import { vi } from "vitest"

import type { RefusedBecause, Request } from "@inventory/catalog-local/Draft"
import { Command } from "@inventory/catalog-local/Draft"

import { openDevice, openTab } from "./device.ts"
import { settle } from "./root.ts"

export type Device = Effect.Success<ReturnType<typeof openDevice>>
export type Tab = Effect.Success<ReturnType<typeof openTab>>

/** The workbook a person picks. The reader's double says what it holds. */
export const chosenFile = new File(["sku\nSHH-9574\n"], "yard.xlsx")
/** Gives the page its turns where nothing may happen. */
export const rest = Effect.replicateEffect(settle, 20, { discard: true })
export const isStage = Command.guards.Stage
export const stages = ({ commands }: Device) => A.countBy(commands, isStage)
export const refuses = (input: {
  readonly device: Device
  readonly because: RefusedBecause
  readonly which: (command: Request["command"]) => boolean
}) => MutableRef.set(input.device.refuses, (command) => O.liftPredicate(input.because, () => input.which(command)))

/** What the page shows in the place of the draft, and what it says beside it. */
export const seen = ({ runtime }: Tab) => {
  const { localRegistry, ownerAccess, view, View } = runtime
  const nothingSaid = { says: O.none<string>(), retry: false, lastSaveOnly: false }
  return View.$match(localRegistry.get(view), {
    Opening: () => ({ ...nothingSaid, page: "Opening" }),
    Locked: ({ problem }) => ({ ...nothingSaid, page: problem.reason }),
    Workspace: ({ asks, draft, message, retry }) => {
      const withoutDraft = O.match(asks, { onNone: () => "File choice", onSome: () => "Question" })
      const page = O.match(draft, { onNone: () => withoutDraft, onSome: () => "Draft" })
      const lastSaveOnly = O.isSome(draft) && localRegistry.get(ownerAccess) === "Reading"
      return { page, says: message, retry: O.isSome(retry), lastSaveOnly }
    }
  })
}
export const pageOf = (tab: Tab) => seen(tab).page

/** The tab's page as it is drawn now, by the tab's own copy of the page's modules. */
export const drawnBy = Effect.fnUntraced(function* ({ runtime }: Tab): Effect.fn.Return<string> {
  const { localRegistry, view, View } = runtime
  vi.stubGlobal("HTMLElement", class {})
  vi.stubGlobal("document", Object.assign(new EventTarget(), { cookie: "" }))
  const { RegistryContext } = yield* Effect.promise(() => import("@effect/atom-react"))
  const { WorkspacePage } = yield* Effect.promise(() => import("../../../src/web/Offline/WorkspacePage.component.tsx"))
  return View.$match(localRegistry.get(view), {
    Opening: () => "",
    Locked: () => "",
    Workspace: (state) =>
      ReactDOMServer.renderToStaticMarkup(
        React.createElement(RegistryContext, { value: localRegistry }, React.createElement(WorkspacePage, { state }))
      )
  })
})
export const questionOf = ({ runtime }: Tab) =>
  runtime.View.$match(runtime.localRegistry.get(runtime.view), {
    Opening: () => O.none(),
    Locked: () => O.none(),
    Workspace: ({ asks }) => asks
  })

/** What the browser still has: the record's file and revision, the kept file and the draft. */
export const stored = (device: Device) => ({
  named: O.exists(device.row(), ({ file }) => O.isSome(file)),
  saved: O.exists(device.row(), ({ revision }) => O.isSome(revision)),
  files: MutableHashMap.size(device.files),
  draft: device.draft.pipe(MutableRef.get, O.isSome)
})
export const empty = { named: false, saved: false, files: 0, draft: false }
export const whole = { named: true, saved: true, files: 1, draft: true }

/** The page of a prepared browser without a file. */
export const prepared = Effect.fnUntraced(function* (): Effect.fn.Return<{
  readonly device: Device
  readonly tab: Tab
}> {
  const device = yield* openDevice({ empty: true })
  const tab = yield* openTab({ online: false })
  return { device, tab }
})

/** Chooses a file and waits until the page rests again. */
export const takes = Effect.fnUntraced(function* (input: {
  readonly tab: Tab
  readonly file: File
}): Effect.fn.Return<void> {
  const { file, tab } = input
  tab.runtime.chooseFile(file)
  yield* rest
  yield* tab.opened
})
export const chooses = (tab: Tab) => takes({ tab, file: chosenFile })

/** Two sheets with rows and one without. */
export const twoSheets = [
  { name: "Notes", rowCount: 4 },
  { name: "Items", rowCount: 90 },
  { name: "Blank", rowCount: 0 }
]

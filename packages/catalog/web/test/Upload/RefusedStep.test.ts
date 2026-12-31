/**
 * The whole first screen while a workbook's sheet is refused and the file is still kept in the browser: one question,
 * never beside an offer to continue, and a press that reaches the reader with the sheet's name.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { afterEach, expect, it } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"
import { vi } from "vitest"

import { OpenImports } from "@inventory/catalog-contract/Import/Import.read"
import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import { startUpload, uploadProblem } from "@inventory/catalog-web/Upload/Upload.atoms"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { uploadState } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { UploadStep } from "@inventory/catalog-web/Upload/UploadStep.screen"
import { RefusedWorkbook } from "@inventory/catalog-web/Upload/values/RefusedWorkbook.value"
import { settle } from "@inventory/client/TestWorld"

import { registryOnTestClock, registryStart } from "../support/catalog.ts"
import { memberOf, memberStart, sessionStandIn } from "../support/session.ts"

vi.mock("../../src/Review/ReviewStep.screen.tsx", () => ({ ReviewStep: () => null }))

const file = new File(["a"], "stock.xlsx", { lastModified: 0 })
const refused = UploadState.State.cases.Refused.make({
  problem: fileProblem.tooManyRows({
    fileName: "stock.xlsx",
    sheet: O.some("Movements"),
    rows: 10_000,
    limit: 3_000
  }),
  workbook: O.some(
    RefusedWorkbook.make({
      file,
      sheets: [
        SheetSummary.make({ name: "Movements", position: 1, visibility: "visible", rowCount: 10_001 }),
        SheetSummary.make({ name: "Stock", position: 2, visibility: "visible", rowCount: 21 })
      ]
    })
  )
})
const kept =
  '{"version":2,"step":"upload","file":{"name":"stock.xlsx","size":1,"lastModified":0,"sheet":null},' +
  '"decided":0,"needed":0,"savedAt":"2026-11-29T12:00:00.000Z"}'

afterEach(() => {
  vi.unstubAllGlobals()
  localStorage.clear()
})

/** The first screen of a member whose browser keeps the workbook, and every request its file reader is sent. */
const drawn = Effect.fnUntraced(function* (): Effect.fn.Return<
  {
    readonly asked: ReadonlyArray<unknown>
    readonly refuse: () => void
    readonly said: () => string
    readonly named: (name: string) => ReadonlyArray<HTMLButtonElement>
  },
  never,
  Scope.Scope
> {
  const asked: Array<unknown> = []
  vi.stubGlobal(
    "Worker",
    class {
      postMessage(request: unknown) {
        asked.push(request)
      }
      terminate() {}
    }
  )
  localStorage.setItem("progress:v1:org_prairie:mem_dana:upload", kept)
  const session = sessionStandIn(memberOf({ ...memberStart, id: "mem_dana", account: "mem_dana" }))
  const registry = yield* registryOnTestClock({
    ...registryStart,
    signedIn: O.some(session.signedIn),
    asked: O.some(session.asked),
    endpoints: {
      imports: {
        open: () => Effect.succeed(OpenImports.make({ imports: [], older: 0 })),
        confirmed: () => Effect.succeed([])
      }
    }
  })
  registry.mount(startUpload)
  registry.mount(uploadState)
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      document.body.replaceChildren()
    })
  )
  const step = React.createElement(UploadStep, { canImport: true, viewOnly: false, offlineOffer: null })
  ReactDOM.flushSync(() => root.render(React.createElement(RegistryContext.Provider, { value: registry }, step)))
  yield* settle
  return {
    asked,
    refuse: () =>
      ReactDOM.flushSync(() => {
        registry.set(uploadState, refused)
        registry.set(uploadProblem, O.some("Another file was turned away."))
      }),
    said: () => document.body.textContent,
    named: (name) =>
      A.filter(
        A.fromIterable(document.querySelectorAll("button")),
        (button) => button.getAttribute("aria-label") === name || button.textContent === name
      )
  }
})

// Breaks when the kept file is offered beside its own question, the press loses the sheet's name on the way to the
// reader, or what was said of another file outlives the press.
it.effect(
  "asks for a sheet in Continue's place, and reads the one pressed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { asked, named, refuse, said } = yield* drawn()
    expect(named("Continue stock.xlsx")).toHaveLength(1)
    refuse()
    yield* settle
    expect(named("Continue stock.xlsx")).toEqual([])
    expect(said()).toContain("Another file was turned away.")
    const [stock] = named("Read sheet Stock")
    assertDefined(stock)
    ReactDOM.flushSync(() => stock.click())
    yield* settle
    expect(asked).toEqual([expect.objectContaining({ file, sheet: "Stock" })])
    expect(said()).not.toContain("Another file was turned away.")
  })
)

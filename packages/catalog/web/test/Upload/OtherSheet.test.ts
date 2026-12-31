/**
 * The refusal of a workbook's sheet with the other sheets under it, drawn in a browser's document: the words, where
 * the keyboard goes, and what a press reads.
 *
 * @packageDocumentation
 */

// @vitest-environment jsdom
import { RegistryContext } from "@effect/atom-react"
import { expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as Scope from "effect/Scope"

import * as React from "react"
import * as ReactDOM from "react-dom"
import * as ReactDOMClient from "react-dom/client"

import { fileProblem } from "@inventory/catalog-contract/Staging/values/FileProblem.value"
import { SheetSummary } from "@inventory/catalog-domain/Reading/values/SheetSummary.value"
import * as UploadState from "@inventory/catalog-web/Upload/Upload.state"
import { UploadProblems } from "@inventory/catalog-web/Upload/UploadProblems.component"
import { uploadState } from "@inventory/catalog-web/Upload/UploadProgress.atoms"
import { RefusedWorkbook } from "@inventory/catalog-web/Upload/values/RefusedWorkbook.value"

import { registryOnTestClock, registryStart } from "../support/catalog.ts"

const file = new File(["a"], "stock.xlsx")
const workbook = RefusedWorkbook.make({
  file,
  sheets: [
    SheetSummary.make({ name: "Movements", position: 1, visibility: "visible", rowCount: 10_001 }),
    SheetSummary.make({ name: "Stock", position: 2, visibility: "hidden", rowCount: 20 })
  ]
})
const problem = fileProblem.tooManyRows({
  fileName: "stock.xlsx",
  sheet: O.some("Movements"),
  rows: 10_000,
  limit: 3_000
})

interface Drawn {
  readonly read: ReadonlyArray<{ readonly file: File; readonly sheet: O.Option<string> }>
  readonly buttons: () => ReadonlyArray<HTMLButtonElement>
}

/** The step's problems on a page whose last upload was refused, with or without sheets to choose from. */
const drawn = Effect.fnUntraced(function* (input: {
  readonly workbook: O.Option<RefusedWorkbook>
  readonly canImport: boolean
}): Effect.fn.Return<Drawn, never, Scope.Scope> {
  const registry = yield* registryOnTestClock({ ...registryStart, endpoints: {} })
  const root = ReactDOMClient.createRoot(document.body.appendChild(document.createElement("div")))
  yield* Effect.addFinalizer(() =>
    Effect.sync(() => {
      ReactDOM.flushSync(() => root.unmount())
      document.body.replaceChildren()
    })
  )
  registry.mount(uploadState)
  registry.set(uploadState, UploadState.State.cases.Refused.make({ problem, workbook: input.workbook }))
  const read: Array<{ readonly file: File; readonly sheet: O.Option<string> }> = []
  const screen = React.createElement(UploadProblems, {
    canImport: input.canImport,
    onRead: (chosen) => read.push(chosen)
  })
  ReactDOM.flushSync(() => root.render(React.createElement(RegistryContext.Provider, { value: registry }, screen)))
  return { read, buttons: () => A.fromIterable(document.querySelectorAll("button")) }
})

// Breaks when the refusal gives way to the question, a sheet or its count is left out, or a press reads another sheet.
it.effect(
  "keeps the refusal, names each sheet with its rows and reads the one pressed",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { buttons, read } = yield* drawn({ workbook: O.some(workbook), canImport: true })
    const said = document.body.textContent
    expect(said).toContain('The sheet "Movements" of "stock.xlsx" has 10,000 rows. Up to 3,000 can be imported')
    expect(said).toContain("“stock.xlsx” has 2 sheets with rows. Only the one you choose is read.")
    expect(said).toContain("Movements · 10,001 rows")
    expect(said).toContain("Stock (hidden) · 20 rows")
    // The file box had the keyboard and was taken away while the file was read.
    expect(document.activeElement?.textContent).toBe("Which sheet has your items?")
    const stock = A.findFirst(buttons(), (button) => button.getAttribute("aria-label") === "Read sheet Stock")
    assertTrue(O.isSome(stock))
    ReactDOM.flushSync(() => stock.value.click())
    expect(read).toEqual([{ file, sheet: O.some("Stock") }])
  })
)

// Breaks when a person who may not import is given a press the server would refuse.
it.effect(
  "reads nothing for a person who may not import",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { buttons } = yield* drawn({ workbook: O.some(workbook), canImport: false })
    expect(A.map(buttons(), ({ disabled }) => disabled)).toEqual([true, true])
  })
)

// Breaks when the question is asked of a file with no other sheet.
it.effect(
  "asks nothing where the refusal lists no sheets",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, never, Scope.Scope> {
    const { buttons } = yield* drawn({ workbook: O.none(), canImport: true })
    expect([buttons().length, document.querySelector("h2")]).toEqual([0, null])
    expect(document.body.textContent).toContain("Split it into files of up to 3,000 rows")
  })
)

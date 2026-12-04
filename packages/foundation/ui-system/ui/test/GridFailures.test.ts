/**
 * What the data grid says when the browser or a callback the screen gave refuses a step: the grid's own sentence for
 * the step, with what to do, and the failure type in the log at Warn. A thrown error's text can include a provider's
 * message or a path, so the test checks the rendered log for the fixture text.
 *
 * @packageDocumentation
 */

import { afterEach, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Formatter from "effect/Formatter"
import * as Logger from "effect/Logger"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { throwInTest } from "@beep/test-throw"

import { dataGridFeatures } from "@inventory/ui/components/data-grid/data-grid-features"
import type { ClipboardNotice } from "@inventory/ui/components/data-grid/data-grid-types"
import { settle } from "@inventory/ui/components/data-grid/data-grid-utils"

import { makeTable } from "./support/Table.twin.ts"

class Part extends S.Opaque<Part, { readonly brand: unique symbol }>()(
  S.Struct({ name: S.String.annotateKey({ description: "The part's name" }) }).annotate({
    description: "A row of the grid the failures are tried on"
  })
) {}

/** What a provider's error can say, which the person must never read. */
const leaked = "EACCES: /srv/clipboard-bridge/token=abc123"

/** Each line the tests log, with the failure type taken from the rendered annotations. */
const logged = vi.fn<(level: string, said: unknown, errorType: unknown) => void>()

const keeping = Logger.map(Logger.formatStructured, (line) => {
  expect(Formatter.formatJson(line)).not.toContain(leaked)
  logged(line.level, line.message, line.annotations["error.type"])
})

/** A new row, as a screen's `createRow` makes one. */
const blank = (): Part => Part.make({ name: "" })

const grid = (options: { readonly notify: (notice: ClipboardNotice) => void; readonly createRow: () => Part }) =>
  makeTable({
    features: dataGridFeatures,
    data: [Part.make({ name: "Brass Stool" })],
    columns: [{ id: "name", accessorFn: (part: Part) => part.name }],
    onClipboardNotice: options.notify,
    createRow: options.createRow
  })

/** The browser's clipboard, refusing as a browser does when the page may not use it. */
const refusingClipboard = () =>
  vi.stubGlobal("navigator", {
    clipboard: {
      writeText: (): never => throwInTest(new DOMException(leaked, "NotAllowedError")),
      readText: (): never => throwInTest(new DOMException(leaked, "NotAllowedError"))
    }
  })

afterEach(() => {
  vi.unstubAllGlobals()
  logged.mockClear()
})

it.layer(Logger.layer([keeping]))("a step of the grid's that is refused", (it) => {
  it.effect(
    "says what to do after a refused copy or cut and logs the failure type",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      refusingClipboard()
      const notify = vi.fn<(notice: ClipboardNotice) => void>()
      const table = grid({ notify, createRow: blank })
      table.selectAllDataCells()
      yield* table.copySelectedCells()
      yield* table.cutSelectedCells()
      const copied = "The cells were not copied. Allow this page to use the clipboard, then copy again."
      const cut = "The cells were not cut. Allow this page to use the clipboard, then cut again."
      expect(notify.mock.calls).toStrictEqual([
        [{ variant: "error", message: copied }],
        [{ variant: "error", message: cut }]
      ])
      expect(logged.mock.calls).toStrictEqual([
        ["WARN", copied, "@inventory/ui/GridActionFailed"],
        ["WARN", cut, "@inventory/ui/GridActionFailed"]
      ])
    })
  )

  it.effect(
    "says a refused clipboard read on paste in the grid's words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      refusingClipboard()
      const notify = vi.fn<(notice: ClipboardNotice) => void>()
      const table = grid({ notify, createRow: blank })
      table.setFocusedCell("0", "name")
      yield* table.pasteCells()
      expect(notify.mock.calls).toStrictEqual([
        [{ variant: "error", message: "Nothing was pasted. Allow this page to use the clipboard, then paste again." }]
      ])
    })
  )

  it.effect(
    "says a paste whose new rows the screen could not make in the grid's words, and pastes nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const notify = vi.fn<(notice: ClipboardNotice) => void>()
      const table = grid({ notify, createRow: () => throwInTest(new Error(leaked)) })
      table.setFocusedCell("0", "name")
      // What the clipboard held, kept by the paste dialog that asked whether to add rows for it.
      table.setPasteDialog({ open: true, rowsNeeded: 2, clipboardText: "Oak\nPine\nAsh" })
      yield* table.pasteCells({ expandRows: true })
      expect(notify.mock.calls).toStrictEqual([
        [{ variant: "error", message: "Nothing was pasted: the rows it needs were not added. Try the paste again." }]
      ])
      expect(A.map(table.getRowModel().rows, (row) => row.original.name)).toStrictEqual(["Brass Stool"])
    })
  )

  it.effect(
    "says a callback that throws with the grid's sentence, and keeps the screen's own failure words",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const thrown = yield* settle(
        (): number => throwInTest(new TypeError(leaked)),
        "The row was not added. Try again."
      ).pipe(Effect.result)
      const failed = yield* settle(() => Effect.fail("That name is taken."), "The row was not added.").pipe(
        Effect.result
      )
      expect(thrown).toStrictEqual(Result.fail("The row was not added. Try again."))
      expect(failed).toStrictEqual(Result.fail("That name is taken."))
      expect(logged.mock.calls).toStrictEqual([
        ["WARN", "The row was not added. Try again.", "@inventory/ui/GridActionFailed"]
      ])
    })
  )
})

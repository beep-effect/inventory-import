/**
 * The PDF tools' page runs over scripted tools: `measurePage` reads a rendered raster, `renderPng` writes beside the
 * requested path, `pageWords` reads `-bbox-layout` blocks, `inkCoverage` covers base ink with dilated marked ink, an
 * invalid request is refused before any tool runs, and a run that never exits stops at the timeout.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSome, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import type { InkCoverage, RasterMetrics, TextBlock } from "@beep/pdf-tools/PdfToolsModels"
import {
  InkCoverageRequest,
  PageTextRequest,
  PdfPageRef,
  PdfToolsConfig,
  PngRequest,
  RasterRequest
} from "@beep/pdf-tools/PdfToolsModels"

import { fakeTools } from "./support/fakeTools.ts"

describe("@beep/pdf-tools measurePage", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "measures a rendered page: ink box, purity, and the largest black square",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const metrics = yield* (yield* PdfTools).measurePage(
          RasterRequest.make({ pdfPath: "sheets.pdf", page: 2, dpi: 300, antiAlias: false })
        )
        strictEqual(metrics.width, 6)
        strictEqual(metrics.height, 4)
        assertSome(
          O.map(metrics.inkBox, (box) => [box.minX, box.minY, box.maxX, box.maxY]),
          [1, 0, 5, 3]
        )
        strictEqual(
          metrics.inkPixels,
          11,
          "9 black + 1 gray (luma 128 counts as ink at the default threshold) + red (luma 76)"
        )
        strictEqual(metrics.impurePixels, 2)
        strictEqual(metrics.chromaPixels, 1)
        strictEqual(metrics.largestBlackSquare, 3)
        const args = A.flatMap(A.take(tools.scripted.spawns, 1), (spawn) => spawn.args)
        expect(args).toContain("-aa")
        expect(A.take(args, 6)).toEqual(["-r", "300", "-f", "2", "-l", "2"])
      })
    )

    it.effect(
      "rejects an invalid raster request before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, RasterMetrics, PdfTools> {
        const before = A.length(tools.scripted.spawns)
        const error = yield* Effect.flip(
          (yield* PdfTools).measurePage(
            RasterRequest.make({ pdfPath: "x.pdf", page: 0, dpi: 300, antiAlias: true }, { disableChecks: true })
          )
        )
        strictEqual(error.reason, "InvalidRequest")
        strictEqual(A.length(tools.scripted.spawns), before)
      })
    )
  })
})

describe("@beep/pdf-tools renderPng", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "renders a PNG next to the requested path",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const out = yield* (yield* PdfTools).renderPng(
          PngRequest.make({ pdfPath: "sheets.pdf", page: 1, dpi: 72, outputPath: "/tmp/x/page-1.png" })
        )
        strictEqual(out, "/tmp/x/page-1.png")
        const args = A.flatMap(A.take(tools.scripted.spawns, 1), (spawn) => spawn.args)
        assertSome(A.head(args), "-png")
        assertSome(A.last(args), "/tmp/x/page-1")
      })
    )
  })
})

describe("@beep/pdf-tools pageWords", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "parses -bbox-layout blocks: words by space, lines by newline, entities decoded, empty blocks dropped",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const blocks = yield* (yield* PdfTools).pageWords(PageTextRequest.make({ pdfPath: "reviewed.pdf", page: 2 }))
        expect(A.map(blocks, (block) => block.text)).toEqual(["Rotate A&B\n<left> é—\"'", "(all sheets)"])
        expect(A.map(blocks, (block) => [block.rect.xMin, block.rect.yMin, block.rect.xMax, block.rect.yMax])).toEqual([
          [72, 84.5, 238.25, 108],
          [72, 724.82, 208.16, 734.07]
        ])
        const args = A.flatMap(A.take(tools.scripted.spawns, 1), (spawn) => spawn.args)
        expect(A.take(args, 5)).toEqual(["-bbox-layout", "-f", "2", "-l", "2"])
      })
    )

    it.effect(
      "reports Parse when the output has no page",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<TextBlock>, PdfTools> {
        const error = yield* Effect.flip(
          (yield* PdfTools).pageWords(PageTextRequest.make({ pdfPath: "broken.pdf", page: 1 }))
        )
        strictEqual(error.reason, "Parse")
        strictEqual(error.message, "pdftotext -bbox-layout output has no page.")
      })
    )

    it.effect(
      "refuses a block with a nonnumeric coordinate instead of returning a malformed rectangle",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ReadonlyArray<TextBlock>, PdfTools> {
        const error = yield* Effect.flip(
          (yield* PdfTools).pageWords(PageTextRequest.make({ pdfPath: "invalid-coordinate.pdf", page: 1 }))
        )
        strictEqual(error.reason, "Parse")
        strictEqual(error.message, "A pdftotext block has no numeric xMin.")
      })
    )
  })
})

describe("@beep/pdf-tools inkCoverage", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })

  /** A request comparing page 3 of sheets.pdf with page 1 of a marked PDF. */
  const request = (coverage: { readonly dilatePx: number; readonly markedPdf: string }) =>
    InkCoverageRequest.make({
      base: PdfPageRef.make({ pdfPath: "sheets.pdf", page: 3 }),
      marked: PdfPageRef.make({ pdfPath: coverage.markedPdf, page: 1 }),
      dpi: 36,
      dilatePx: coverage.dilatePx
    })

  /** The arguments of the first raster run whose output prefix ends as given. */
  const rasterArgsOf = (prefix: string) =>
    A.findFirst(tools.scripted.spawns, (spawn) => O.exists(A.last(spawn.args), Str.endsWith(prefix))).pipe(
      O.map((spawn) => spawn.args)
    )

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "covers base ink with the dilated marked ink, rasterising both pages without anti-aliasing",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const pdfTools = yield* PdfTools
        const coverage = yield* pdfTools.inkCoverage(request({ dilatePx: 1, markedPdf: "reviewed.pdf" }))
        expect(
          [coverage.baseInkPixels, coverage.coveredPixels, coverage.markedInkPixels],
          "the shifted stroke covers all three stroke pixels; the dot at (6,2) is two rows from (7,0)"
        ).toEqual([4, 3, 3])
        strictEqual(coverage.coverage, 0.75)
        const exact = yield* pdfTools.inkCoverage(request({ dilatePx: 0, markedPdf: "reviewed.pdf" }))
        expect([exact.coveredPixels, exact.coverage]).toEqual([0, 0])
        const wide = yield* pdfTools.inkCoverage(request({ dilatePx: 2, markedPdf: "reviewed.pdf" }))
        strictEqual(wide.coverage, 1)
        assertSome(O.map(rasterArgsOf("/base"), A.take(9)), [
          "-r",
          "36",
          "-f",
          "3",
          "-l",
          "3",
          "-singlefile",
          "-aa",
          "no"
        ])
        assertSome(
          O.map(rasterArgsOf("/marked"), (args) => A.take(A.drop(args, 2), 2)),
          ["-f", "1"]
        )
      })
    )

    it.effect(
      "counts base ink outside a smaller marked raster as uncovered",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const coverage = yield* (yield* PdfTools).inkCoverage(request({ dilatePx: 1, markedPdf: "small.pdf" }))
        expect(
          [coverage.baseInkPixels, coverage.coveredPixels, coverage.markedInkPixels],
          "the marked dot at (1,1) dilates over (0..2, 0..2) but the raster stops at 2 × 2"
        ).toEqual([4, 1, 1])
        strictEqual(coverage.coverage, 0.25)
      })
    )

    it.effect(
      "rejects a negative dilation before spawning",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, InkCoverage, PdfTools> {
        const before = A.length(tools.scripted.spawns)
        const error = yield* Effect.flip(
          (yield* PdfTools).inkCoverage(
            InkCoverageRequest.make(
              {
                base: PdfPageRef.make({ pdfPath: "sheets.pdf", page: 3 }),
                marked: PdfPageRef.make({ pdfPath: "reviewed.pdf", page: 1 }),
                dpi: 36,
                dilatePx: -1
              },
              { disableChecks: true }
            )
          )
        )
        strictEqual(error.reason, "InvalidRequest")
        strictEqual(A.length(tools.scripted.spawns), before)
      })
    )

    it.effect(
      "reports zero coverage for a blank base page without dividing by zero",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError, PdfTools> {
        const coverage = yield* (yield* PdfTools).inkCoverage(
          InkCoverageRequest.make({
            base: PdfPageRef.make({ pdfPath: "blank.pdf", page: 1 }),
            marked: PdfPageRef.make({ pdfPath: "reviewed.pdf", page: 1 }),
            dpi: 36,
            dilatePx: 0
          })
        )
        expect([coverage.baseInkPixels, coverage.coveredPixels, coverage.markedInkPixels]).toEqual([0, 0, 3])
        strictEqual(coverage.coverage, 0)
      })
    )
  })
})

describe("@beep/pdf-tools when the tool never exits", () => {
  const hanging = PdfTools.makeLayer(PdfToolsConfig.make({ timeoutMillis: 5_000 })).pipe(
    Layer.provide(ScriptedSpawner.make(() => ({ hang: true })).layer),
    Layer.provideMerge(Layer.merge(MemoryFileSystem.layer, Path.layer))
  )

  it.layer(hanging, { timeout: "30 seconds" })((it) => {
    it.effect(
      "stops the run at the configured timeout and reports ToolFailed",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, string, PdfTools> {
        const fiber = yield* (yield* PdfTools)
          .pageText(PageTextRequest.make({ pdfPath: "sheets.pdf", page: 1 }))
          .pipe(Effect.flip, Effect.forkChild)
        yield* TestClock.adjust("4 seconds")
        expect(fiber.pollUnsafe()).toBeUndefined()
        yield* TestClock.adjust("2 seconds")
        const error = yield* Fiber.join(fiber)
        strictEqual(error.reason, "ToolFailed")
        strictEqual(error.message, "pdftotext timed out after 5000 ms while extracting the text of page 1.")
      })
    )
  })
})

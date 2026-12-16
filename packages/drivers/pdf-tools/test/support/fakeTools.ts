/**
 * The PDF tools over scripted tools and an in-memory file system: each run is recorded, `rsvg-convert` writes a pdf-lib
 * document with one page an SVG, `pdftoppm` writes a fixture raster, `pdftotext -bbox-layout` prints a fixture page,
 * and each pinned fontconfig file is kept for a test to read.
 *
 * @packageDocumentation
 */

import * as NodePath from "@effect/platform-node/NodePath"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import type * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import * as Redacted from "effect/Redacted"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as ChildProcess from "effect/process/ChildProcess"
import * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"
import type * as CommandLine from "effect/process/CommandLine"

import { PDFDocument } from "pdf-lib"

import type { ScriptResult, SpawnRequest } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsConfig } from "@beep/pdf-tools/PdfToolsModels"

import { ascii, blackSquareGrayAndRedPixelPpm, whitePpmInkedAt } from "./pdfBytes.ts"

/** An 8 x 4 base page: a three-pixel stroke and a dot. */
export const baseStrokeAndDotPpm = whitePpmInkedAt({
  width: 8,
  height: 4,
  inked: [
    [1, 1],
    [2, 1],
    [3, 1],
    [6, 2]
  ]
})

/** An 8 x 4 marked page: the stroke shifted one row down, and a dot two rows from the base dot. */
export const markedShiftedStrokePpm = whitePpmInkedAt({
  width: 8,
  height: 4,
  inked: [
    [1, 2],
    [2, 2],
    [7, 0]
  ]
})

/** A 2 x 2 marked page with one dot. */
export const smallMarkedPpm = whitePpmInkedAt({ width: 2, height: 2, inked: [[1, 1]] })

/** An 8 x 4 page with no ink. */
export const blankPpm = whitePpmInkedAt({ width: 8, height: 4, inked: [] })

/** A `pdftotext -bbox-layout` page of two flows, with entities, an empty block and a second block. */
export const bboxLayout = `<!DOCTYPE html><html xmlns="http://www.w3.org/1999/xhtml"><body><doc>
  <page width="612.000000" height="792.000000">
    <flow>
      <block xMin="72.000000" yMin="84.500000" xMax="238.250000" yMax="108.000000">
        <line xMin="72.000000" yMin="84.500000" xMax="238.250000" yMax="94.000000">
          <word xMin="72.000000" yMin="84.500000" xMax="101.000000" yMax="94.000000">Rotate</word>
          <word xMin="104.000000" yMin="84.500000" xMax="140.000000" yMax="94.000000">A&amp;B</word>
        </line>
        <line xMin="72.000000" yMin="98.000000" xMax="200.000000" yMax="108.000000">
          <word xMin="72.000000" yMin="98.000000" xMax="120.000000" yMax="108.000000">&lt;left&gt;</word>
          <word xMin="122.000000" yMin="98.000000" xMax="140.000000" yMax="108.000000">&#233;&#x2014;&quot;&apos;</word>
        </line>
      </block>
      <block xMin="10" yMin="10" xMax="20" yMax="20"><line xMin="10" yMin="10" xMax="20" yMax="20"></line></block>
    </flow>
    <flow>
      <block xMin="72" yMin="724.82" xMax="208.16" yMax="734.07">
        <line xMin="72" yMin="724.82" xMax="208.16" yMax="734.07"><word xMin="72" yMin="724.82" xMax="208.16" yMax="734.07">(all</word><word xMin="72" yMin="724.82" xMax="208.16" yMax="734.07">sheets)</word></line>
      </block>
    </flow>
  </page>
</doc></body></html>
`

/** A word of a command line as the child receives it. */
export const wordText = (word: CommandLine.Word): string => (Redacted.isRedacted(word) ? Redacted.value(word) : word)

/** The PDF `rsvg-convert` would write: one Letter page an SVG, its header relabelled for a versioned format. */
const fakeRsvgPdf = Effect.fnUntraced(function* (output: {
  readonly pageCount: number
  readonly format: string
}): Effect.fn.Return<Uint8Array> {
  const doc = yield* Effect.promise(() => PDFDocument.create({ updateMetadata: false }))
  for (const _ of A.range(1, output.pageCount)) doc.addPage([612, 792])
  const bytes = yield* Effect.promise(() => doc.save({ useObjectStreams: false }))
  if (Str.startsWith("pdf1.")(output.format)) bytes.set(ascii(`%PDF-${Str.slice("pdf".length)(output.format)}`), 0)
  return bytes
})

/** The raster `pdftoppm` writes for an output prefix and the source PDF it was given. */
const rasterFor = (raster: { readonly prefix: string; readonly source: O.Option<string> }): Uint8Array =>
  Str.endsWith("/base")(raster.prefix)
    ? O.exists(raster.source, Str.endsWith("blank.pdf"))
      ? blankPpm
      : baseStrokeAndDotPpm
    : Str.endsWith("/marked")(raster.prefix)
      ? O.exists(raster.source, Str.endsWith("small.pdf"))
        ? smallMarkedPpm
        : markedShiftedStrokePpm
      : blackSquareGrayAndRedPixelPpm

/** The PDF `rsvg-convert` writes at its `--output`: "not a pdf" when an input is named `no-header.svg`. */
const writeRsvgOutput = (run: {
  readonly fs: FileSystem.FileSystem
  readonly args: ReadonlyArray<string>
}): Effect.Effect<void, PlatformError.PlatformError> => {
  const inputs = A.drop(run.args, 4)
  return O.match(O.all({ output: A.get(run.args, 3), format: A.get(run.args, 1) }), {
    onNone: () => Effect.void,
    onSome: ({ output, format }) =>
      A.some(inputs, Str.endsWith("no-header.svg"))
        ? run.fs.writeFileString(output, "not a pdf")
        : fakeRsvgPdf({ pageCount: A.length(inputs), format }).pipe(
            Effect.flatMap((bytes) => run.fs.writeFile(output, bytes))
          )
  })
}

/** The raster `pdftoppm` writes at its output prefix. */
const writeRaster = (run: {
  readonly fs: FileSystem.FileSystem
  readonly args: ReadonlyArray<string>
}): Effect.Effect<void, PlatformError.PlatformError> =>
  O.match(A.last(run.args), {
    onNone: () => Effect.void,
    onSome: (prefix) =>
      run.fs.writeFile(`${prefix}.ppm`, rasterFor({ prefix, source: A.get(run.args, A.length(run.args) - 2) }))
  })

/** The files a scripted tool writes before it answers; other tools write none. */
const writeOutputs = (run: {
  readonly fs: FileSystem.FileSystem
  readonly command: string
  readonly args: ReadonlyArray<string>
}): Effect.Effect<void, PlatformError.PlatformError> =>
  run.command === "rsvg-convert"
    ? writeRsvgOutput(run)
    : run.command === "pdftoppm" && !A.contains(run.args, "-png")
      ? writeRaster(run)
      : Effect.void

/** The page `pdftotext -bbox-layout` prints for a source PDF. */
const bboxLayoutFor = (source: string): string =>
  Str.endsWith("broken.pdf")(source)
    ? "<html>no pages</html>"
    : Str.endsWith("invalid-coordinate.pdf")(source)
      ? Str.replace('xMin="72.000000"', 'xMin="not-a-number"')(bboxLayout)
      : bboxLayout

/** The script every tool answers with: a failing exit when the setup asks for one, else success. */
const scriptFor =
  (exit: number) =>
  (spawn: SpawnRequest): ScriptResult.Encoded =>
    exit !== 0
      ? { exit, stderr: "tool stderr" }
      : spawn.command === "pdftotext" && A.contains(spawn.args, "-bbox-layout")
        ? O.match(A.get(spawn.args, A.length(spawn.args) - 2), {
            onNone: () => ({}),
            onSome: (source) => ({ stdout: bboxLayoutFor(source) })
          })
        : {}

/** The tools over scripted tools, their recorded runs, and the pinned fontconfig files they were given. */
export interface FakeTools {
  readonly layer: Layer.Layer<PdfTools | FileSystem.FileSystem | Path.Path>
  readonly scripted: ScriptedSpawner
  readonly fontconfigs: ReadonlyArray<string>
}

/** The scripted tools: every tool exits with the setup's code, and the tools run under the setup's configuration. */
export const fakeTools = (setup: { readonly exit: number; readonly config: PdfToolsConfig }): FakeTools => {
  const scripted = ScriptedSpawner.make(scriptFor(setup.exit))
  const fontconfigs: Array<string> = []
  const writing = Layer.effect(
    ChildProcessSpawner.ChildProcessSpawner,
    Effect.gen(function* () {
      const answering = yield* ChildProcessSpawner.ChildProcessSpawner
      const fs = yield* FileSystem.FileSystem
      return ChildProcessSpawner.make(
        Effect.fnUntraced(function* (command): Effect.fn.Return<
          ChildProcessSpawner.ChildProcessHandle,
          PlatformError.PlatformError,
          Scope.Scope
        > {
          if (ChildProcess.isStandardCommand(command)) {
            const fontconfig = O.fromNullishOr(command.options.env).pipe(
              O.flatMap(R.get("FONTCONFIG_FILE")),
              O.flatMap(O.fromNullishOr)
            )
            yield* O.match(fontconfig, {
              onNone: () => Effect.void,
              onSome: (file) =>
                fs.readFileString(wordText(file)).pipe(
                  Effect.map((text) => {
                    fontconfigs.push(text)
                  })
                )
            })
            yield* writeOutputs({ fs, command: command.command, args: A.map(command.args, wordText) })
          }
          return yield* answering.spawn(command)
        })
      )
    })
  )
  const layer = PdfTools.makeLayer(setup.config).pipe(
    Layer.provide(writing),
    Layer.provide(scripted.layer),
    Layer.provideMerge(Layer.merge(MemoryFileSystem.layer, NodePath.layer))
  )
  return { layer, scripted, fontconfigs }
}

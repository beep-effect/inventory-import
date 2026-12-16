/**
 * `svgToPdf` over scripted tools: every SVG page in one `rsvg-convert` run with the requested version stamped, a PDF
 * 1.4 request refused before any tool runs, a missing PDF header reported, pinned fonts run under a fontconfig file
 * that sees only their directory, and a non-zero exit reported with its stderr.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertNone, assertSome, assertTrue, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as PlatformError from "effect/PlatformError"
import * as R from "effect/Record"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"

import type { SpawnRecord } from "@beep/commands/ScriptedSpawner"
import { PdfTools } from "@beep/pdf-tools/PdfTools"
import type { PdfToolsError } from "@beep/pdf-tools/PdfToolsError"
import type { SvgToPdfResult } from "@beep/pdf-tools/PdfToolsModels"
import {
  FontFamilyAlias,
  PdfFont,
  PdfToolsConfig,
  PinnedFontconfigRequest,
  PinnedFonts,
  SvgToPdfRequest
} from "@beep/pdf-tools/PdfToolsModels"
import { pinnedFontconfig } from "@beep/pdf-tools/PinnedFontconfig"

import { fakeTools } from "./support/fakeTools.ts"

type Failure = PdfToolsError | PlatformError.PlatformError

type Needs = PdfTools | FileSystem.FileSystem | Path.Path | Scope.Scope

/** The runs whose arguments start with a directory. */
const runsWithArgsIn =
  (spawns: ReadonlyArray<SpawnRecord>) =>
  (dir: string): ReadonlyArray<SpawnRecord> =>
    A.filter(spawns, (spawn) => A.some(spawn.args, Str.startsWith(dir)))

/** The runs whose arguments or environment name a directory. */
const runsNaming =
  (spawns: ReadonlyArray<SpawnRecord>) =>
  (dir: string): ReadonlyArray<SpawnRecord> =>
    A.filter(
      spawns,
      (spawn) =>
        A.some(spawn.args, Str.includes(dir)) ||
        O.exists(O.fromNullishOr(spawn.env), (env) =>
          A.some(R.values(env), (value) => O.exists(O.fromNullishOr(value), Str.includes(dir)))
        )
    )

/** An environment variable of a run. */
const envOf =
  (spawn: SpawnRecord) =>
  (name: string): O.Option<string> =>
    O.fromNullishOr(spawn.env).pipe(O.flatMap(R.get(name)), O.flatMap(O.fromNullishOr))

/** How many times a pattern occurs in a text. */
const countOf =
  (pattern: RegExp) =>
  (text: string): number =>
    A.length(A.fromIterable(Str.matchAll(pattern)(text)))

describe("@beep/pdf-tools svgToPdf", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })
  const runsInOwnTempDir = (dir: string) => runsWithArgsIn(tools.scripted.spawns)(dir)

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "converts every SVG page in one rsvg-convert run, in page order, and stamps the requested version",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const out = path.join(dir, "sheets.pdf")
        const svgPaths = [path.join(dir, "c.svg"), path.join(dir, "a.svg"), path.join(dir, "b.svg")]
        const pdfTools = yield* PdfTools
        const result = yield* pdfTools.svgToPdf(SvgToPdfRequest.make({ svgPaths, outputPath: out }))
        strictEqual(result.pageCount, 3)
        strictEqual(result.outputPath, out)
        const written = yield* fs.readFile(out)
        strictEqual(written.byteLength, result.bytes)
        strictEqual(
          new TextDecoder().decode(written.subarray(0, 9)),
          "%PDF-1.6\n",
          "rsvg-convert wrote %PDF-1.7 for the unversioned format; the driver relabels it"
        )
        const runs = runsInOwnTempDir(dir)
        strictEqual(A.length(runs), 1)
        const [run] = runs
        assertDefined(run)
        strictEqual(run.command, "rsvg-convert")
        expect(A.take(run.args, 3)).toEqual(["--format", "pdf", "--output"])
        assertTrue(A.get(run.args, 3).pipe(O.exists(Str.endsWith("converted.pdf"))))
        expect(A.drop(run.args, 4)).toEqual(svgPaths)
        assertSome(envOf(run)("SOURCE_DATE_EPOCH"), "0")
        strictEqual(run.extendEnv, true)
        const structure = yield* pdfTools.inspect(out)
        strictEqual(structure.headerVersion, "1.6")
        strictEqual(A.length(structure.pages), 3)
        expect(structure.undecodableStreams).toEqual([])
      })
    )

    it.effect(
      "converts a single SVG at its versioned format",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const out = path.join(dir, "one.pdf")
        const svg = path.join(dir, "a.svg")
        const result = yield* (yield* PdfTools).svgToPdf(
          SvgToPdfRequest.make({ svgPaths: [svg], outputPath: out, pdfVersion: "1.4", sourceDateEpoch: 86_400 })
        )
        strictEqual(result.pageCount, 1)
        strictEqual(new TextDecoder().decode((yield* fs.readFile(out)).subarray(0, 8)), "%PDF-1.4")
        const runs = runsInOwnTempDir(dir)
        strictEqual(A.length(runs), 1)
        const [run] = runs
        assertDefined(run)
        expect(A.take(run.args, 3)).toEqual(["--format", "pdf1.4", "--output"])
        expect(A.drop(run.args, 4)).toEqual([svg])
        assertSome(envOf(run)("SOURCE_DATE_EPOCH"), "86400")
      })
    )

    it.effect(
      "refuses several SVGs at PDF 1.4 before any tool runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<
        void,
        Failure | SvgToPdfResult | Cause.NoSuchElementError,
        Needs
      > {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const svgPaths = [path.join(dir, "a.svg"), path.join(dir, "b.svg")]
        const outputPath = path.join(dir, "out.pdf")
        expect(() => SvgToPdfRequest.make({ svgPaths, outputPath, pdfVersion: "1.4" })).toThrow()
        const error = yield* Effect.flip(
          (yield* PdfTools).svgToPdf(
            SvgToPdfRequest.make({ svgPaths, outputPath, pdfVersion: "1.4" }, { disableChecks: true })
          )
        )
        strictEqual(error.reason, "InvalidRequest")
        const refusal = yield* Effect.fromOption(error.cause)
        assertTrue(Str.isNonEmpty(refusal), "the refusal carries the schema's own words as its cause")
        expect(runsInOwnTempDir(dir)).toEqual([])
      })
    )

    it.effect(
      "reports Parse and writes nothing when rsvg-convert output has no PDF header",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | SvgToPdfResult, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const out = path.join(dir, "out.pdf")
        const error = yield* Effect.flip(
          (yield* PdfTools).svgToPdf(
            SvgToPdfRequest.make({
              svgPaths: [path.join(dir, "a.svg"), path.join(dir, "no-header.svg")],
              outputPath: out
            })
          )
        )
        strictEqual(error.reason, "Parse")
        strictEqual(error.message, "rsvg-convert wrote no %PDF-1.x header.")
        const written = yield* fs.exists(out)
        strictEqual(written, false)
      })
    )
  })
})

describe("@beep/pdf-tools svgToPdf with pinned fonts", () => {
  const tools = fakeTools({ exit: 0, config: PdfToolsConfig.make({}) })
  const runsInOwnTempDir = (dir: string) => runsNaming(tools.scripted.spawns)(dir)

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "runs rsvg-convert under a fontconfig file that sees only the pinned directory",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const fontDir = path.join(dir, "fonts & co")
        yield* fs.makeDirectory(fontDir)
        yield* (yield* PdfTools).svgToPdf(
          SvgToPdfRequest.make({
            svgPaths: [path.join(dir, "a.svg")],
            outputPath: path.join(dir, "out.pdf"),
            fonts: O.some(
              PinnedFonts.make({
                directory: fontDir,
                families: [FontFamilyAlias.make({ requested: "Arial", family: "Liberation Sans" })]
              })
            )
          })
        )
        const runs = runsInOwnTempDir(dir)
        strictEqual(A.length(runs), 1)
        const [run] = runs
        assertDefined(run)
        assertTrue(envOf(run)("FONTCONFIG_FILE").pipe(O.exists(Str.endsWith("fonts.conf"))))
        assertSome(envOf(run)("SOURCE_DATE_EPOCH"), "0")
        const pinnedDir = `<dir>${Str.replace("&", "&amp;")(fontDir)}</dir>`
        const config = A.findFirst(tools.fontconfigs, Str.includes(pinnedDir))
        // The only <dir> is the pinned one, XML-escaped; no <include> pulls in the system config.
        assertSome(O.map(config, countOf(/<dir>/g)), 1)
        assertTrue(config.pipe(O.exists((text) => !Str.includes("<include")(text))))
        assertTrue(
          config.pipe(
            O.exists(
              Str.includes(
                `<test name="family" qual="any"><string>Arial</string></test><edit name="family" mode="assign" binding="strong"><string>Liberation Sans</string></edit>`
              )
            )
          )
        )
      })
    )

    it.effect(
      "refuses a pinned font directory that does not exist, before any tool runs",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, Failure | SvgToPdfResult, Needs> {
        const fs = yield* FileSystem.FileSystem
        const path = yield* Path.Path
        const dir = yield* fs.makeTempDirectoryScoped()
        const missing = path.join(dir, "missing-fonts")
        const error = yield* Effect.flip(
          (yield* PdfTools).svgToPdf(
            SvgToPdfRequest.make({
              svgPaths: [path.join(dir, "a.svg")],
              outputPath: path.join(dir, "out.pdf"),
              fonts: O.some(PinnedFonts.make({ directory: missing, families: [] }))
            })
          )
        )
        strictEqual(error.reason, "InvalidRequest")
        expect(runsInOwnTempDir(dir)).toEqual([])
        expect(A.filter(tools.fontconfigs, Str.includes(missing))).toEqual([])
      })
    )
  })

  it.effect(
    "writes the pinned fontconfig for every alias",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PdfToolsError> {
      const config = yield* pinnedFontconfig(
        PinnedFontconfigRequest.make({
          fonts: PinnedFonts.make({
            directory: "/fonts",
            families: [
              FontFamilyAlias.make({ requested: "Arial", family: "Arial" }),
              FontFamilyAlias.make({ requested: "Times New Roman", family: "Times New Roman" })
            ]
          }),
          cacheDirectory: "/cache"
        })
      )
      assertTrue(Str.includes("<cachedir>/cache</cachedir>")(config))
      strictEqual(countOf(/<match target="pattern">/g)(config), 2)
      strictEqual(PdfFont.make({ name: "QWERTY+TimesNewRomanPSMT", embedded: true }).baseName, "TimesNewRomanPSMT")
      strictEqual(PdfFont.make({ name: "Helvetica", embedded: false }).baseName, "Helvetica")
    })
  )
})

describe("@beep/pdf-tools svgToPdf when the tool exits non-zero", () => {
  const tools = fakeTools({ exit: 3, config: PdfToolsConfig.make({}) })

  it.layer(tools.layer, { timeout: "30 seconds" })((it) => {
    it.effect(
      "reports ToolFailed with stderr",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SvgToPdfResult, PdfTools> {
        const error = yield* Effect.flip(
          (yield* PdfTools).svgToPdf(SvgToPdfRequest.make({ svgPaths: ["a.svg"], outputPath: "out.pdf" }))
        )
        strictEqual(error.reason, "ToolFailed")
        assertSome(error.cause, "tool stderr")
        assertNone(error.cause.pipe(O.filter(Str.isEmpty)))
      })
    )
  })
})

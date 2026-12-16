/**
 * The Tesseract page OCR engine over a scripted child-process layer and an in-memory file system: it probes the
 * binary once, reads a page with the requested languages, flags blank and faint pages, fails only the page on a crash,
 * a timeout, an output limit or an image it cannot stage, and detects a page's script.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import {
  assertInclude,
  assertNone,
  assertSome,
  assertTrue,
  assertUndefined,
  deepStrictEqual,
  strictEqual
} from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Fiber from "effect/Fiber"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Path from "effect/Path"
import type * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import * as TestClock from "effect/testing/TestClock"

import type { SpawnScript } from "@beep/commands/ScriptedSpawner"
import { ScriptedSpawner } from "@beep/commands/ScriptedSpawner"
import type { PageOcrError } from "@beep/file-processing/PageOcr/PageOcr"
import type { PageImageMediaType, PageOcrResult } from "@beep/file-processing/PageOcr/PageOcrSchema"
import { PageImage, PageOcrRequest } from "@beep/file-processing/PageOcr/PageOcrSchema"
import { decodeTestOperationIdentifiers } from "@beep/file-processing/test"
import * as MemoryFileSystem from "@beep/memory-file-system/MemoryFileSystem"
import type { TesseractEngineShape } from "@beep/tesseract/Tesseract"
import { TESSERACT_ENGINE_ID, makeTesseractPageOcrEngine } from "@beep/tesseract/Tesseract"
import { TesseractConfig } from "@beep/tesseract/TesseractModels"
import { getSomesStruct } from "@beep/utils/Option"

import { tsvHeader, tsvWord } from "./support/tsv.ts"

const listLangsOutput = 'List of available languages in "/usr/share/tessdata/" (2):\neng\nosd\n'

/** Tesseract's English model, which the scripted tesseract reads as an ordinary page. */
const englishModel = "eng"

/** Whether a recognising call's `-l` argument, which the scripted tesseract reads as the page's kind, is the word. */
const languageIs =
  (word: string) =>
  (args: ReadonlyArray<string>): boolean =>
    A.get(args, 3).pipe(O.exists((language) => language === word))

/** What a recognising call prints for the page its `-l` argument names. */
const pageOutput = (args: ReadonlyArray<string>): string =>
  A.join(
    languageIs("blank")(args)
      ? [tsvHeader]
      : languageIs("faint")(args)
        ? [tsvHeader, tsvWord({ block: 1, paragraph: 1, line: 1, confidence: "30", text: "smudge" })]
        : [
            tsvHeader,
            tsvWord({ block: 1, paragraph: 1, line: 1, confidence: "90", text: "Synthetic" }),
            tsvWord({ block: 1, paragraph: 1, line: 1, confidence: "80", text: "page" })
          ],
    "\n"
  )

/** A scripted tesseract: the version, the language list, script detection, and a page chosen by its `-l` value. */
const tesseractScript =
  (setup: { readonly version: string; readonly listLangsExit: number }): SpawnScript =>
  (spawn) => {
    const answers: ReadonlyArray<readonly [(args: ReadonlyArray<string>) => boolean, ReturnType<SpawnScript>]> = [
      [A.contains("--version"), { stdout: setup.version }],
      [A.contains("--list-langs"), { exit: setup.listLangsExit, stdout: listLangsOutput }],
      [
        A.contains("--psm"),
        { stdout: "Page number: 0\nOrientation in degrees: 0\nScript: Han\nScript confidence: 3.10\n" }
      ],
      [languageIs("crash"), { exit: 134 }],
      [languageIs("hang"), { hang: true }]
    ]
    return A.findFirst(answers, ([calls]) => calls(spawn.args)).pipe(
      O.match({ onNone: () => ({ stdout: pageOutput(spawn.args) }), onSome: ([, answer]) => answer })
    )
  }

const standardScript = tesseractScript({ version: "tesseract 5.5.3\n leptonica-1.85.0\n", listLangsExit: 0 })

/** The in-memory file system and POSIX paths every engine here runs over. */
const memoryFiles = Layer.merge(MemoryFileSystem.layer, Path.layer)

/** The engine built over a scripted tesseract and the given file system. */
const engineOver = Effect.fnUntraced(function* (setup: {
  readonly spawner: ScriptedSpawner
  readonly config: TesseractConfig
  readonly files: typeof memoryFiles
}): Effect.fn.Return<TesseractEngineShape, PageOcrError, Scope.Scope> {
  const services = yield* Layer.build(setup.spawner.layer.pipe(Layer.merge(setup.files)))
  return yield* makeTesseractPageOcrEngine(setup.config).pipe(Effect.provideContext(services))
})

/** The engine over the standard scripted tesseract and an empty in-memory volume. */
const standardEngine = (config: TesseractConfig): Effect.Effect<TesseractEngineShape, PageOcrError, Scope.Scope> =>
  engineOver({ spawner: ScriptedSpawner.make(standardScript), config, files: memoryFiles })

/** A page image whose bytes the scripted tesseract never reads. */
const pageImage = Effect.fnUntraced(function* (
  mediaType: PageImageMediaType
): Effect.fn.Return<PageImage, S.SchemaError> {
  const { digest } = yield* decodeTestOperationIdentifiers()
  return PageImage.make({ bytes: new Uint8Array([1, 2, 3]), digest, dpi: 300, mediaType })
})

/** A one-page read request with the given languages, media type and output limit. */
const pageRequest = Effect.fnUntraced(function* (page: {
  readonly languages: ReadonlyArray<string>
  readonly mediaType: PageImageMediaType
  readonly maxOutputChars: O.Option<number>
}): Effect.fn.Return<PageOcrRequest, S.SchemaError> {
  const { artifactId, digest, operationId } = yield* decodeTestOperationIdentifiers()
  const image = yield* pageImage(page.mediaType)
  return PageOcrRequest.make({
    image,
    languages: page.languages,
    operationId,
    pageCount: 1,
    pageNumber: 1,
    sourceArtifactId: artifactId,
    sourceDigest: digest,
    textFormat: "PlainText",
    ...getSomesStruct({ maxOutputChars: page.maxOutputChars })
  })
})

/** A plain PNG page request with the given languages. */
const pngRequest = (languages: ReadonlyArray<string>): Effect.Effect<PageOcrRequest, S.SchemaError> =>
  pageRequest({ languages, mediaType: "image/png", maxOutputChars: O.none() })

describe("makeTesseractPageOcrEngine", () => {
  it.effect(
    "probes the binary for its version and installed language models",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError, Scope.Scope> {
      const engine = yield* standardEngine(TesseractConfig.make({}))
      const unversioned = yield* engineOver({
        spawner: ScriptedSpawner.make(tesseractScript({ version: "", listLangsExit: 0 })),
        config: TesseractConfig.make({}),
        files: memoryFiles
      })

      strictEqual(engine.identity.engineId, TESSERACT_ENGINE_ID)
      strictEqual(engine.identity.family, "Tesseract")
      strictEqual(engine.identity.version, "tesseract 5.5.3")
      deepStrictEqual(engine.installedLanguages, ["eng", "osd"])
      strictEqual(unversioned.identity.version, "unknown")
    })
  )

  it.effect(
    "fails construction when the binary is missing or cannot list its models",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, TesseractEngineShape, Scope.Scope> {
      const missing = yield* engineOver({
        spawner: ScriptedSpawner.make(() => ScriptedSpawner.notFound("tesseract")),
        config: TesseractConfig.make({}),
        files: memoryFiles
      }).pipe(Effect.flip)
      const unlisted = yield* engineOver({
        spawner: ScriptedSpawner.make(tesseractScript({ version: "tesseract 5.5.3\n", listLangsExit: 1 })),
        config: TesseractConfig.make({}),
        files: memoryFiles
      }).pipe(Effect.flip)

      strictEqual(missing.reason, "EngineUnavailable")
      strictEqual(missing.message, "Tesseract is not available on this host.")
      strictEqual(unlisted.reason, "EngineUnavailable")
      strictEqual(unlisted.message, "Tesseract could not list its language models.")
    })
  )

  it.effect(
    "reads a page with the requested languages and reports its mean confidence",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError | S.SchemaError, Scope.Scope> {
      const spawner = ScriptedSpawner.make(standardScript)
      const engine = yield* engineOver({ spawner, config: TesseractConfig.make({}), files: memoryFiles })

      const pngPage = yield* pngRequest(["chi_sim", "eng"])
      const jpegPage = yield* pageRequest({ languages: [], mediaType: "image/jpeg", maxOutputChars: O.none() })
      const tiffPage = yield* pageRequest({
        languages: [englishModel],
        mediaType: "image/tiff",
        maxOutputChars: O.none()
      })
      const result = yield* engine.recognizePage(pngPage)
      yield* engine.recognizePage(jpegPage)
      yield* engine.recognizePage(tiffPage)
      const { digest } = yield* decodeTestOperationIdentifiers()
      const calls = A.filter(spawner.spawns, (spawn) => A.contains(spawn.args, "tsv"))

      strictEqual(result.text, "Synthetic page")
      assertTrue(O.fromUndefinedOr(result.confidence).pipe(O.exists((value) => Math.abs(value - 0.85) < 1e-10)))
      deepStrictEqual(result.warnings, [])
      strictEqual(result.engine.engineId, TESSERACT_ENGINE_ID)
      strictEqual(result.imageDigest, digest)
      strictEqual(result.textFormat, "PlainText")
      deepStrictEqual(
        A.map(calls, (call) => A.drop(call.args, 1)),
        [
          ["-", "-l", "chi_sim+eng", "tsv"],
          ["-", "-l", "eng", "tsv"],
          ["-", "-l", "eng", "tsv"]
        ]
      )
      deepStrictEqual(
        A.map(calls, (call) => A.takeRight(Str.split(A.join(A.take(call.args, 1), ""), "."), 1)),
        [["png"], ["jpg"], ["tif"]]
      )
    })
  )

  it.effect(
    "flags blank and low-confidence pages instead of failing them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError | S.SchemaError, Scope.Scope> {
      const engine = yield* standardEngine(TesseractConfig.make({}))
      const blankPage = yield* pngRequest(["blank"])
      const faintPage = yield* pngRequest(["faint"])

      const blank = yield* engine.recognizePage(blankPage)
      const faint = yield* engine.recognizePage(faintPage)

      strictEqual(blank.text, "")
      assertUndefined(blank.confidence)
      deepStrictEqual(blank.warnings, ["EmptyOutput"])
      strictEqual(faint.text, "smudge")
      assertTrue(O.fromUndefinedOr(faint.confidence).pipe(O.exists((value) => Math.abs(value - 0.3) < 1e-10)))
      deepStrictEqual(faint.warnings, ["LowConfidence"])
    })
  )

  it.effect(
    "fails only the page on a crash, an output limit or an image it cannot stage",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError | S.SchemaError | PageOcrResult, Scope.Scope> {
      const engine = yield* standardEngine(TesseractConfig.make({}))
      const unstageable = yield* engineOver({
        spawner: ScriptedSpawner.make(standardScript),
        config: TesseractConfig.make({}),
        files: Layer.merge(
          MemoryFileSystem.layerWith(
            {},
            {
              faults: {
                makeTempDirectoryScoped: () =>
                  Effect.fail(
                    MemoryFileSystem.failure("PermissionDenied", { method: "makeTempDirectoryScoped", path: "/tmp" })
                  )
              }
            }
          ),
          Path.layer
        )
      })

      const crashPage = yield* pngRequest(["crash"])
      const shortLimitPage = yield* pageRequest({
        languages: [englishModel],
        mediaType: "image/png",
        maxOutputChars: O.some(3)
      })
      const longLimitPage = yield* pageRequest({
        languages: [englishModel],
        mediaType: "image/png",
        maxOutputChars: O.some(200)
      })
      const englishPage = yield* pngRequest(["eng"])

      const crashed = yield* engine.recognizePage(crashPage).pipe(Effect.flip)
      const overLimit = yield* engine.recognizePage(shortLimitPage).pipe(Effect.flip)
      const withinLimit = yield* engine.recognizePage(longLimitPage)
      const unstaged = yield* unstageable.recognizePage(englishPage).pipe(Effect.flip)
      const afterCrash = yield* engine.recognizePage(englishPage)

      strictEqual(crashed.reason, "RecognitionFailed")
      assertInclude(crashed.message, "status 134")
      strictEqual(overLimit.reason, "OutputLimitExceeded")
      strictEqual(overLimit.pageNumber, 1)
      strictEqual(withinLimit.text, "Synthetic page")
      strictEqual(unstaged.reason, "RecognitionFailed")
      strictEqual(unstaged.message, "The page image could not be staged for Tesseract.")
      strictEqual(afterCrash.text, "Synthetic page")
    })
  )

  it.effect(
    "fails a page that outlives the per-page timeout",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError | S.SchemaError | PageOcrResult, Scope.Scope> {
      const impatient = yield* standardEngine(TesseractConfig.make({ pageTimeoutMillis: 300 }))
      const request = yield* pngRequest(["hang"])

      const fiber = yield* impatient.recognizePage(request).pipe(Effect.flip, Effect.forkChild)
      yield* TestClock.adjust("301 millis")
      const timedOut = yield* Fiber.join(fiber)

      strictEqual(timedOut.reason, "RecognitionTimedOut")
    })
  )

  it.effect(
    "detects the script of a page and yields none when detection fails",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, PageOcrError | S.SchemaError, Scope.Scope> {
      const engine = yield* standardEngine(TesseractConfig.make({}))
      const failing = yield* engineOver({
        spawner: ScriptedSpawner.make((spawn) =>
          A.contains(spawn.args, "--psm") ? { exit: 1 } : standardScript(spawn)
        ),
        config: TesseractConfig.make({}),
        files: memoryFiles
      })
      const image = yield* pageImage("image/png")

      const detected = yield* engine.detectScript(image)
      const undetected = yield* failing.detectScript(image)

      assertSome(detected, "Han")
      assertNone(undetected)
    })
  )
})

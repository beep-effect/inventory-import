/**
 * The Tesseract output readers and the language planner: every script ends in English, a plan reports the models it
 * misses, the language list and the script are read from Tesseract's text, and a TSV becomes lines, paragraphs and a
 * mean confidence.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome, assertTrue, deepStrictEqual, strictEqual } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import type * as S from "effect/Schema"

import { TesseractConfig, TesseractScript } from "@beep/tesseract/TesseractModels"
import {
  parseTesseractLanguages,
  parseTesseractScript,
  parseTesseractTsv,
  planTesseractLanguages,
  tesseractLanguagesForScript
} from "@beep/tesseract/TesseractOutput"

import { tsvHeader, tsvWord, tsvWordOnPage } from "./support/tsv.ts"

describe("TesseractConfig", () => {
  it.effect(
    "applies the documented defaults when made and when decoded",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const config = TesseractConfig.make({})
      const decoded = yield* TesseractConfig.decodeEffect({})

      deepStrictEqual(config, decoded)
      strictEqual(config.tesseractPath, "tesseract")
      strictEqual(config.pageTimeoutMillis, 60_000)
    })
  )
})

describe("tesseractLanguagesForScript", () => {
  it("routes every script to language models that end in the English fallback", () => {
    const routed = A.map(TesseractScript.literals, tesseractLanguagesForScript)

    deepStrictEqual(
      A.map(routed, (languages) => A.takeRight(languages, 1)),
      A.map(routed, () => ["eng"])
    )
    deepStrictEqual(tesseractLanguagesForScript("Latin"), ["eng"])
    deepStrictEqual(tesseractLanguagesForScript("Han"), ["chi_sim", "chi_tra", "eng"])
    deepStrictEqual(tesseractLanguagesForScript("Katakana"), ["jpn", "eng"])
    deepStrictEqual(tesseractLanguagesForScript("Hangul"), ["kor", "eng"])
  })
})

describe("planTesseractLanguages", () => {
  it("plans languages from the detected script and reports missing models", () => {
    const undetected = planTesseractLanguages(O.none(), ["eng", "osd"])
    const chineseWithoutModels = planTesseractLanguages(O.some("Han"), ["eng", "osd"])
    const chineseWithModels = planTesseractLanguages(["chi_sim", "chi_tra", "eng"])(O.some("Han"))
    const nothingInstalled = planTesseractLanguages(O.none(), [])

    deepStrictEqual(undetected.selected, ["eng"])
    deepStrictEqual(undetected.missing, [])
    assertNone(undetected.script)
    assertSome(chineseWithoutModels.script, "Han")
    deepStrictEqual(chineseWithoutModels.requested, ["chi_sim", "chi_tra", "eng"])
    deepStrictEqual(chineseWithoutModels.selected, ["eng"])
    deepStrictEqual(chineseWithoutModels.missing, ["chi_sim", "chi_tra"])
    deepStrictEqual(chineseWithModels.selected, ["chi_sim", "chi_tra", "eng"])
    deepStrictEqual(nothingInstalled.selected, [])
    deepStrictEqual(nothingInstalled.missing, ["eng"])
  })
})

describe("parseTesseractLanguages and parseTesseractScript", () => {
  it("reads the language list and the detected script", () => {
    deepStrictEqual(
      parseTesseractLanguages('List of available languages in "/usr/share/tessdata/" (2):\neng\n\n osd \n'),
      ["eng", "osd"]
    )
    assertSome(parseTesseractScript("Rotate: 0\nScript: Han\nScript confidence: 3.1\n"), "Han")
    assertNone(parseTesseractScript("Script: Klingon\n"))
    assertNone(parseTesseractScript("Too few characters. Skipping this page\n"))
  })
})

describe("parseTesseractTsv", () => {
  it("rebuilds lines, paragraphs and the mean confidence from TSV", () => {
    const reading = parseTesseractTsv(
      A.join(
        [
          tsvHeader,
          "4\t1\t1\t1\t1\t0\t0\t0\t9\t9\t-1\t",
          tsvWord({ block: 1, paragraph: 1, line: 1, confidence: "90", text: "First" }),
          tsvWord({ block: 1, paragraph: 1, line: 1, confidence: "80", text: "line" }),
          tsvWord({ block: 1, paragraph: 1, line: 2, confidence: "70", text: "second" }),
          tsvWord({ block: 1, paragraph: 1, line: 2, confidence: "96.5", text: "   " }),
          tsvWord({ block: 1, paragraph: 2, line: 1, confidence: "not-a-number", text: "next\tparagraph" }),
          tsvWordOnPage({ page: 2, block: 1, paragraph: 1, line: 1, confidence: "88", text: "second" }),
          tsvWordOnPage({ page: 2, block: 1, paragraph: 1, line: 1, confidence: "88", text: "frame" }),
          "5\ttruncated"
        ],
        "\n"
      )
    )
    const blank = parseTesseractTsv(`${tsvHeader}\n`)

    // A second frame repeating block 1, paragraph 1, line 1 lands on its own line.
    strictEqual(reading.text, "First line\nsecond\n\nnext\tparagraph\n\nsecond frame")
    strictEqual(reading.wordCount, 6)
    // (90 + 80 + 70 + 0 + 88 + 88) / 6 / 100
    assertTrue(reading.meanConfidence.pipe(O.exists((mean) => Math.abs(mean - 0.6933333333) < 1e-9)))
    strictEqual(blank.text, "")
    strictEqual(blank.wordCount, 0)
    assertNone(blank.meanConfidence)
  })
})

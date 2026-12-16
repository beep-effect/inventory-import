/**
 * Reading what Tesseract prints, and planning which language models to ask it for: the installed models from
 * `--list-langs`, the script from orientation and script detection, and a page's text and confidence from its TSV.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { UnitInterval } from "@beep/schema/UnitInterval"

import { TesseractLanguagePlan, TesseractPageReading, TesseractScript } from "./TesseractModels.schema.ts"

const englishModel = "eng"
const scriptPrefix = "Script:"
const wordLevel = "5"
const whitespace = /\s+/

/** The words of a text, split on whitespace, without the empty pieces its edges leave. */
const wordsOf = (text: string): ReadonlyArray<string> => A.filter(Str.split(text, whitespace), Str.isNonEmpty)

/** The one word a text holds, none when it holds no word or several. */
const singleWord = (text: string): O.Option<string> =>
  A.match(wordsOf(text), {
    onEmpty: () => O.none(),
    onNonEmpty: (words) => (A.length(words) === 1 ? O.some(A.headNonEmpty(words)) : O.none())
  })

/**
 * Language models that read a script, in the order Tesseract should load them.
 *
 * **Details**
 *
 * Every list ends in English, so a page in a script whose own models are missing still gets a Latin reading.
 *
 * **Example** (Models for Chinese and Latin pages)
 *
 * ```ts
 * import { tesseractLanguagesForScript } from "@beep/tesseract/TesseractOutput"
 *
 * tesseractLanguagesForScript("Han") // => ["chi_sim", "chi_tra", "eng"]
 * tesseractLanguagesForScript("Latin") // => ["eng"]
 * ```
 *
 * @category getters
 */
export const tesseractLanguagesForScript: (script: TesseractScript) => ReadonlyArray<string> = TesseractScript.match({
  Latin: () => [englishModel],
  Han: () => ["chi_sim", "chi_tra", englishModel],
  Japanese: () => ["jpn", englishModel],
  Hiragana: () => ["jpn", englishModel],
  Katakana: () => ["jpn", englishModel],
  Hangul: () => ["kor", englishModel],
  Cyrillic: () => ["rus", englishModel],
  Arabic: () => ["ara", englishModel],
  Hebrew: () => ["heb", englishModel],
  Greek: () => ["ell", englishModel],
  Devanagari: () => ["hin", englishModel]
})

/**
 * Choose the installed language models for a detected script, falling back to English.
 *
 * **Details**
 *
 * An undetected script requests English alone. Requested models that are not installed are reported in `missing`
 * instead of failing the read; `selected` keeps the installed ones in request order and is empty only when not even
 * English is installed.
 *
 * @category getters
 */
export const planTesseractLanguages: {
  /**
   * Data-last: the installed models first, the detected script after.
   *
   * **Example** (Plan a Chinese page with Chinese models)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { planTesseractLanguages } from "@beep/tesseract/TesseractOutput"
   *
   * planTesseractLanguages(["chi_sim", "chi_tra", "eng"])(O.some("Han")).selected // => ["chi_sim", "chi_tra", "eng"]
   * ```
   */
  (installed: ReadonlyArray<string>): (script: O.Option<TesseractScript>) => TesseractLanguagePlan
  /**
   * Data-first: the detected script, then the installed models.
   *
   * **Example** (Plan a Chinese page without Chinese models)
   *
   * ```ts
   * import * as O from "effect/Option"
   *
   * import { planTesseractLanguages } from "@beep/tesseract/TesseractOutput"
   *
   * planTesseractLanguages(O.some("Han"), ["eng", "osd"]).missing // => ["chi_sim", "chi_tra"]
   * ```
   */
  (script: O.Option<TesseractScript>, installed: ReadonlyArray<string>): TesseractLanguagePlan
} = dual(2, (script: O.Option<TesseractScript>, installed: ReadonlyArray<string>): TesseractLanguagePlan => {
  const requested = O.match(script, {
    onNone: (): ReadonlyArray<string> => [englishModel],
    onSome: tesseractLanguagesForScript
  })
  const isInstalled = (language: string): boolean => A.contains(installed, language)
  return TesseractLanguagePlan.make({
    missing: A.filter(requested, (language) => !isInstalled(language)),
    requested,
    script,
    selected: A.filter(requested, isInstalled)
  })
})

/**
 * Read the installed language models from `tesseract --list-langs` output.
 *
 * **Details**
 *
 * Every line that holds exactly one word is a model; the header line, which holds several, is not.
 *
 * **Example** (Parse the language list)
 *
 * ```ts
 * import { parseTesseractLanguages } from "@beep/tesseract/TesseractOutput"
 *
 * parseTesseractLanguages('List of available languages in "/usr/share/tessdata/" (2):\neng\nosd\n')
 * // => ["eng", "osd"]
 * ```
 *
 * @category converting
 */
export const parseTesseractLanguages = (output: string): ReadonlyArray<string> =>
  A.getSomes(A.map(Str.split(output, "\n"), singleWord))

/**
 * Read the detected script from Tesseract's orientation and script detection output.
 *
 * **Details**
 *
 * The script is the one word after `Script:`; a script this driver does not route, or no such line, is none.
 *
 * **Example** (Parse a detected script)
 *
 * ```ts
 * import * as O from "effect/Option"
 *
 * import { parseTesseractScript } from "@beep/tesseract/TesseractOutput"
 *
 * O.isSome(parseTesseractScript("Rotate: 0\nScript: Han\nScript confidence: 3.1\n")) // => true
 * O.isNone(parseTesseractScript("Script: Klingon\n")) // => true
 * ```
 *
 * @category converting
 */
export const parseTesseractScript = (output: string): O.Option<TesseractScript> =>
  A.findFirst(Str.split(output, "\n"), Str.startsWith(scriptPrefix)).pipe(
    O.flatMap((line) => singleWord(Str.slice(Str.length(scriptPrefix))(line))),
    O.filter((word): word is TesseractScript => TesseractScript.is(word))
  )

/** One word row of Tesseract's TSV: the keys of its line and paragraph, its confidence and its text. */
interface TsvWord {
  readonly confidence: O.Option<number>
  readonly line: string
  readonly paragraph: string
  readonly text: string
}

/** A word row of the TSV, none for a row of another level or one cut short. */
const tsvWordOf = (fields: A.NonEmptyReadonlyArray<string>): O.Option<TsvWord> =>
  A.length(fields) >= 12 && A.headNonEmpty(fields) === wordLevel
    ? O.some({
        confidence: A.get(fields, 10).pipe(O.flatMap(Num.parse), O.filter(Number.isFinite)),
        line: A.join(A.take(A.drop(fields, 1), 4), "."),
        paragraph: A.join(A.take(A.drop(fields, 1), 3), "."),
        text: A.join(A.drop(fields, 11), "\t")
      })
    : O.none()

/** Runs of neighbours that share a key, kept in their order. */
const groupAdjacentBy =
  <T>(keyOf: (item: T) => string) =>
  (items: ReadonlyArray<T>): ReadonlyArray<A.NonEmptyArray<T>> =>
    A.match(items, {
      onEmpty: (): ReadonlyArray<A.NonEmptyArray<T>> => [],
      onNonEmpty: A.groupWith((left, right) => keyOf(left) === keyOf(right))
    })

/** The mean confidence of the words on the zero-to-one scale; a word with no readable score counts as zero. */
const meanConfidenceOf = (words: ReadonlyArray<TsvWord>): O.Option<UnitInterval> =>
  A.isReadonlyArrayNonEmpty(words)
    ? O.some(
        UnitInterval.make(
          Num.clamp({ maximum: 1, minimum: 0 })(
            Num.sumAll(A.getSomes(A.map(words, (word) => word.confidence))) / A.length(words) / 100
          )
        )
      )
    : O.none()

/**
 * Rebuild page text and mean word confidence from Tesseract's TSV output.
 *
 * **Details**
 *
 * Only word rows (level 5) with non-blank text count. Words of one line are joined by a space, lines by a newline, and a
 * blank line separates paragraphs; the page number is part of every grouping key, so the frames of a multi-frame image
 * never merge into one line. The mean confidence is Tesseract's per-word score averaged and scaled from 0-100 to 0-1; a
 * page with no words has none.
 *
 * **Example** (Parse two words on one line)
 *
 * ```ts
 * import { parseTesseractTsv } from "@beep/tesseract/TesseractOutput"
 *
 * const header = "level\tpage_num\tblock_num\tpar_num\tline_num\tword_num\tleft\ttop\twidth\theight\tconf\ttext"
 * const first = "5\t1\t1\t1\t1\t1\t0\t0\t9\t9\t90\tSynthetic"
 * const second = "5\t1\t1\t1\t1\t2\t9\t0\t9\t9\t80\tpage"
 * parseTesseractTsv(`${header}\n${first}\n${second}\n`).text // => "Synthetic page"
 * ```
 *
 * @category converting
 */
export const parseTesseractTsv = (tsv: string): TesseractPageReading => {
  const words = pipe(
    Str.split(tsv, "\n"),
    A.map((row) => tsvWordOf(Str.split(row, "\t"))),
    A.getSomes,
    A.filter((word) => A.isReadonlyArrayNonEmpty(wordsOf(word.text)))
  )
  const lines = A.map(groupAdjacentBy((word: TsvWord) => word.line)(words), (group) => ({
    paragraph: A.headNonEmpty(group).paragraph,
    text: A.join(
      A.map(group, (word) => word.text),
      " "
    )
  }))
  const paragraphs = A.map(
    groupAdjacentBy((line: { readonly paragraph: string; readonly text: string }) => line.paragraph)(lines),
    (group) =>
      A.join(
        A.map(group, (line) => line.text),
        "\n"
      )
  )
  return TesseractPageReading.make({
    text: A.join(paragraphs, "\n\n"),
    wordCount: A.length(words),
    meanConfidence: meanConfidenceOf(words)
  })
}

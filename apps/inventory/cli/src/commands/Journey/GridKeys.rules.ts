/**
 * What `journey grid-keys` types and what it must read back: each case, done on a focused cell of every editor that
 * takes typing, in a plain column and in a column with its own `cell`, and the lines it prints.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Formatter from "effect/Formatter"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { diagnosticPath } from "@beep/cli-help/DiagnosticPath"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "../../../../src/internal/identity.ts"

/**
 * The editors typed on, each the name of a plain column; `<editor>Shown` is the column with its own `cell`.
 *
 * @category constants
 */
// literal-case: the editor columns are named by these keys.
export const editors = ["text", "number", "url", "long"] as const

/** One editor of {@link editors}. */
export type Editor = (typeof editors)[number]

/** One case: what is done on a focused cell, then what each editor must hold, as the list under the grid prints it. */
export interface KeyCase {
  readonly row: string
  readonly does: string
  /** Text typed, or a key pressed (see {@link NamedKey}), one after the other. */
  readonly keys: ReadonlyArray<string>
  /** Whether the edit is then kept: Enter, or Control+Enter in the long-text editor. */
  readonly commit: boolean
  readonly holds: R.ReadonlyRecord<Editor, string>
}

const nbsp = String.fromCharCode(160)

/** What each row holds before it is typed on. */
const untouched: R.ReadonlyRecord<Editor, string> = {
  text: 'string "ab"',
  number: 'number "12"',
  url: 'string "https://a.example"',
  long: 'string "ab"'
}

/**
 * One row per case. A text, number or url editor opens with its value selected, so typing replaces it; the long-text
 * editor opens with the caret after its text.
 *
 * Two outcomes are "as published", not rules. Escape in the long-text editor keeps what was typed: its popover closes
 * and saves, in the published grid too (measured on the grid as it was before any of these changes). And the space
 * row: it is what the published grid stores, measured with its own mechanism
 * (`document.execCommand("insertText", false, " ")` on a selected value in Chromium). A text cell gets a no-break
 * space (the browser's way with a lone space in an editable element), and a number or url cell is emptied. The space case records current browser behavior pending a product decision.
 *
 * @category constants
 */
export const cases: ReadonlyArray<KeyCase> = [
  {
    row: "r1",
    does: "types 56",
    keys: ["56"],
    commit: true,
    holds: { text: 'string "56"', number: 'number "56"', url: 'string "56"', long: 'string "ab56"' }
  },
  {
    row: "r2",
    does: "types -5",
    keys: ["-5"],
    commit: true,
    holds: { text: 'string "-5"', number: 'number "-5"', url: 'string "-5"', long: 'string "ab-5"' }
  },
  {
    row: "r3",
    does: "types a space (as published)",
    keys: [" "],
    commit: true,
    holds: { text: `string "${nbsp}"`, number: 'object "null"', url: 'object "null"', long: 'string "ab "' }
  },
  {
    row: "r4",
    does: "types 5, then Escape (long text as published)",
    keys: ["5", "Escape"],
    commit: false,
    holds: { ...untouched, long: 'string "ab5"' }
  },
  { row: "r5", does: "types 5, then undoes it", keys: ["5", "Control+z"], commit: true, holds: untouched },
  {
    row: "r6",
    does: "presses F2, then types 7",
    keys: ["F2", "7"],
    commit: true,
    holds: {
      text: 'string "ab7"',
      number: 'number "127"',
      url: 'string "https://a.example7"',
      long: 'string "ab7"'
    }
  }
]

/**
 * The pauses between keys, in the order they run. With none a second key follows the first at once, which is
 * where the long-text editor lost the first; 40 ms is a fast typist.
 *
 * @category constants
 */
export const delays: ReadonlyArray<Duration.Duration> = [Duration.zero, Duration.millis(40)]

/**
 * How many cases a whole run types: each case on each editor, in both kinds of column, at both pauses.
 *
 * @category constants
 */
export const caseCount = A.length(cases) * A.length(editors) * 2 * A.length(delays)

/**
 * A key the journey presses rather than types
 *
 * @see {@link NamedKey.Encoded} for the `F2`, `Escape` and `Control+z` keys
 * @category schemas
 */
// literal-case: Playwright key names.
export const NamedKey = LiteralKit(["F2", "Escape", "Control+z"]).pipe(
  $I.annotate("NamedKey", {
    description: "A key the journey presses rather than types"
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

/** One key of {@link NamedKey}. */
export type NamedKey = typeof NamedKey.Type

/** A named key is written as itself. */
export declare namespace NamedKey {
  /**
   * The input representation of `NamedKey`.
   *
   * @see {@link NamedKey} for the schema that checks the `F2`, `Escape` and `Control+z` keys
   * @category models
   */
  export type Encoded = NamedKey
}

/**
 * The key that keeps an edit: Enter keeps a text, number or url editor's value; the long-text editor keeps its value
 * on Control+Enter.
 *
 * @category rules
 */
export const commitKey = (editor: Editor): string => (editor === "long" ? "Control+Enter" : "Enter")

/**
 * The two columns of an editor: the plain one, and the one with its own `cell`.
 *
 * @category rules
 */
export const columnsOf = (editor: Editor): ReadonlyArray<string> => [editor, `${editor}Shown`]

/** One cell typed on, and what it must hold after. */
export interface Typed {
  readonly delay: Duration.Duration
  readonly each: KeyCase
  readonly editor: Editor
  readonly column: string
  /** The list's line for the cell, as it must read: `<row>.<column> <value>`. */
  readonly wanted: string
}

/**
 * Every cell a run types on at one pause, in order: each case, each editor, the plain column then the one with its
 * own `cell`.
 *
 * @category rules
 */
export const typedAt = (delay: Duration.Duration): ReadonlyArray<Typed> =>
  A.flatMap(cases, (each) =>
    A.flatMap(editors, (editor) =>
      A.map(columnsOf(editor), (column) => ({
        delay,
        each,
        editor,
        column,
        wanted: `${each.row}.${column} ${each.holds[editor]}`
      }))
    )
  )

/** What the list showed for a cell, as `null` reads when it showed nothing. */
const shown = (after: O.Option<string>): string => O.getOrElse(after, () => "null")

/**
 * The line printed for a cell typed on: whether it holds exactly what it must, the pause, the case, the column and what
 * the list showed.
 *
 * @category rules
 */
export const resultLine = (input: {
  readonly typed: Typed
  readonly exact: boolean
  readonly after: O.Option<string>
}): string =>
  `${input.exact ? "ok  " : "FAIL"}  ${Duration.toMillis(input.typed.delay)} ms  ${input.typed.each.does} on ${input.typed.column}: ${O.match(
    input.after,
    { onNone: () => "null", onSome: (text) => Formatter.formatJson(text) }
  )}`

/**
 * The failure kept for a cell that does not hold what it must.
 *
 * @category rules
 */
export const wrongLine = (input: { readonly typed: Typed; readonly after: O.Option<string> }): string =>
  `${Duration.toMillis(input.typed.delay)} ms between keys, ${input.typed.each.does} on ${input.typed.each.row}.${input.typed.column}: wanted ${input.typed.wanted}, stored ${shown(input.after)}`

/**
 * The warning that is the app's and not the grid's: index.html preloads the session request, which this page, shown
 * before any sign-in, never makes.
 *
 * @category rules
 */
export const isSessionPreload = (text: string): boolean =>
  Str.includes("/api/v1/identity/session was preloaded using link preload")(text)

/**
 * The failure kept for what the page logged, when it is an error or a warning that is not the session's preload.
 *
 * @category rules
 */
export const loggedLine = (input: { readonly type: string; readonly text: string }): O.Option<string> =>
  A.contains(["error", "warning"], input.type) && !isSessionPreload(input.text)
    ? O.some(`the page logged a ${input.type}: ${input.text}`)
    : O.none()

/**
 * The first line: the browser, its version and the server's port.
 *
 * @category rules
 */
export const headerLine = (input: {
  readonly executablePath: string
  readonly version: string
  readonly port: number
}): string => `grid:keys  ${input.executablePath} ${input.version}, this checkout's server on port ${input.port}`

/**
 * The last line, once every case was typed.
 *
 * @category rules
 */
export const lastLine = (wrong: number): string =>
  wrong === 0
    ? `grid:keys OK  every editor stored what was typed (${caseCount} cases)`
    : `grid:keys FAIL  ${wrong} wrong`

/**
 * The sentence when no browser is at any of the places looked at.
 *
 * @category rules
 */
export const noBrowser = (places: ReadonlyArray<string>): string =>
  `no browser at ${A.join(
    A.map(places, (place) => diagnosticPath({ text: place, file: place })),
    ", "
  )}: set CHROME_PATH to Chromium or Chrome. Nothing was typed.`

/**
 * What a step threw, as the last line says it: an error's own message, or else the value written out.
 *
 * @category rules
 */
export const thrownWords = (thrown: unknown): string => (P.isError(thrown) ? thrown.message : Formatter.format(thrown))

/**
 * The development server's failures, as the last line says them.
 *
 * @category rules
 */
export const stoppedWords = (input: { readonly code: number; readonly said: string }): string =>
  `the development server stopped (exit ${input.code}) before it served: ${input.said}`

/**
 * The development server never said it serves its port.
 *
 * @category rules
 */
export const lateWords = (input: { readonly port: number; readonly said: string }): string =>
  `the development server did not say it serves port ${input.port} in 180 s: ${input.said}`

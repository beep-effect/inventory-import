/**
 * What a rule's findings become when they are printed. A rule hands back typed findings, a tagged union of its own,
 * and never prints; the one renderer here turns them into lines, in order, each for standard output or standard
 * error, and the command prints those. A test reads the findings, and the same lines the person would.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { CheckFailed } from "./Cli.errors.ts"
import { $I } from "./internal/identity.ts"

/**
 * Standard output or standard error
 *
 * **Details**
 *
 * Where a line goes: `Out` is standard output, `Err` standard error.
 *
 * @see {@link Stream.Encoded} for the input alternatives `"Out"` and `"Err"`
 * @category models
 */
export const Stream = LiteralKit(["Out", "Err"]).pipe(
  $I.annotate("Stream", { description: "Standard output or standard error" })
)

export type Stream = typeof Stream.Type

export declare namespace Stream {
  /**
   * The encoded value of `Stream`, written out.
   *
   * @see {@link Stream} for the schema that distinguishes the cases `"Out"` and `"Err"`
   * @category models
   */
  export type Encoded = "Out" | "Err"
}

/**
 * One printed line and the stream it goes to
 *
 * **Details**
 *
 * One printed line (it may hold line breaks: it is one call to print).
 *
 * @see {@link Line.Encoded} for the `to` and `text` fields
 * @see {@link Stream} for the destinations available for `to`
 * @category models
 */
export class Line extends S.Class<Line, { readonly brand: unique symbol }>($I.id("Line"))(
  {
    to: Stream.pipe(S.annotateKey({ description: "Standard output or standard error" })),
    text: S.String.pipe(S.annotateKey({ description: "The text of the line, without its final line break" }))
  },
  { description: "One printed line and the stream it goes to" }
) {}

export declare namespace Line {
  /**
   * The encoded value of `Line`, written out.
   *
   * @see {@link Line} for the schema that checks the `to` and `text` fields
   * @category models
   */
  export interface Encoded {
    readonly to: Stream.Encoded
    readonly text: string
  }
}

/**
 * The lines a rule prints and whether it failed
 *
 * **Details**
 *
 * A rule's findings, rendered: the lines, and whether the rule failed.
 *
 * @see {@link Report.Encoded} for the `lines` and `failed` fields
 * @category models
 */
export class Report extends S.Class<Report, { readonly brand: unique symbol }>($I.id("Report"))(
  {
    lines: S.Array(Line).pipe(S.annotateKey({ description: "The lines to print, in order" })),
    failed: S.Boolean.pipe(S.annotateKey({ description: "Whether the rule found a problem: the exit code is then 1" }))
  },
  { description: "The lines a rule prints and whether it failed" }
) {}

export declare namespace Report {
  /**
   * The encoded value of `Report`, written out.
   *
   * @see {@link Report} for the schema that checks the `lines` and `failed` fields
   * @category models
   */
  export interface Encoded {
    readonly lines: ReadonlyArray<Line.Encoded>
    readonly failed: boolean
  }
}

/**
 * A line for standard output.
 *
 * @category constructors
 */
export const out = (text: string): Line => Line.make({ to: "Out", text })

/**
 * A line for standard error.
 *
 * @category constructors
 */
export const err = (text: string): Line => Line.make({ to: "Err", text })

/**
 * The one renderer: a rule's findings as the lines they print, each by the rule's own `sentence`. A rule failed when
 * any of its findings goes to standard error.
 *
 * @category formatting
 */
export const render =
  <Finding>(sentence: (finding: Finding) => Line) =>
  (findings: ReadonlyArray<Finding>): Report => {
    const lines = A.map(findings, sentence)
    return Report.make({ lines, failed: A.some(lines, (line) => line.to === "Err") })
  }

/**
 * Prints a rule's findings as the script it replaces did, and fails with `CheckFailed` when the rule failed.
 *
 * @category programs
 */
export const emit = <Finding>(sentence: (finding: Finding) => Line) => {
  const toReport = render(sentence)
  return Effect.fn("Report.emit")(function* (findings: ReadonlyArray<Finding>): Effect.fn.Return<number, CheckFailed> {
    const answer = toReport(findings)
    yield* Effect.forEach(
      answer.lines,
      (line) => (line.to === "Out" ? Console.log(line.text) : Console.error(line.text)),
      { concurrency: 1, discard: true }
    )
    if (answer.failed) return yield* CheckFailed.make({})
    return A.length(answer.lines)
  })
}

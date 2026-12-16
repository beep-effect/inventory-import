/**
 * The git-config engine: a lossless, line-oriented scanner producing raw structural records over the source text, and
 * the splice-based edit primitives the `GitConfig` document compiles its surgical edits into. It never imports the
 * public `GitConfig` classes: the document makes its typed errors and models from what it finds here.
 *
 * **Details**
 *
 * The grammar is git-config(5), not generic INI:
 *
 * - `[section]` and `[section "subsection"]` headers; section and variable names are case-insensitive, quoted
 *   subsection names are case-sensitive.
 * - The deprecated dotted form `[section.subsection]` splits at the first dot and lowercases its subsection before
 *   case-sensitive comparisons.
 * - Variable names start with a letter and contain letters, digits and `-`.
 * - A bare `key` line (no `=`) is git's boolean-true shorthand.
 * - Values: unquoted trailing whitespace is discarded, internal whitespace kept verbatim; `"` toggles quoting; `\"`,
 *   `\\`, `\n`, `\t`, `\b` are the recognized escapes; a backslash at end of line continues the value onto the next
 *   line; `#` and `;` start a comment outside quotes.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as MutableList from "effect/MutableList"
import * as MutableRef from "effect/MutableRef"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils/withStatics"

import { $I } from "./identity.ts"

/** Text in lower case: git compares section and variable names this way. */
const LowerCased = S.String.pipe(
  S.decode(SchemaTransformation.toLowerCase()),
  $I.annotate("LowerCased", { description: "Text in lower case, as git compares section and key names." }),
  withStatics((schema) => ({ decodeOption: S.decodeOption(schema) }))
)

/** JSON quoting for a diagnostic that names a value, escapes included. */
const QuotedText = S.fromJsonString(S.String).pipe(
  $I.annotate("QuotedText", { description: "Text quoted as JSON for a diagnostic." }),
  withStatics((schema) => ({ encodeResult: S.encodeResult(schema) }))
)

/**
 * The text in lower case, as git folds section and variable names before it compares them.
 *
 * **Example** (Fold a section name)
 *
 * ```ts
 * import { foldCase } from "./config.ts"
 *
 * foldCase("Remote")
 * // => "remote"
 * ```
 *
 * @category converting
 */
export const foldCase = (text: string): string => A.join(A.getSomes([LowerCased.decodeOption(text)]), "")

// The codes a scanner diagnostic can carry, in the order the public diagnostic schema lists them.
const diagnosticCodes = [
  "InvalidSectionHeader",
  "InvalidKey",
  "InvalidLine",
  "UnterminatedQuote",
  "InvalidEscape",
  "UnexpectedCharacter"
] as const

/**
 * The diagnostic codes the scanner emits.
 *
 * **Example** (Recognize a scanner code)
 *
 * ```ts
 * import { RawDiagnosticCode } from "./config.ts"
 *
 * RawDiagnosticCode.is.InvalidEscape("InvalidEscape")
 * // => true
 * ```
 *
 * @see {@link RawDiagnosticCode.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const RawDiagnosticCode = LiteralKit(diagnosticCodes).pipe(
  $I.annotate("RawDiagnosticCode", { description: "The diagnostic codes the scanner emits." })
)

export type RawDiagnosticCode = typeof RawDiagnosticCode.Type

export declare namespace RawDiagnosticCode {
  /**
   * {@link RawDiagnosticCode} as it is encoded.
   *
   * @see {@link RawDiagnosticCode} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export type Encoded =
    | "InvalidSectionHeader"
    | "InvalidKey"
    | "InvalidLine"
    | "UnterminatedQuote"
    | "InvalidEscape"
    | "UnexpectedCharacter"
}

const RawOffset = S.Finite.pipe(
  $I.annotate("RawOffset", { description: "A character offset or length into the scanned git-config text." })
)

/**
 * One raw scanner diagnostic, positions in character offsets.
 *
 * **Example** (Make a raw scanner diagnostic)
 *
 * ```ts
 * import { RawDiagnostic } from "./config.ts"
 *
 * RawDiagnostic.make({ code: "InvalidKey", message: "bad key", offset: 0, length: 4 }).code
 * // => "InvalidKey"
 * ```
 *
 * @see {@link RawDiagnostic.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RawDiagnostic extends S.Opaque<RawDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: RawDiagnosticCode.pipe(S.annotateKey({ description: "The scanner diagnostic code." })),
    length: RawOffset.pipe(S.annotateKey({ description: "The diagnostic span length." })),
    message: S.String.pipe(S.annotateKey({ description: "The human-readable diagnostic message." })),
    offset: RawOffset.pipe(S.annotateKey({ description: "The diagnostic span's starting character offset." }))
  }).pipe($I.annotate("RawDiagnostic", { description: "One raw scanner diagnostic, positions in character offsets." }))
) {}

export declare namespace RawDiagnostic {
  /**
   * {@link RawDiagnostic} as it is encoded.
   *
   * @see {@link RawDiagnostic} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly code: RawDiagnosticCode.Encoded
    readonly length: number
    readonly message: string
    readonly offset: number
  }
}

/**
 * One raw variable line, possibly continued across lines.
 *
 * **Example** (Make a raw bare-key entry)
 *
 * ```ts
 * import { RawEntry } from "./config.ts"
 *
 * const entry = RawEntry.make({
 *   key: "bare",
 *   keyEnd: 5,
 *   length: 6,
 *   offset: 0,
 *   value: undefined,
 *   valueLength: 0,
 *   valueOffset: -1
 * })
 * entry.valueOffset
 * // => -1
 * ```
 *
 * @see {@link RawEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RawEntry extends S.Opaque<RawEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(S.annotateKey({ description: "The variable name, raw spelling preserved." })),
    keyEnd: RawOffset.pipe(
      S.annotateKey({ description: "Offset just past the key text (where ` = value` inserts for a bare key)." })
    ),
    length: RawOffset.pipe(
      S.annotateKey({ description: "Length through the final line's newline (for whole-line removal)." })
    ),
    offset: RawOffset.pipe(
      S.annotateKey({
        description: "Offset of the entry span, including indentation; inline spans start just after `]`."
      })
    ),
    value: S.UndefinedOr(S.String).pipe(
      S.annotateKey({ description: "The decoded value; `undefined` for the bare boolean-true shorthand." })
    ),
    valueLength: RawOffset.pipe(
      S.annotateKey({
        description: "Length of the raw value region (excludes trailing comment and unquoted trailing whitespace)."
      })
    ),
    valueOffset: RawOffset.pipe(
      S.annotateKey({ description: "Offset of the raw value region's first character; `-1` for a bare key." })
    )
  }).pipe($I.annotate("RawEntry", { description: "One raw variable line, possibly continued across lines." }))
) {}

export declare namespace RawEntry {
  /**
   * {@link RawEntry} as it is encoded.
   *
   * @see {@link RawEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly keyEnd: number
    readonly length: number
    readonly offset: number
    readonly value: string | undefined
    readonly valueLength: number
    readonly valueOffset: number
  }
}

/**
 * One raw section: header spans plus the entries scanned under it.
 *
 * **Example** (Read a scanned raw section)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { scan } from "./config.ts"
 *
 * A.map(scan("[core]\n\tbare = true\n").sections, (section) => section.name)
 * // => ["core"]
 * ```
 *
 * @see {@link RawSection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RawSection extends S.Opaque<RawSection, { readonly brand: unique symbol }>()(
  S.Struct({
    bodyStart: RawOffset.pipe(
      S.annotateKey({ description: "Offset just past the header line's newline, where the section body starts." })
    ),
    bracketLength: RawOffset.pipe(S.annotateKey({ description: "Length of `[...]` inclusive." })),
    bracketOffset: RawOffset.pipe(S.annotateKey({ description: "Offset of the `[`." })),
    contentEnd: RawOffset.pipe(
      S.annotateKey({ description: "Where the section's span ends: the next header's line start, or text end." })
    ),
    entries: S.Array(RawEntry).pipe(
      S.annotateKey({ description: "The entries scanned under this section, in order." })
    ),
    fold: S.Boolean.pipe(
      S.annotateKey({
        description: "True when the subsection came from the deprecated dotted form (already lowercased)."
      })
    ),
    name: S.String.pipe(
      S.annotateKey({ description: "The section name, raw spelling preserved (dotted form already split)." })
    ),
    offset: RawOffset.pipe(S.annotateKey({ description: "Offset of the header's line start." })),
    subsection: S.UndefinedOr(S.String).pipe(
      S.annotateKey({ description: "The decoded subsection name, when present." })
    )
  }).pipe(
    $I.annotate("RawSection", { description: "One raw section: header spans plus the entries scanned under it." })
  )
) {}

export declare namespace RawSection {
  /**
   * {@link RawSection} as it is encoded.
   *
   * @see {@link RawSection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly bodyStart: number
    readonly bracketLength: number
    readonly bracketOffset: number
    readonly contentEnd: number
    readonly entries: ReadonlyArray<RawEntry.Encoded>
    readonly fold: boolean
    readonly name: string
    readonly offset: number
    readonly subsection: string | undefined
  }
}

/**
 * The scanner's result: sections in order plus every diagnostic found.
 *
 * **Example** (Read the scanner result)
 *
 * ```ts
 * import { scan } from "./config.ts"
 *
 * const parsed = scan("[core]\n")
 * parsed.sections.length + parsed.diagnostics.length
 * // => 1
 * ```
 *
 * @see {@link RawParse.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class RawParse extends S.Opaque<RawParse, { readonly brand: unique symbol }>()(
  S.Struct({
    diagnostics: S.Array(RawDiagnostic).pipe(
      S.annotateKey({ description: "Every diagnostic the scanner found, in order." })
    ),
    sections: S.Array(RawSection).pipe(S.annotateKey({ description: "The scanned sections, in source order." }))
  }).pipe(
    $I.annotate("RawParse", { description: "The scanner's result: sections in order plus every diagnostic found." })
  )
) {}

export declare namespace RawParse {
  /**
   * {@link RawParse} as it is encoded.
   *
   * @see {@link RawParse} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly diagnostics: ReadonlyArray<RawDiagnostic.Encoded>
    readonly sections: ReadonlyArray<RawSection.Encoded>
  }
}

/** A section while the scanner still adds entries to it and has not found where it ends. */
interface MutableSection {
  readonly bodyStart: number
  readonly bracketLength: number
  readonly bracketOffset: number
  readonly contentEnd: MutableRef.MutableRef<number>
  readonly entries: MutableList.MutableList<RawEntry>
  readonly fold: boolean
  readonly name: string
  readonly offset: number
  readonly subsection: string | undefined
}

const isWs = (ch: string | undefined): boolean => ch === " " || ch === "\t"
const isNameChar = (ch: string): boolean => /[A-Za-z0-9.-]/.test(ch)
const isKeyChar = (ch: string): boolean => /[A-Za-z0-9-]/.test(ch)

const GitKey = S.String.check(S.isPattern(/^[A-Za-z][A-Za-z0-9-]*$/)).pipe(
  $I.annotate("GitKey", { description: "A Git variable name: a letter followed by letters, digits or hyphens." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * Whether a text is a git variable name: a letter, then letters, digits and `-`.
 *
 * **Example** (Validate a git variable name)
 *
 * ```ts
 * import { isValidKey } from "./config.ts"
 *
 * isValidKey("file-mode")
 * // => true
 * ```
 *
 * @category predicates
 */
export const isValidKey = (text: string): boolean => GitKey.is(text)

const GitSectionName = S.String.check(S.isPattern(/^[A-Za-z0-9.-]+$/)).pipe(
  $I.annotate("GitSectionName", { description: "A Git section name containing letters, digits, hyphens or dots." }),
  withStatics((schema) => ({ is: S.is(schema) }))
)

/**
 * Whether a text is a git section name: letters, digits, `-` and `.`.
 *
 * **Example** (Refuse a section name with a space)
 *
 * ```ts
 * import { isValidSectionName } from "./config.ts"
 *
 * isValidSectionName("remote origin")
 * // => false
 * ```
 *
 * @category predicates
 */
export const isValidSectionName = (text: string): boolean => GitSectionName.is(text)

const isLineEnd: {
  (text: string, offset: number): boolean
  (offset: number): (text: string) => boolean
} = dual(
  2,
  (text: string, offset: number): boolean =>
    offset >= text.length ||
    text[offset] === "\n" ||
    (text[offset] === "\r" && (text[offset + 1] === "\n" || offset + 1 === text.length))
)

const skipToLineEnd: {
  (text: string, from: number): number
  (from: number): (text: string) => number
} = dual(2, (text: string, from: number): number => {
  let i = from
  while (i < text.length && text[i] !== "\n") i += 1
  return i < text.length ? i + 1 : i
})

const skipWs: {
  (text: string, from: number): number
  (from: number): (text: string) => number
} = dual(2, (text: string, from: number): number => {
  let i = from
  while (isWs(text[i])) i += 1
  return i
})

const skipWhile: {
  (text: string, from: number, predicate: (ch: string) => boolean): number
  (from: number, predicate: (ch: string) => boolean): (text: string) => number
} = dual(3, (text: string, from: number, predicate: (ch: string) => boolean): number => {
  let i = from
  while (i < text.length && predicate(Str.slice(i, i + 1)(text))) i += 1
  return i
})

const isCommentStart = (ch: string | undefined): boolean => ch === "#" || ch === ";"

const endsLineOrComment: {
  (text: string, offset: number): boolean
  (offset: number): (text: string) => boolean
} = dual(2, (text: string, offset: number): boolean => isLineEnd(text, offset) || isCommentStart(text[offset]))

const isStrayCarriageReturn: {
  (text: string, offset: number): boolean
  (offset: number): (text: string) => boolean
} = dual(2, (text: string, offset: number): boolean => text[offset] === "\r" && !isLineEnd(text, offset))

const isLineBreakChar = (ch: string | undefined): boolean => ch === "\n" || ch === "\r"

/** What a scan has found so far: the diagnostics, the sections, and the text it reads. */
interface ScanState {
  readonly diagnostics: MutableList.MutableList<RawDiagnostic>
  readonly sections: MutableRef.MutableRef<ReadonlyArray<MutableSection>>
  readonly text: string
}

const closeSection: {
  (sections: ReadonlyArray<MutableSection>, end: number): void
  (end: number): (sections: ReadonlyArray<MutableSection>) => void
} = dual(2, (sections: ReadonlyArray<MutableSection>, end: number): void => {
  const open = O.filter(A.last(sections), (current) => MutableRef.get(current.contentEnd) === -1)
  O.map(open, (current) => MutableRef.set(current.contentEnd, end))
})

const scanHeaderLine: {
  (state: ScanState, lineStart: number, bracketOffset: number): number
  (lineStart: number, bracketOffset: number): (state: ScanState) => number
} = dual(3, (state: ScanState, lineStart: number, bracketOffset: number): number => {
  const header = scanHeader(state.text, lineStart, bracketOffset, state.diagnostics)
  O.map(O.fromUndefinedOr(header.section), (section) => {
    state.sections.pipe(MutableRef.get, closeSection(lineStart))
    const entries = MutableList.make<RawEntry>()
    MutableList.appendAll(entries, O.toArray(header.entry))
    const opened: MutableSection = { ...section, bodyStart: header.next, contentEnd: MutableRef.make(-1), entries }
    MutableRef.update(state.sections, (sections) => A.append(sections, opened))
  })
  return header.next
})

const scanEntryLine: {
  (state: ScanState, lineStart: number, keyStart: number): number
  (lineStart: number, keyStart: number): (state: ScanState) => number
} = dual(3, (state: ScanState, lineStart: number, keyStart: number): number => {
  const scanned = scanEntry(state.text, lineStart, keyStart, state.diagnostics)
  O.map(O.fromUndefinedOr(scanned.entry), (entry) =>
    state.sections.pipe(
      MutableRef.get,
      A.last,
      O.match({
        onNone: () => {
          MutableList.append(
            state.diagnostics,
            RawDiagnostic.make({
              code: "InvalidLine",
              message: `variable "${entry.key}" appears before any section header`,
              offset: lineStart,
              length: scanned.next - lineStart
            })
          )
        },
        onSome: (current) => {
          MutableList.append(current.entries, entry)
        }
      })
    )
  )
  return scanned.next
})

const scanLine: {
  (state: ScanState, lineStart: number): number
  (lineStart: number): (state: ScanState) => number
} = dual(2, (state: ScanState, lineStart: number): number => {
  const text = state.text
  const i = skipWs(text, lineStart === 0 && text[0] === "﻿" ? 1 : lineStart)
  if (isStrayCarriageReturn(text, i)) {
    const next = skipToLineEnd(text, i)
    MutableList.append(
      state.diagnostics,
      RawDiagnostic.make({
        code: "InvalidLine",
        message: "unexpected text after carriage return",
        offset: i,
        length: next - i
      })
    )
    return next
  }
  if (endsLineOrComment(text, i)) return skipToLineEnd(text, i)
  return text[i] === "[" ? scanHeaderLine(state, lineStart, i) : scanEntryLine(state, lineStart, i)
})

const scanLines = (text: string): RawParse => {
  const state: ScanState = {
    diagnostics: MutableList.make<RawDiagnostic>(),
    sections: MutableRef.make<ReadonlyArray<MutableSection>>([]),
    text
  }
  let offset = 0
  while (offset < text.length) offset = scanLine(state, offset)
  const sections = MutableRef.get(state.sections)
  closeSection(sections, text.length)
  return RawParse.make({
    sections: A.map(sections, (section) =>
      RawSection.make({
        ...section,
        contentEnd: MutableRef.get(section.contentEnd),
        entries: MutableList.toArray(section.entries)
      })
    ),
    diagnostics: MutableList.toArray(state.diagnostics)
  })
}

/**
 * Scans a git-config document into raw sections, entries and diagnostics.
 *
 * **Details**
 *
 * It never fails: every malformed shape lands in `diagnostics`, and the document turns a non-empty list into its
 * typed parse error.
 *
 * **Example** (Report an invalid key)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { scan } from "./config.ts"
 *
 * A.map(scan("[core]\n1bad = value\n").diagnostics, (diagnostic) => diagnostic.code)
 * // => ["InvalidKey"]
 * ```
 *
 * @category converting
 */
export const scan = (text: string): RawParse =>
  O.match(Str.indexOf("\0")(text), {
    onNone: () => scanLines(text),
    onSome: (nul) =>
      RawParse.make({
        sections: [],
        diagnostics: [
          RawDiagnostic.make({
            code: "UnexpectedCharacter",
            message: "NUL byte in git-config text",
            offset: nul,
            length: 1
          })
        ]
      })
  })

/** A scanned header: the section it opens, an entry declared inline after `]`, and where scanning goes on. */
interface HeaderScan {
  readonly entry: O.Option<RawEntry>
  readonly next: number
  readonly section: Omit<MutableSection, "bodyStart" | "contentEnd" | "entries"> | undefined
}

/** Where a header being scanned sits, and the list its diagnostics go to. */
interface HeaderContext {
  readonly bracketOffset: number
  readonly diagnostics: MutableList.MutableList<RawDiagnostic>
  readonly lineStart: number
  readonly text: string
}

/** A header the scanner refused: what went wrong, and where. */
interface HeaderRefusal {
  readonly at: number
  readonly code: RawDiagnosticCode
  readonly message: string
}

/** Reports a refused line as one diagnostic over the whole line, and answers the line's end, where scanning goes on. */
const refuseLine: {
  (context: EntryContext, refusal: HeaderRefusal): number
  (refusal: HeaderRefusal): (context: EntryContext) => number
} = dual(2, (context: EntryContext, refusal: HeaderRefusal): number => {
  const next = skipToLineEnd(context.text, refusal.at)
  MutableList.append(
    context.diagnostics,
    RawDiagnostic.make({
      code: refusal.code,
      message: refusal.message,
      offset: context.lineStart,
      length: next - context.lineStart
    })
  )
  return next
})

const headerFailure: {
  (context: HeaderContext, refusal: HeaderRefusal): HeaderScan
  (refusal: HeaderRefusal): (context: HeaderContext) => HeaderScan
} = dual(2, (context: HeaderContext, refusal: HeaderRefusal): HeaderScan => ({
  section: undefined,
  entry: O.none(),
  next: refuseLine(context, refusal)
}))

const malformedHeader: {
  (context: HeaderContext, at: number, message: string): HeaderScan
  (at: number, message: string): (context: HeaderContext) => HeaderScan
} = dual(3, (context: HeaderContext, at: number, message: string): HeaderScan =>
  headerFailure(context, { at, code: "InvalidSectionHeader", message })
)

/** A quoted subsection name read up to its closing quote, or to where the line broke it. */
interface QuotedSubsection {
  readonly closed: boolean
  readonly end: number
  readonly value: string
}

const subsectionCharAt: {
  (text: string, i: number): string | undefined
  (i: number): (text: string) => string | undefined
} = dual(2, (text: string, i: number): string | undefined => (text[i] === "\\" ? text[i + 1] : text[i]))

const subsectionCharWidth: {
  (text: string, i: number): number
  (i: number): (text: string) => number
} = dual(2, (text: string, i: number): number => (text[i] === "\\" ? 2 : 1))

const isSubsectionBody: {
  (text: string, i: number): boolean
  (i: number): (text: string) => boolean
} = dual(2, (text: string, i: number): boolean => i < text.length && !isLineBreakChar(text[i]) && text[i] !== '"')

const scanQuotedSubsection: {
  (text: string, from: number): QuotedSubsection
  (from: number): (text: string) => QuotedSubsection
} = dual(2, (text: string, from: number): QuotedSubsection => {
  let i = from
  let value = ""
  while (isSubsectionBody(text, i)) {
    const ch = subsectionCharAt(text, i)
    if (!P.isString(ch) || isLineBreakChar(ch)) return { value, closed: false, end: i }
    value += ch
    i += subsectionCharWidth(text, i)
  }
  const closed = text[i] === '"'
  return { value, closed, end: closed ? i + 1 : i }
})

/** The name and subsection a header addresses, and whether the subsection came from the dotted form. */
interface HeaderAddress {
  readonly fold: boolean
  readonly name: string
  readonly subsection: string | undefined
}

/** The name and the quoted subsection a header was scanned with. */
interface HeaderNames {
  readonly name: string
  readonly quoted: O.Option<string>
}

const headerAddress = (names: HeaderNames): HeaderAddress =>
  O.match(names.quoted, {
    onSome: (subsection) => ({ name: names.name, subsection, fold: false }),
    onNone: () =>
      O.match(Str.indexOf(".")(names.name), {
        onNone: () => ({ name: names.name, subsection: undefined, fold: false }),
        onSome: (dot) => ({
          name: Str.slice(0, dot)(names.name),
          subsection: foldCase(Str.slice(dot + 1)(names.name)),
          fold: true
        })
      })
  })

const closeHeader: {
  (context: HeaderContext, names: HeaderNames, closeAt: number): HeaderScan
  (names: HeaderNames, closeAt: number): (context: HeaderContext) => HeaderScan
} = dual(3, (context: HeaderContext, names: HeaderNames, closeAt: number): HeaderScan => {
  const { bracketOffset, diagnostics, lineStart, text } = context
  if (text[closeAt] !== "]") return malformedHeader(context, closeAt, "expected ']' to close the section header")
  const entryStart = closeAt + 1
  const i = skipWs(text, entryStart)
  if (isStrayCarriageReturn(text, i)) return malformedHeader(context, i, "unexpected text after carriage return")
  const address = headerAddress(names)
  if (Str.isEmpty(address.name)) return malformedHeader(context, i, "malformed dotted section header")
  const section = { ...address, offset: lineStart, bracketOffset, bracketLength: closeAt - bracketOffset + 1 }
  if (endsLineOrComment(text, i)) return { section, entry: O.none(), next: skipToLineEnd(text, i) }
  const inline = scanEntry(text, entryStart, i, diagnostics)
  return { section, entry: O.fromUndefinedOr(inline.entry), next: inline.next }
})

const scanHeader: {
  (
    text: string,
    lineStart: number,
    bracketOffset: number,
    diagnostics: MutableList.MutableList<RawDiagnostic>
  ): HeaderScan
  (
    lineStart: number,
    bracketOffset: number,
    diagnostics: MutableList.MutableList<RawDiagnostic>
  ): (text: string) => HeaderScan
} = dual(
  4,
  (
    text: string,
    lineStart: number,
    bracketOffset: number,
    diagnostics: MutableList.MutableList<RawDiagnostic>
  ): HeaderScan => {
    const context: HeaderContext = { bracketOffset, diagnostics, lineStart, text }
    const nameEnd = skipWhile(text, bracketOffset + 1, isNameChar)
    const name = Str.slice(bracketOffset + 1, nameEnd)(text)
    if (Str.isEmpty(name)) return malformedHeader(context, nameEnd, "section header has no name")
    const afterName = skipWs(text, nameEnd)
    if (text[afterName] !== '"') return closeHeader(context, { name, quoted: O.none() }, afterName)
    if (afterName === nameEnd) {
      return malformedHeader(context, afterName, "expected whitespace before quoted subsection")
    }
    const quoted = scanQuotedSubsection(text, afterName + 1)
    if (!quoted.closed) {
      return headerFailure(context, {
        at: quoted.end,
        code: "UnterminatedQuote",
        message: "unterminated subsection name"
      })
    }
    return closeHeader(context, { name, quoted: O.some(quoted.value) }, skipWs(text, quoted.end))
  }
)

/** A scanned variable line, when there was one to keep, and where scanning goes on. */
interface EntryScan {
  readonly entry: RawEntry | undefined
  readonly next: number
}

/** Where a variable line being scanned sits, and the list its diagnostics go to. */
interface EntryContext {
  readonly diagnostics: MutableList.MutableList<RawDiagnostic>
  readonly lineStart: number
  readonly text: string
}

const entryFailure: {
  (context: EntryContext, refusal: HeaderRefusal): EntryScan
  (refusal: HeaderRefusal): (context: EntryContext) => EntryScan
} = dual(2, (context: EntryContext, refusal: HeaderRefusal): EntryScan => ({
  entry: undefined,
  next: refuseLine(context, refusal)
}))

/** How far a value has been read: the decoded text, the position, and the last significant character. */
interface ValueAt {
  readonly decoded: string
  readonly i: number
  readonly inQuotes: boolean
  readonly significantDecoded: number
  readonly significantEnd: number
}

/** The read of one value as it moves along the line. */
type ValueCursor = MutableRef.MutableRef<ValueAt>

/** One move of a value's cursor: how far, the text it adds to the value, and whether the value is significant to it. */
interface ValueStep {
  readonly width: number
  readonly decoded: string
  readonly significant: boolean
}

/** Moves the cursor by `width` characters, adding `decoded` to the value, and marks the value significant up to it. */
const advance: {
  (cursor: ValueCursor, step: ValueStep): void
  (step: ValueStep): (cursor: ValueCursor) => void
} = dual(2, (cursor: ValueCursor, step: ValueStep): void => {
  MutableRef.update(cursor, (at) => {
    const moved = { ...at, i: at.i + step.width, decoded: at.decoded + step.decoded }
    return step.significant
      ? { ...moved, significantDecoded: moved.decoded.length, significantEnd: moved.i - 1 }
      : moved
  })
})

const VALUE_ESCAPES: Readonly<Record<string, string>> = { n: "\n", t: "\t", b: "\b", '"': '"', "\\": "\\" }

const continuationWidth: {
  (text: string, i: number): number
  (i: number): (text: string) => number
} = dual(2, (text: string, i: number): number => {
  const next = text[i + 1]
  if (next === "\n") return 2
  return next === "\r" && text[i + 2] === "\n" ? 3 : 0
})

/** The value being read when an escape is met: the text, the key it belongs to, the cursor and the diagnostics. */
interface ValueRead {
  readonly cursor: ValueCursor
  readonly diagnostics: MutableList.MutableList<RawDiagnostic>
  readonly key: string
  readonly text: string
}

const stepMappedEscape: {
  (read: ValueRead, next: string | undefined): boolean
  (next: string | undefined): (read: ValueRead) => boolean
} = dual(2, (read: ValueRead, next: string | undefined): boolean => {
  const { cursor } = read
  const mapped = O.flatMap(O.fromUndefinedOr(next), (escape) => R.get(VALUE_ESCAPES, escape))
  return O.match(mapped, {
    onNone: () => {
      MutableList.append(
        read.diagnostics,
        RawDiagnostic.make({
          code: "InvalidEscape",
          message: `invalid escape sequence \\${O.fromUndefinedOr(next).pipe(O.toArray, A.join(""))} in value of "${read.key}"`,
          offset: MutableRef.get(cursor).i,
          length: 2
        })
      )
      advance(cursor, { width: 2, decoded: "", significant: false })
      return false
    },
    onSome: (escaped) => {
      advance(cursor, { width: 2, decoded: escaped, significant: true })
      return false
    }
  })
})

const stepValueEscape = (read: ValueRead): boolean => {
  const { cursor, text } = read
  const at = MutableRef.get(cursor)
  const next = text[at.i + 1]
  if (!P.isString(next) && !at.inQuotes) {
    advance(cursor, { width: 1, decoded: "", significant: true })
    return true
  }
  const continuation = continuationWidth(text, at.i)
  if (continuation > 0) {
    advance(cursor, { width: continuation, decoded: "", significant: true })
    return false
  }
  return stepMappedEscape(read, next)
}

/** Whether a character ends the value: a comment start outside quotes. */
const endsValue: {
  (ch: string, cursor: ValueAt): boolean
  (cursor: ValueAt): (ch: string) => boolean
} = dual(2, (ch: string, cursor: ValueAt): boolean => !cursor.inQuotes && isCommentStart(ch))

/** Whether a character is blank before any of the value, outside quotes, and so skipped. */
const isLeadingBlank: {
  (ch: string, cursor: ValueAt): boolean
  (cursor: ValueAt): (ch: string) => boolean
} = dual(2, (ch: string, cursor: ValueAt): boolean => !cursor.inQuotes && Str.isEmpty(cursor.decoded) && isWs(ch))

/** Whether a kept character moves the value's significant end: anything quoted, or anything not blank. */
const isSignificant: {
  (ch: string, cursor: ValueAt): boolean
  (cursor: ValueAt): (ch: string) => boolean
} = dual(2, (ch: string, cursor: ValueAt): boolean => cursor.inQuotes || !isWs(ch))

const stepValueChar: {
  (ch: string, cursor: ValueCursor): boolean
  (cursor: ValueCursor): (ch: string) => boolean
} = dual(2, (ch: string, cursor: ValueCursor): boolean => {
  const at = MutableRef.get(cursor)
  if (ch === '"') {
    MutableRef.set(cursor, { ...at, inQuotes: !at.inQuotes })
    advance(cursor, { width: 1, decoded: "", significant: true })
    return false
  }
  if (endsValue(ch, at)) return true
  if (isLeadingBlank(ch, at)) {
    advance(cursor, { width: 1, decoded: "", significant: false })
    return false
  }
  advance(cursor, { width: 1, decoded: ch, significant: isSignificant(ch, at) })
  return false
})

const isValueLineEnd: {
  (text: string, i: number): boolean
  (i: number): (text: string) => boolean
} = dual(2, (text: string, i: number): boolean => {
  const ch = text[i]
  return ch === "\n" || (ch === "\r" && isLineEnd(text, i))
})

const scanValue: {
  (read: Omit<ValueRead, "cursor">, valueOffset: number): ValueAt
  (valueOffset: number): (read: Omit<ValueRead, "cursor">) => ValueAt
} = dual(2, (read: Omit<ValueRead, "cursor">, valueOffset: number): ValueAt => {
  const cursor: ValueCursor = MutableRef.make<ValueAt>({
    decoded: "",
    i: valueOffset,
    inQuotes: false,
    significantDecoded: 0,
    significantEnd: valueOffset - 1
  })
  const { text } = read
  while (MutableRef.get(cursor).i < text.length && !isValueLineEnd(text, MutableRef.get(cursor).i)) {
    const i = MutableRef.get(cursor).i
    const ch = Str.slice(i, i + 1)(text)
    const valueEnded = ch === "\\" ? stepValueEscape({ ...read, cursor }) : stepValueChar(ch, cursor)
    if (valueEnded) break
  }
  return MutableRef.get(cursor)
})

/** A variable line with no `=`: its key and where the key and the line sit. */
interface BareKey {
  readonly at: number
  readonly key: string
  readonly keyEnd: number
}

const bareEntry: {
  (context: EntryContext, bare: BareKey): EntryScan
  (bare: BareKey): (context: EntryContext) => EntryScan
} = dual(2, (context: EntryContext, bare: BareKey): EntryScan => {
  const next = skipToLineEnd(context.text, bare.at)
  return {
    entry: RawEntry.make({
      key: bare.key,
      value: undefined,
      offset: context.lineStart,
      length: next - context.lineStart,
      keyEnd: bare.keyEnd,
      valueOffset: -1,
      valueLength: 0
    }),
    next
  }
})

/**
 * The text quoted as a JSON string, escapes included, as a diagnostic names a value.
 *
 * **Example** (Quote a value with a tab)
 *
 * ```ts
 * import { quoteJson } from "./config.ts"
 *
 * quoteJson("a\tb")
 * // => "\"a\\tb\""
 * ```
 *
 * @category formatting
 */
export const quoteJson = (text: string): string =>
  Result.match(QuotedText.encodeResult(text), {
    onFailure: () => `"${text}"`,
    onSuccess: (quoted) => quoted
  })

const unterminatedValue: {
  (context: EntryContext, value: { readonly key: string; readonly offset: number; readonly end: number }): void
  (value: { readonly key: string; readonly offset: number; readonly end: number }): (context: EntryContext) => void
} = dual(
  2,
  (context: EntryContext, value: { readonly key: string; readonly offset: number; readonly end: number }): void => {
    MutableList.append(
      context.diagnostics,
      RawDiagnostic.make({
        code: "UnterminatedQuote",
        message: `unterminated quoted value of "${value.key}"`,
        offset: value.offset,
        length: Num.max(1, value.end - value.offset)
      })
    )
  }
)

const valueEntry: {
  (context: EntryContext, bare: BareKey): EntryScan
  (bare: BareKey): (context: EntryContext) => EntryScan
} = dual(2, (context: EntryContext, bare: BareKey): EntryScan => {
  const { key, keyEnd } = bare
  const valueOffset = skipWs(context.text, bare.at + 1)
  const cursor = scanValue({ text: context.text, key, diagnostics: context.diagnostics }, valueOffset)
  if (cursor.inQuotes) unterminatedValue(context, { key, offset: valueOffset, end: cursor.i })
  const next = skipToLineEnd(context.text, cursor.i)
  return {
    entry: RawEntry.make({
      key,
      value: Str.slice(0, cursor.significantDecoded)(cursor.decoded),
      offset: context.lineStart,
      length: next - context.lineStart,
      keyEnd,
      valueOffset,
      valueLength: cursor.significantEnd >= valueOffset ? cursor.significantEnd - valueOffset + 1 : 0
    }),
    next
  }
})

const scanEntry: {
  (text: string, lineStart: number, keyStart: number, diagnostics: MutableList.MutableList<RawDiagnostic>): EntryScan
  (
    lineStart: number,
    keyStart: number,
    diagnostics: MutableList.MutableList<RawDiagnostic>
  ): (text: string) => EntryScan
} = dual(
  4,
  (
    text: string,
    lineStart: number,
    keyStart: number,
    diagnostics: MutableList.MutableList<RawDiagnostic>
  ): EntryScan => {
    const context: EntryContext = { diagnostics, lineStart, text }
    if (!/[A-Za-z]/.test(Str.slice(keyStart, keyStart + 1)(text))) {
      return entryFailure(context, {
        at: keyStart,
        code: "InvalidKey",
        message: "variable names must start with a letter"
      })
    }
    const keyEnd = skipWhile(text, keyStart, isKeyChar)
    const key = Str.slice(keyStart, keyEnd)(text)
    const i = skipWs(text, keyEnd)
    if (endsLineOrComment(text, i)) return bareEntry(context, { at: i, key, keyEnd })
    if (text[i] !== "=") {
      return entryFailure(context, {
        at: i,
        code: "InvalidLine",
        message: `unexpected character ${quoteJson(Str.slice(i, i + 1)(text))} after variable name "${key}"`
      })
    }
    return valueEntry(context, { at: i, key, keyEnd })
  }
)

const sameSubsection: {
  (section: RawSection, subsection: string | undefined): boolean
  (subsection: string | undefined): (section: RawSection) => boolean
} = dual(2, (section: RawSection, subsection: string | undefined): boolean =>
  O.match(O.fromUndefinedOr(subsection), {
    onNone: () => O.isNone(O.fromUndefinedOr(section.subsection)),
    onSome: (wanted) => O.contains(O.fromUndefinedOr(section.subsection), wanted)
  })
)

/**
 * Whether a section matches the (name, subsection) address under git's case rules.
 *
 * **Details**
 *
 * Section names compare case-insensitively; decoded subsection names compare case-sensitively. The scanner lowercases
 * subsections from deprecated dotted headers.
 *
 * @category predicates
 */
export const matchesSection: {
  /**
   * Data-last: the address first, for a filter.
   *
   * **Example** (Refuse a subsection of another case)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { matchesSection, scan } from "./config.ts"
   *
   * const sections = scan('[remote "Origin"]\n').sections
   * A.filter(sections, matchesSection("remote", "origin")).length
   * // => 0
   * ```
   */
  (name: string, subsection: string | undefined): (section: RawSection) => boolean
  /**
   * Data-first: the section, then the address.
   *
   * **Example** (Match a section name of another case)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { matchesSection, scan } from "./config.ts"
   *
   * const sections = scan('[remote "Origin"]\n').sections
   * A.some(sections, (section) => matchesSection(section, "REMOTE", "Origin"))
   * // => true
   * ```
   */
  (section: RawSection, name: string, subsection: string | undefined): boolean
} = dual(
  3,
  (section: RawSection, name: string, subsection: string | undefined): boolean =>
    foldCase(section.name) === foldCase(name) && sameSubsection(section, subsection)
)

/**
 * Whether an entry carries a key; variable names compare case-insensitively.
 *
 * @category predicates
 */
export const matchesKey: {
  /**
   * Data-last: the key first, for a filter.
   *
   * **Example** (Find a key of another case)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { matchesKey, scan } from "./config.ts"
   *
   * const entries = A.flatMap(scan("[core]\nFileMode = true\n").sections, (section) => section.entries)
   * A.filter(entries, matchesKey("filemode")).length
   * // => 1
   * ```
   */
  (key: string): (entry: RawEntry) => boolean
  /**
   * Data-first: the entry, then the key.
   *
   * **Example** (Refuse another key)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { matchesKey, scan } from "./config.ts"
   *
   * const entries = A.flatMap(scan("[core]\nFileMode = true\n").sections, (section) => section.entries)
   * A.some(entries, (entry) => matchesKey(entry, "bare"))
   * // => false
   * ```
   */
  (entry: RawEntry, key: string): boolean
} = dual(2, (entry: RawEntry, key: string): boolean => foldCase(entry.key) === foldCase(key))

const needsQuoting = (value: string): boolean =>
  Str.isEmpty(value) || /^\s|\s$/.test(value) || /["\\\n\t\b#;]/.test(value)

/**
 * A value written for a config line: quoted and escaped exactly when git's grammar demands it, verbatim otherwise.
 *
 * **Example** (Quote a value holding a comment marker)
 *
 * ```ts
 * import { serializeValue } from "./config.ts"
 *
 * serializeValue("value # comment")
 * // => "\"value # comment\""
 * ```
 *
 * @category converting
 */
export const serializeValue = (value: string): string => {
  if (!needsQuoting(value)) return value
  const escaped = pipe(
    value,
    Str.replaceAll("\\", "\\\\"),
    Str.replaceAll('"', '\\"'),
    Str.replaceAll("\n", "\\n"),
    Str.replaceAll("\t", "\\t"),
    Str.replaceAll("\b", "\\b")
  )
  return `"${escaped}"`
}

/**
 * A section header written for a config file; the subsection is quoted and escaped when there is one.
 *
 * @category converting
 */
export const serializeHeader: {
  /**
   * Data-last: the subsection first, then the name.
   *
   * **Example** (Write a subsection header)
   *
   * ```ts
   * import { serializeHeader } from "./config.ts"
   *
   * serializeHeader("origin")("remote")
   * // => "[remote \"origin\"]"
   * ```
   */
  (subsection: string | undefined): (name: string) => string
  /**
   * Data-first: the name, then the subsection.
   *
   * **Example** (Write a plain header)
   *
   * ```ts
   * import { serializeHeader } from "./config.ts"
   *
   * serializeHeader("core", undefined)
   * // => "[core]"
   * ```
   */
  (name: string, subsection: string | undefined): string
} = dual(2, (name: string, subsection: string | undefined): string =>
  O.match(O.fromUndefinedOr(subsection), {
    onNone: () => `[${name}]`,
    onSome: (quoted) => `[${name} "${pipe(quoted, Str.replaceAll("\\", "\\\\"), Str.replaceAll('"', '\\"'))}"]`
  })
)

/**
 * One text splice: replace `length` characters at `offset` with `content`.
 *
 * **Example** (Make a text splice)
 *
 * ```ts
 * import { Splice } from "./config.ts"
 *
 * Splice.make({ offset: 1, length: 1, content: "XYZ" }).content
 * // => "XYZ"
 * ```
 *
 * @see {@link Splice.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class Splice extends S.Opaque<Splice, { readonly brand: unique symbol }>()(
  S.Struct({
    content: S.String.pipe(S.annotateKey({ description: "The replacement text." })),
    length: RawOffset.pipe(S.annotateKey({ description: "How many characters to replace." })),
    offset: RawOffset.pipe(S.annotateKey({ description: "Where the replaced span starts." }))
  }).pipe(
    $I.annotate("Splice", { description: "One text splice: replace `length` characters at `offset` with `content`." })
  )
) {}

export declare namespace Splice {
  /**
   * {@link Splice} as it is encoded.
   *
   * @see {@link Splice} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly content: string
    readonly length: number
    readonly offset: number
  }
}

/**
 * The text with one splice applied.
 *
 * @category combinators
 */
export const applySplice: {
  /**
   * Data-last: the splice first, for a pipe.
   *
   * **Example** (Apply a splice in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   *
   * import { applySplice, Splice } from "./config.ts"
   *
   * pipe("abc", applySplice(Splice.make({ offset: 1, length: 1, content: "XYZ" })))
   * // => "aXYZc"
   * ```
   */
  (splice: Splice): (text: string) => string
  /**
   * Data-first: the text, then the splice.
   *
   * **Example** (Replace a substring with a splice)
   *
   * ```ts
   * import { applySplice, Splice } from "./config.ts"
   *
   * applySplice("abc", Splice.make({ offset: 1, length: 1, content: "XYZ" }))
   * // => "aXYZc"
   * ```
   */
  (text: string, splice: Splice): string
} = dual(
  2,
  (text: string, splice: Splice): string =>
    Str.slice(0, splice.offset)(text) + splice.content + Str.slice(splice.offset + splice.length)(text)
)

/**
 * The indentation a new entry of a section takes: its first entry's, else a tab.
 *
 * @category getters
 */
export const sectionIndent: {
  /**
   * Data-last: the section first, then the text.
   *
   * **Example** (Indent a new entry of an empty section)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { scan, sectionIndent } from "./config.ts"
   *
   * A.map(scan("[core]\n").sections, (section) => sectionIndent(section)("[core]\n"))
   * // => ["\t"]
   * ```
   */
  (section: RawSection): (text: string) => string
  /**
   * Data-first: the text, then the section.
   *
   * **Example** (Reuse the first entry's indentation)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { scan, sectionIndent } from "./config.ts"
   *
   * const text = "[core]\n  bare\n"
   * A.map(scan(text).sections, (section) => sectionIndent(text, section))
   * // => ["  "]
   * ```
   */
  (text: string, section: RawSection): string
} = dual(2, (text: string, section: RawSection): string =>
  O.match(A.head(section.entries), {
    onNone: () => "\t",
    onSome: (first) => Str.slice(first.offset, skipWs(text, first.offset))(text)
  })
)

/**
 * Where a new entry line goes in a section: after its last entry, else right after the header line.
 *
 * **Example** (Insert after the last entry)
 *
 * ```ts
 * import * as A from "effect/Array"
 *
 * import { scan, sectionInsertOffset } from "./config.ts"
 *
 * A.map(scan("[core]\n  bare\n").sections, sectionInsertOffset)
 * // => [14]
 * ```
 *
 * @category getters
 */
export const sectionInsertOffset = (section: RawSection): number =>
  O.match(A.last(section.entries), {
    onNone: () => section.bodyStart,
    onSome: (last) => last.offset + last.length
  })

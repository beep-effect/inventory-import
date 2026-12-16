/**
 * Lossless git-config documents: parse, query and surgically edit git-config(5) text while keeping every untouched
 * character.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual, identity, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import type * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { getSomesStruct } from "@beep/utils/Option"

import type { RawDiagnostic, RawEntry, RawParse, RawSection } from "./internal/config.ts"
import {
  Splice,
  applySplice,
  foldCase,
  isValidKey,
  isValidSectionName,
  matchesKey,
  matchesSection,
  scan,
  sectionIndent,
  sectionInsertOffset,
  serializeHeader,
  serializeValue
} from "./internal/config.ts"
import { $I } from "./internal/identity.ts"

/**
 * What kind of malformation a git-config diagnostic reports.
 *
 * **Example** (Recognize an unterminated quote)
 *
 * ```ts
 * import { GitConfigDiagnosticCode } from "@beep/git/GitConfig"
 *
 * GitConfigDiagnosticCode.is.UnterminatedQuote("UnterminatedQuote")
 * // => true
 * ```
 *
 * @see {@link GitConfigDiagnosticCode.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export const GitConfigDiagnosticCode = LiteralKit([
  "InvalidSectionHeader",
  "InvalidKey",
  "InvalidLine",
  "UnterminatedQuote",
  "InvalidEscape",
  "UnexpectedCharacter"
]).pipe(
  $I.annotate("GitConfigDiagnosticCode", {
    description: "What kind of malformation a git-config diagnostic reports."
  })
)

export type GitConfigDiagnosticCode = typeof GitConfigDiagnosticCode.Type

export declare namespace GitConfigDiagnosticCode {
  /**
   * {@link GitConfigDiagnosticCode} as it is encoded.
   *
   * @see {@link GitConfigDiagnosticCode} for the schema that decodes and checks this encoded input.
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

/**
 * One structural problem found while parsing git-config text.
 *
 * **Details**
 *
 * Carries a `code`, a `message` for a person, the character span `offset` and `length`, and the zero-based `line`
 * and `character` of `offset`.
 *
 * **Example** (Make a diagnostic)
 *
 * ```ts
 * import { GitConfigDiagnostic } from "@beep/git/GitConfig"
 *
 * const diagnostic = GitConfigDiagnostic.make({
 *   code: "InvalidLine",
 *   message: "a line outside any section",
 *   offset: 0,
 *   length: 3,
 *   line: 0,
 *   character: 0
 * })
 * diagnostic.code
 * // => "InvalidLine"
 * ```
 *
 * @see {@link GitConfigDiagnostic.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitConfigDiagnostic extends S.Opaque<GitConfigDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: GitConfigDiagnosticCode.pipe(S.annotateKey({ description: "What kind of malformation this is." })),
    message: S.String.pipe(S.annotateKey({ description: "A description of the problem for a person." })),
    offset: S.Finite.pipe(S.annotateKey({ description: "The character offset where the problem starts." })),
    length: S.Finite.pipe(S.annotateKey({ description: "The length of the problematic span." })),
    line: S.Finite.pipe(S.annotateKey({ description: "Zero-based line of `offset`." })),
    character: S.Finite.pipe(S.annotateKey({ description: "Zero-based character in the line of `offset`." }))
  }).pipe(
    $I.annotate("GitConfigDiagnostic", { description: "One structural problem found while parsing git-config text." })
  )
) {}

export declare namespace GitConfigDiagnostic {
  /**
   * {@link GitConfigDiagnostic} as it is encoded.
   *
   * @see {@link GitConfigDiagnostic} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly code: GitConfigDiagnosticCode.Encoded
    readonly message: string
    readonly offset: number
    readonly length: number
    readonly line: number
    readonly character: number
  }
}

/**
 * The document could not be parsed as git-config text.
 *
 * **Details**
 *
 * Malformed input always fails through this typed error, never as a defect. `message` names the first problem and
 * its one-based line, and counts the rest.
 *
 * **Example** (Read the message of a refused parse)
 *
 * ```ts
 * import { GitConfigParseError } from "@beep/git/GitConfig"
 *
 * GitConfigParseError.make({ input: "", diagnostics: [] }).message
 * // => "malformed git-config text"
 * ```
 *
 * @see {@link GitConfigParseError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GitConfigParseError extends S.TaggedError<GitConfigParseError, { readonly brand: unique symbol }>(
  $I.id("GitConfigParseError")
)(
  "GitConfigParseError",
  {
    input: S.String.pipe(S.annotateKey({ description: "The raw input that failed to parse." })),
    diagnostics: S.Array(GitConfigDiagnostic).pipe(
      S.annotateKey({ description: "Every structural problem found, in document order." })
    )
  },
  { description: "The document could not be parsed as git-config text." }
) {
  /**
   * Whether a value is a `GitConfigParseError`.
   *
   * **Example** (Tell a GitConfigParseError)
   *
   * ```ts
   * import { GitConfigParseError } from "@beep/git/GitConfig"
   *
   * GitConfigParseError.is(GitConfigParseError.make({ input: "", diagnostics: [] }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  override get message(): string {
    const head = O.match(A.head(this.diagnostics), {
      onNone: () => "malformed git-config text",
      onSome: (first) => `${first.message} (line ${first.line + 1})`
    })
    return this.diagnostics.length > 1 ? `${head} — and ${this.diagnostics.length - 1} more` : head
  }
}

export declare namespace GitConfigParseError {
  /**
   * {@link GitConfigParseError} as it is encoded.
   *
   * @see {@link GitConfigParseError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitConfigParseError"
    readonly input: string
    readonly diagnostics: ReadonlyArray<GitConfigDiagnostic.Encoded>
  }
}

const editErrorAddress = (error: GitConfigEditError): string =>
  O.match(O.fromUndefinedOr(error.subsection), {
    onNone: () => `[${error.section}]`,
    onSome: (subsection) => `[${error.section} "${subsection}"]`
  })

const editErrorKey = (error: GitConfigEditError): ReadonlyArray<string> => A.fromOption(O.fromUndefinedOr(error.key))

const editErrorDetails: R.ReadonlyRecord<GitConfigEditError["reason"], (error: GitConfigEditError) => string> = {
  MissingSection: (error) => `section ${editErrorAddress(error)} does not exist`,
  MissingKey: (error) => `${A.join([editErrorAddress(error), ...editErrorKey(error)], " ")} does not exist`,
  InvalidSectionName: (error) => `invalid section name "${error.section}"`,
  InvalidSubsection: () => "invalid subsection name",
  InvalidKey: (error) => `invalid variable name "${error.pipe(editErrorKey, A.join(""))}"`,
  InvalidValue: () => "the value cannot be represented in git-config syntax"
}

/**
 * A surgical edit could not be applied to a GitConfig document.
 *
 * **Details**
 *
 * `op` names the method that refused, `reason` why, and `section`, `subsection` and `key` the address it was given.
 *
 * **Example** (Read the message of a refused edit)
 *
 * ```ts
 * import { GitConfigEditError } from "@beep/git/GitConfig"
 *
 * GitConfigEditError.make({ op: "unset", section: "core", reason: "MissingSection" }).message
 * // => "unset: section [core] does not exist"
 * ```
 *
 * @see {@link GitConfigEditError.Encoded} for the encoded shape a caller supplies.
 * @category errors
 */
export class GitConfigEditError extends S.TaggedError<GitConfigEditError, { readonly brand: unique symbol }>(
  $I.id("GitConfigEditError")
)(
  "GitConfigEditError",
  {
    // literal-case: the names of the GitConfig methods, written into the message as they are spelled
    op: S.Literals(["set", "append", "unset", "unsetAll", "addSection", "removeSection", "renameSection"]).pipe(
      S.annotateKey({ description: "The edit operation that was refused." })
    ),
    reason: LiteralKit([
      "MissingSection",
      "MissingKey",
      "InvalidSectionName",
      "InvalidSubsection",
      "InvalidKey",
      "InvalidValue"
    ]).pipe(S.annotateKey({ description: "Why it was refused." })),
    section: S.String.pipe(S.annotateKey({ description: "The section name the edit addressed." })),
    subsection: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The subsection name the edit addressed, when it had one." })
    ),
    key: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The variable name the edit addressed, when it had one." })
    )
  },
  { description: "A surgical edit could not be applied to a GitConfig document." }
) {
  /**
   * Whether a value is a `GitConfigEditError`.
   *
   * **Example** (Tell a GitConfigEditError)
   *
   * ```ts
   * import { GitConfigEditError } from "@beep/git/GitConfig"
   *
   * GitConfigEditError.is(GitConfigEditError.make({ op: "unset", section: "core", reason: "MissingSection" }))
   * // => true
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(this)

  override get message(): string {
    return `${this.op}: ${editErrorDetails[this.reason](this)}`
  }
}

export declare namespace GitConfigEditError {
  /**
   * {@link GitConfigEditError} as it is encoded.
   *
   * @see {@link GitConfigEditError} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly _tag: "GitConfigEditError"
    readonly op: "set" | "append" | "unset" | "unsetAll" | "addSection" | "removeSection" | "renameSection"
    readonly reason:
      | "MissingSection"
      | "MissingKey"
      | "InvalidSectionName"
      | "InvalidSubsection"
      | "InvalidKey"
      | "InvalidValue"
    readonly section: string
    readonly subsection?: string
    readonly key?: string
  }
}

/**
 * One variable line of a git-config document.
 *
 * **Example** (Make an entry)
 *
 * ```ts
 * import { GitConfigEntry } from "@beep/git/GitConfig"
 *
 * GitConfigEntry.make({ key: "bare", value: "true", offset: 7, length: 12 }).key
 * // => "bare"
 * ```
 *
 * @see {@link GitConfigEntry.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitConfigEntry extends S.Opaque<GitConfigEntry, { readonly brand: unique symbol }>()(
  S.Struct({
    key: S.String.pipe(
      S.annotateKey({ description: "The variable name, raw spelling kept (names compare case-insensitively)." })
    ),
    value: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The decoded value; absent for the bare boolean-true shorthand." })
    ),
    offset: S.Finite.pipe(
      S.annotateKey({ description: "Character offset of the entry span (after `]` for an inline declaration)." })
    ),
    length: S.Finite.pipe(
      S.annotateKey({ description: "Length through the entry's final newline (continuation lines included)." })
    )
  }).pipe($I.annotate("GitConfigEntry", { description: "One variable line of a git-config document." }))
) {}

export declare namespace GitConfigEntry {
  /**
   * {@link GitConfigEntry} as it is encoded.
   *
   * @see {@link GitConfigEntry} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly key: string
    readonly value?: string
    readonly offset: number
    readonly length: number
  }
}

/**
 * One section of a git-config document.
 *
 * **Example** (Make a section)
 *
 * ```ts
 * import { GitConfigSection } from "@beep/git/GitConfig"
 *
 * GitConfigSection.make({ name: "remote", subsection: "origin", offset: 0, length: 18, entries: [] }).subsection
 * // => "origin"
 * ```
 *
 * @see {@link GitConfigSection.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitConfigSection extends S.Opaque<GitConfigSection, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The section name, raw spelling kept." })),
    subsection: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The decoded subsection name, when present." })
    ),
    offset: S.Finite.pipe(S.annotateKey({ description: "Character offset of the header's line start." })),
    length: S.Finite.pipe(
      S.annotateKey({ description: "Length of the whole section span (header through the next header's line start)." })
    ),
    entries: S.Array(GitConfigEntry).pipe(
      S.annotateKey({ description: "The section's variable lines, in document order." })
    )
  }).pipe($I.annotate("GitConfigSection", { description: "One section of a git-config document." }))
) {}

export declare namespace GitConfigSection {
  /**
   * {@link GitConfigSection} as it is encoded.
   *
   * @see {@link GitConfigSection} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly name: string
    readonly subsection?: string
    readonly offset: number
    readonly length: number
    readonly entries: ReadonlyArray<GitConfigEntry.Encoded>
  }
}

/**
 * One `include` or `includeIf` directive found in the document.
 *
 * **Details**
 *
 * Recognized and shown, never resolved: following an include means reading another file, which is the caller's
 * decision.
 *
 * **Example** (Make an include)
 *
 * ```ts
 * import { GitConfigInclude } from "@beep/git/GitConfig"
 *
 * GitConfigInclude.make({ path: "~/.gitconfig-work", condition: "gitdir:~/work/" }).condition
 * // => "gitdir:~/work/"
 * ```
 *
 * @see {@link GitConfigInclude.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitConfigInclude extends S.Opaque<GitConfigInclude, { readonly brand: unique symbol }>()(
  S.Struct({
    path: S.String.pipe(
      S.annotateKey({ description: "The include path exactly as written (not resolved, not expanded)." })
    ),
    condition: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "The `includeIf` condition, when this came from an `includeIf` section." })
    )
  }).pipe(
    $I.annotate("GitConfigInclude", { description: "One `include` or `includeIf` directive found in the document." })
  )
) {}

export declare namespace GitConfigInclude {
  /**
   * {@link GitConfigInclude} as it is encoded.
   *
   * @see {@link GitConfigInclude} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly path: string
    readonly condition?: string
  }
}

/**
 * A section of a git-config document, by name and optional subsection.
 *
 * @category models
 */
export interface GitConfigSectionAddress {
  readonly section: string
  readonly subsection?: string | undefined
}

/**
 * A variable of a git-config document, by section, optional subsection and name.
 *
 * @category models
 */
export interface GitConfigKeyAddress extends GitConfigSectionAddress {
  readonly key: string
}

/**
 * A value to write at a variable of a git-config document.
 *
 * @category models
 */
export interface GitConfigValueEdit extends GitConfigKeyAddress {
  readonly value: string
}

/**
 * A section of a git-config document and the name and optional subsection it is renamed to.
 *
 * @category models
 */
export interface GitConfigSectionRename extends GitConfigSectionAddress {
  readonly newSection: string
  readonly newSubsection?: string | undefined
}

interface EditTarget extends GitConfigSectionAddress {
  readonly key?: string | undefined
  readonly value?: string | undefined
}

interface FoundEntry {
  readonly section: RawSection
  readonly entry: RawEntry
}

interface Position {
  readonly line: number
  readonly character: number
}

const lineStarts = (text: string): A.NonEmptyReadonlyArray<number> => {
  const starts: A.NonEmptyArray<number> = [0]
  for (let i = 0; i < text.length; i += 1) {
    if (text[i] === "\n") starts.push(i + 1)
  }
  return starts
}

const positionOf: {
  (offset: number): (starts: A.NonEmptyReadonlyArray<number>) => Position
  (starts: A.NonEmptyReadonlyArray<number>, offset: number): Position
} = dual(2, (starts: A.NonEmptyReadonlyArray<number>, offset: number): Position => {
  let low = 0
  let high = starts.length - 1
  while (low < high) {
    const mid = (low + high + 1) >> 1
    if (A.getUnsafe(starts, mid) <= offset) low = mid
    else high = mid - 1
  }
  return { line: low, character: offset - A.getUnsafe(starts, low) }
})

const toDiagnostic: {
  (starts: A.NonEmptyReadonlyArray<number>): (raw: RawDiagnostic) => GitConfigDiagnostic
  (raw: RawDiagnostic, starts: A.NonEmptyReadonlyArray<number>): GitConfigDiagnostic
} = dual(2, (raw: RawDiagnostic, starts: A.NonEmptyReadonlyArray<number>): GitConfigDiagnostic => {
  const { character, line } = positionOf(starts, raw.offset)
  return GitConfigDiagnostic.make({
    code: raw.code,
    message: raw.message,
    offset: raw.offset,
    length: raw.length,
    line,
    character
  })
})

const toEntry = (entry: RawEntry): GitConfigEntry =>
  GitConfigEntry.make({
    key: entry.key,
    ...getSomesStruct({ value: O.fromUndefinedOr(entry.value) }),
    offset: entry.offset,
    length: entry.length
  })

const toSection = (section: RawSection): GitConfigSection =>
  GitConfigSection.make({
    name: section.name,
    ...getSomesStruct({ subsection: O.fromUndefinedOr(section.subsection) }),
    offset: section.offset,
    length: section.contentEnd - section.offset,
    entries: A.map(section.entries, toEntry)
  })

const fromRaw: {
  (raw: RawParse): (text: string) => GitConfig
  (text: string, raw: RawParse): GitConfig
} = dual(2, (text: string, raw: RawParse): GitConfig => {
  const sections = A.map(raw.sections, toSection)
  return GitConfig.make({ text, sections })
})

const rebuild = (text: string): GitConfig => fromRaw(text, scan(text))

const scansCleanly = (text: string): boolean => A.isReadonlyArrayEmpty(scan(text).diagnostics)

// Generated documents follow this shape, so a property test reaches text that scans instead of filtering it out.
const scannableText =
  "^(?:# [a-z ]{0,8}\\n)?(?:\\[[a-z][a-z0-9-]{0,6}\\]\\n(?:\\t[a-z][a-z0-9-]{0,6} = [a-z0-9]{0,6}\\n){0,3}){0,3}$"

const sectionsMatching: {
  (address: GitConfigSectionAddress): (text: string) => ReadonlyArray<RawSection>
  (text: string, address: GitConfigSectionAddress): ReadonlyArray<RawSection>
} = dual(2, (text: string, address: GitConfigSectionAddress): ReadonlyArray<RawSection> =>
  pipe(scan(text).sections, A.filter(matchesSection(address.section, address.subsection)))
)

const matchingEntries: {
  (key: string): (sections: ReadonlyArray<RawSection>) => ReadonlyArray<FoundEntry>
  (sections: ReadonlyArray<RawSection>, key: string): ReadonlyArray<FoundEntry>
} = dual(2, (sections: ReadonlyArray<RawSection>, key: string): ReadonlyArray<FoundEntry> =>
  pipe(
    sections,
    A.flatMap((section) =>
      pipe(
        section.entries,
        A.filter(matchesKey(key)),
        A.map((entry): FoundEntry => ({ section, entry }))
      )
    )
  )
)

const trailingBackslashes: {
  (offset: number): (text: string) => number
  (text: string, offset: number): number
} = dual(2, (text: string, offset: number): number => {
  let slashStart = offset
  while (text[slashStart - 1] === "\\") slashStart -= 1
  return offset - slashStart
})

interface ValueEnd {
  readonly text: string
  readonly offset: number
  readonly separator: string
}

const valueEndSeparator = (end: ValueEnd): string => {
  const spanConsumedContinuation = end.text[end.offset - 1] === "\n"
  if (spanConsumedContinuation) return end.text[end.offset - 2] === "\r" ? "\r\n" : "\n"
  const finalBackslashOpen = trailingBackslashes(end.text, end.offset) % 2 === 1
  return finalBackslashOpen ? `${end.separator}\n` : end.separator
}

interface InsertionPoint {
  readonly text: string
  readonly offset: number
  readonly entry: O.Option<RawEntry>
}

const insertionSeparator = (point: InsertionPoint): string => {
  const separator = point.offset > 0 && point.text[point.offset - 1] !== "\n" ? "\n" : ""
  const endsAtValue = O.exists(point.entry, (entry) => entry.valueOffset + entry.valueLength === point.offset)
  return endsAtValue ? valueEndSeparator({ text: point.text, offset: point.offset, separator }) : separator
}

const appendAtEof: {
  (content: string): (text: string) => string
  (text: string, content: string): string
} = dual(2, (text: string, content: string): string => {
  const entry = pipe(
    A.last(scan(text).sections),
    O.flatMap((section) => A.last(section.entries))
  )
  return text + insertionSeparator({ text, offset: text.length, entry }) + content
})

const isIncludeSection = (section: RawSection): boolean => {
  const name = foldCase(section.name)
  const hasSubsection = P.isString(section.subsection)
  return name === "include" ? !hasSubsection : name === "includeif" && hasSubsection
}

const sectionIncludes = (section: RawSection): ReadonlyArray<GitConfigInclude> =>
  A.filterMap(section.entries, (entry) =>
    matchesKey(entry, "path") && P.isString(entry.value)
      ? Result.succeed(
          GitConfigInclude.make({
            path: entry.value,
            ...getSomesStruct({ condition: O.fromUndefinedOr(section.subsection) })
          })
        )
      : Result.failVoid
  )

// A bare `key` line is git's boolean-true shorthand, so it reads as "true".
const entryValue = (entry: RawEntry): string => (P.isString(entry.value) ? entry.value : "true")

const sectionValues: {
  (key: string): (section: RawSection) => ReadonlyArray<string>
  (section: RawSection, key: string): ReadonlyArray<string>
} = dual(2, (section: RawSection, key: string): ReadonlyArray<string> =>
  pipe(section.entries, A.filter(matchesKey(key)), A.map(entryValue))
)

const removalSuffix: {
  (found: FoundEntry): (text: string) => string
  (text: string, found: FoundEntry): string
} = dual(2, (text: string, found: FoundEntry): string => {
  const { entry, section } = found
  if (entry.offset <= section.bracketOffset || entry.offset >= section.bodyStart) return ""
  const end = entry.offset + entry.length
  if (text[end - 1] === "\n") return text[end - 2] === "\r" ? "\r\n" : "\n"
  return text[end - 1] === "\r" ? "\r" : ""
})

const removalSplice: {
  (found: FoundEntry): (text: string) => Splice
  (text: string, found: FoundEntry): Splice
} = dual(2, (text: string, found: FoundEntry): Splice =>
  Splice.make({ offset: found.entry.offset, length: found.entry.length, content: removalSuffix(text, found) })
)

const applySplices: {
  (splices: ReadonlyArray<Splice>): (text: string) => string
  (text: string, splices: ReadonlyArray<Splice>): string
} = dual(2, (text: string, splices: ReadonlyArray<Splice>): string => {
  const lastFirst = A.reverse(splices)
  return A.reduce(lastFirst, text, (current, splice) => applySplice(current, splice))
})

const replaceValueSplice: {
  (entry: RawEntry, value: string): (text: string) => Splice
  (text: string, entry: RawEntry, value: string): Splice
} = dual(3, (text: string, entry: RawEntry, value: string): Splice => {
  const serialized = serializeValue(value)
  const isBareShorthand = entry.valueOffset === -1
  if (isBareShorthand) return Splice.make({ offset: entry.keyEnd, length: 0, content: ` = ${serialized}` })
  const following = text[entry.valueOffset + entry.valueLength]
  const commentSeparatingPad = entry.valueLength === 0 && (following === "#" || following === ";") ? " " : ""
  return Splice.make({
    offset: entry.valueOffset,
    length: entry.valueLength,
    content: serialized + commentSeparatingPad
  })
})

const valueLine = (edit: GitConfigValueEdit): string => `${edit.key} = ${serializeValue(edit.value)}\n`

const sectionTarget = (address: GitConfigSectionAddress): EditTarget => ({
  section: address.section,
  subsection: address.subsection
})

interface EditFailure {
  readonly op: GitConfigEditError["op"]
  readonly reason: GitConfigEditError["reason"]
  readonly target: EditTarget
}

const editError = (failure: EditFailure): GitConfigEditError =>
  GitConfigEditError.make({
    op: failure.op,
    reason: failure.reason,
    section: failure.target.section,
    ...getSomesStruct({
      subsection: O.fromUndefinedOr(failure.target.subsection),
      key: O.fromUndefinedOr(failure.target.key)
    })
  })

const hasLineBreakOrNul = (text: string): boolean => /[\n\r\0]/.test(text)

const addressChecks: ReadonlyArray<readonly [(target: EditTarget) => boolean, GitConfigEditError["reason"]]> = [
  [(target) => !isValidSectionName(target.section) || Str.includes(".")(target.section), "InvalidSectionName"],
  [(target) => O.exists(O.fromUndefinedOr(target.subsection), hasLineBreakOrNul), "InvalidSubsection"],
  [(target) => O.exists(O.fromUndefinedOr(target.key), (key) => !isValidKey(key)), "InvalidKey"],
  [(target) => O.exists(O.fromUndefinedOr(target.value), Str.includes("\0")), "InvalidValue"]
]

const validated: {
  (op: GitConfigEditError["op"]): (target: EditTarget) => Result.Result<EditTarget, GitConfigEditError>
  (target: EditTarget, op: GitConfigEditError["op"]): Result.Result<EditTarget, GitConfigEditError>
} = dual(2, (target: EditTarget, op: GitConfigEditError["op"]): Result.Result<EditTarget, GitConfigEditError> =>
  pipe(
    addressChecks,
    A.findFirst(([refuses]) => refuses(target)),
    O.match({
      onNone: () => Result.succeed(target),
      onSome: ([, reason]) => Result.fail(editError({ op, reason, target }))
    })
  )
)

interface SectionLookup {
  readonly op: GitConfigEditError["op"]
  readonly text: string
  readonly target: EditTarget
}

const requireSections = (
  lookup: SectionLookup
): Result.Result<A.NonEmptyReadonlyArray<RawSection>, GitConfigEditError> => {
  const matches = sectionsMatching(lookup.text, lookup.target)
  return A.isReadonlyArrayNonEmpty(matches)
    ? Result.succeed(matches)
    : Result.fail(editError({ op: lookup.op, reason: "MissingSection", target: lookup.target }))
}

interface EntryInsert {
  readonly text: string
  readonly matches: ReadonlyArray<RawSection>
  readonly edit: GitConfigValueEdit
}

const insertEntry = (insert: EntryInsert): GitConfig => {
  const { edit, text } = insert
  return O.match(A.last(insert.matches), {
    onNone: () => rebuild(appendAtEof(text, `${serializeHeader(edit.section, edit.subsection)}\n\t${valueLine(edit)}`)),
    onSome: (target) => {
      const offset = sectionInsertOffset(target)
      const separator = insertionSeparator({ text, offset, entry: A.last(target.entries) })
      const content = separator + sectionIndent(text, target) + valueLine(edit)
      return rebuild(applySplice(text, Splice.make({ offset, length: 0, content })))
    }
  })
}

interface LastEntryEdit {
  readonly op: GitConfigEditError["op"]
  readonly text: string
  readonly edit: GitConfigValueEdit
  readonly onFound: (found: FoundEntry) => GitConfig
}

const editLastEntry = (request: LastEntryEdit): Result.Result<GitConfig, GitConfigEditError> =>
  pipe(
    validated(request.edit, request.op),
    Result.map(() => {
      const matches = sectionsMatching(request.text, request.edit)
      return O.match(A.last(matchingEntries(matches, request.edit.key)), {
        onNone: () => insertEntry({ text: request.text, matches, edit: request.edit }),
        onSome: request.onFound
      })
    })
  )

interface EntryRemoval {
  readonly op: GitConfigEditError["op"]
  readonly text: string
  readonly address: GitConfigKeyAddress
  readonly pick: (found: ReadonlyArray<FoundEntry>) => ReadonlyArray<FoundEntry>
}

const removeEntries = (removal: EntryRemoval): Result.Result<GitConfig, GitConfigEditError> => {
  const { address, op, text } = removal
  return pipe(
    requireSections({ op, text, target: address }),
    Result.map((matches) =>
      A.map(removal.pick(matchingEntries(matches, address.key)), (found) => removalSplice(text, found))
    ),
    Result.flatMap((splices) =>
      A.isReadonlyArrayNonEmpty(splices)
        ? Result.succeed(splices)
        : Result.fail(editError({ op, reason: "MissingKey", target: address }))
    ),
    Result.map((splices) => rebuild(applySplices(text, splices)))
  )
}

/**
 * A lossless git-config document: the source text plus the structural index scanned from it.
 *
 * **Details**
 *
 * The model is text-first: `stringify` returns the stored text, so an unedited document gives back its input
 * character for character, comments, blank lines and line endings included. Every edit is a splice of that text and
 * returns a new document; the receiver never changes.
 *
 * Semantics are git-config's, not generic INI: section and variable names compare case-insensitively, quoted
 * subsection names case-sensitively. A value read from a bare `key` line is `"true"`.
 *
 * **Gotchas**
 *
 * `text` must scan as git-config without a diagnostic: `GitConfig.make` refuses text that does not, so make a
 * document with `GitConfig.parse` or `GitConfig.parseResult`.
 *
 * **Example** (Parse, edit and read a document)
 *
 * ```ts
 * import { GitConfig } from "@beep/git/GitConfig"
 * import * as Effect from "effect/Effect"
 * import * as Result from "effect/Result"
 *
 * const program = Effect.gen(function* () {
 *   const config: GitConfig = yield* GitConfig.parse("[core]\n\tbare = false # keep\n")
 *   const edited = yield* Effect.fromResult(config.set({ section: "core", key: "bare", value: "true" }))
 *   return edited.stringify()
 * })
 * Effect.runSync(program)
 * // => "[core]\n\tbare = true # keep\n"
 * Result.isSuccess(GitConfig.parseResult("[broken"))
 * // => false
 * ```
 *
 * @see {@link GitConfig.Encoded} for the encoded shape a caller supplies.
 * @category models
 */
export class GitConfig extends S.Class<GitConfig, { readonly brand: unique symbol }>($I.id("GitConfig"))(
  {
    text: S.String.check(
      S.makeFilter(scansCleanly, {
        description: "The text scans as git-config without a diagnostic.",
        arbitraryConstraint: { patterns: [{ source: scannableText, flags: "" }] }
      })
    ).pipe(S.annotateKey({ description: "The document's source text: `stringify` returns exactly this." })),
    sections: S.Array(GitConfigSection).pipe(
      S.annotateKey({ description: "The sections scanned from `text`, in document order." })
    )
  },
  { description: "A lossless git-config document: the source text plus the structural index scanned from it." }
) {
  /**
   * Parses git-config text into a document, or fails with every structural problem found.
   */
  static parseResult(text: string): Result.Result<GitConfig, GitConfigParseError> {
    const raw = scan(text)
    if (A.isReadonlyArrayEmpty(raw.diagnostics)) return Result.succeed(fromRaw(text, raw))
    const diagnostics = A.map(raw.diagnostics, toDiagnostic(lineStarts(text)))
    return Result.fail(GitConfigParseError.make({ input: text, diagnostics }))
  }

  /**
   * Whether two documents are the same: the same text and the same structure scanned from it.
   *
   * @category predicates
   */
  static readonly equivalence = S.toEquivalence(this)

  /**
   * Parses git-config text into a document as an Effect that fails with `GitConfigParseError`.
   */
  static readonly parse = Effect.fn("GitConfig.parse")(function* (
    text: string
  ): Effect.fn.Return<GitConfig, GitConfigParseError> {
    return yield* Effect.fromResult(GitConfig.parseResult(text))
  })

  /**
   * The document's text, unedited characters exactly as they were parsed.
   */
  stringify(): string {
    return this.text
  }

  /**
   * The last value of a variable across every matching section, as git reads a single-valued variable.
   */
  get(address: GitConfigKeyAddress): O.Option<string> {
    return A.last(this.getAll(address))
  }

  /**
   * Every value of a variable across every matching section, in document order.
   */
  getAll(address: GitConfigKeyAddress): ReadonlyArray<string> {
    return pipe(sectionsMatching(this.text, address), A.flatMap(sectionValues(address.key)))
  }

  /**
   * Every `include` and `includeIf` directive, in document order, left unresolved.
   */
  includeDirectives(): ReadonlyArray<GitConfigInclude> {
    return pipe(scan(this.text).sections, A.filter(isIncludeSection), A.flatMap(sectionIncludes))
  }

  /**
   * Replaces the last occurrence of a variable, or adds it to the last matching section, or adds the section.
   */
  set(edit: GitConfigValueEdit): Result.Result<GitConfig, GitConfigEditError> {
    const text = this.text
    return editLastEntry({
      op: "set",
      text,
      edit,
      onFound: (found) => rebuild(applySplice(text, replaceValueSplice(text, found.entry, edit.value)))
    })
  }

  /**
   * Adds a variable line after its last occurrence, or to the last matching section, or in a new section.
   */
  append(edit: GitConfigValueEdit): Result.Result<GitConfig, GitConfigEditError> {
    const text = this.text
    return editLastEntry({
      op: "append",
      text,
      edit,
      onFound: (found) => {
        const offset = found.entry.offset + found.entry.length
        const separator = insertionSeparator({ text, offset, entry: O.some(found.entry) })
        const content = separator + sectionIndent(text, found.section) + valueLine(edit)
        return rebuild(applySplice(text, Splice.make({ offset, length: 0, content })))
      }
    })
  }

  /**
   * Removes the last occurrence of a variable.
   */
  unset(address: GitConfigKeyAddress): Result.Result<GitConfig, GitConfigEditError> {
    return removeEntries({ op: "unset", text: this.text, address, pick: A.takeRight(1) })
  }

  /**
   * Removes every occurrence of a variable across every matching section.
   */
  unsetAll(address: GitConfigKeyAddress): Result.Result<GitConfig, GitConfigEditError> {
    return removeEntries({ op: "unsetAll", text: this.text, address, pick: identity })
  }

  /**
   * Adds an empty section header at the end of the document.
   */
  addSection(address: GitConfigSectionAddress): Result.Result<GitConfig, GitConfigEditError> {
    const text = this.text
    return pipe(
      validated(sectionTarget(address), "addSection"),
      Result.map((target) => rebuild(appendAtEof(text, `${serializeHeader(target.section, target.subsection)}\n`)))
    )
  }

  /**
   * Removes every matching section, its entries and comments with it.
   */
  removeSection(address: GitConfigSectionAddress): Result.Result<GitConfig, GitConfigEditError> {
    const text = this.text
    return pipe(
      requireSections({ op: "removeSection", text, target: sectionTarget(address) }),
      Result.map((matches) =>
        A.map(matches, (target) =>
          Splice.make({ offset: target.offset, length: target.contentEnd - target.offset, content: "" })
        )
      ),
      Result.map((splices) => rebuild(applySplices(text, splices)))
    )
  }

  /**
   * Renames every matching section by rewriting only its bracketed header.
   */
  renameSection(rename: GitConfigSectionRename): Result.Result<GitConfig, GitConfigEditError> {
    const text = this.text
    const header = serializeHeader(rename.newSection, rename.newSubsection)
    return pipe(
      validated({ section: rename.newSection, subsection: rename.newSubsection }, "renameSection"),
      Result.flatMap(() => requireSections({ op: "renameSection", text, target: sectionTarget(rename) })),
      Result.map((matches) =>
        A.map(matches, (target) =>
          Splice.make({ offset: target.bracketOffset, length: target.bracketLength, content: header })
        )
      ),
      Result.map((splices) => rebuild(applySplices(text, splices)))
    )
  }
}

export declare namespace GitConfig {
  /**
   * {@link GitConfig} as it is encoded.
   *
   * @see {@link GitConfig} for the schema that decodes and checks this encoded input.
   * @category models
   */
  export interface Encoded {
    readonly text: string
    readonly sections: ReadonlyArray<GitConfigSection.Encoded>
  }
}

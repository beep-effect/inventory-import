/**
 * The contract every idiom scanner of the shared `PostToolUse` hook keeps, and the one parse of the edited file they
 * all read. The rule not to break: a scanner's key parts name a hint uniquely within one file, because the hook
 * remembers a shown hint by the digest of `[session, file, ...keyParts(hint)]`; a scanner added after the first leads
 * its key parts with its own `id`, so its keys cannot collide with another's.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { ParseResult } from "oxc-parser"
import { parseSync } from "oxc-parser"

import type { IdiomScanSource } from "./IdiomHook.schema.ts"
import { IdiomHookInput } from "./IdiomHook.schema.ts"

/**
 * One idiom scanner the hook runs: which files it reads, the hints it finds in one file, the parts of the key each
 * hint is remembered by, and the advisory message for the hints not yet shown. `render` receives only the hints new
 * to the session, in the order `hints` returned them. Its members are methods so a scanner of a narrower hint type
 * still sits in a list of scanners of any hint.
 *
 * @category models
 */
export interface IdiomScanner<H = unknown> {
  /** A short name, unique among the scanners. */
  readonly id: string
  /** Whether the scanner reads this file at all. */
  accepts(file: string): boolean
  /** The hints of one file, from its source and its one parse. */
  hints(parsed: ParseResult): (source: IdiomScanSource) => ReadonlyArray<H>
  hints(source: IdiomScanSource, parsed: ParseResult): ReadonlyArray<H>
  /** What a hint is remembered by within its session and file. */
  keyParts(hint: H): A.NonEmptyReadonlyArray<string>
  /** The advisory message for hints not yet shown. */
  render(hints: A.NonEmptyReadonlyArray<H>): string
}

/**
 * Parse a TypeScript source file once for every scanner, as a module, in TSX mode for a `.tsx` file.
 *
 * **Details**
 *
 * `self` — The file path; only its extension is read.
 *
 * `text` — The file's full text.
 *
 * Returns the `oxc-parser` result, errors included.
 *
 *
 * @category converting
 */
export const parseIdiomSource: {
  /**
   * Data-last. Reporting malformed TypeScript to the edit hook.
   *
   * **Example** (Reporting malformed TypeScript to the edit hook)
   *
   * ```ts
   * import { parseIdiomSource } from "./IdiomHook.rules.ts"
   *
   * parseIdiomSource("const =")("item.ts").errors.length > 0 // => true
   * ```
   */
  (text: string): (self: string) => ParseResult
  /**
   * Data-first. Parsing JSX with a TSX filename.
   *
   * **Example** (Parsing JSX with a TSX filename)
   *
   * ```ts
   * import { parseIdiomSource } from "./IdiomHook.rules.ts"
   *
   * parseIdiomSource("view.tsx", "const row = <span />").errors.length // => 0
   * ```
   */
  (self: string, text: string): ParseResult
} = dual(2, (self: string, text: string): ParseResult =>
  parseSync(self, text, { sourceType: "module", lang: Str.endsWith(".tsx")(self) ? "tsx" : "ts" })
)

/**
 * What an edit wrote: the new string of an Edit, none for a Write.
 *
 * **Details**
 *
 * `input` — The decoded payload.
 *
 * Returns the fragments a scanner limits itself to, or none to scan the whole file.
 *
 *
 * @category getters
 */
export const writtenFragments = (input: IdiomHookInput): O.Option<A.NonEmptyReadonlyArray<string>> =>
  IdiomHookInput.match(input, {
    Edit: (edit) => O.some(A.of(edit.tool_input.new_string)),
    Write: () => O.none()
  })

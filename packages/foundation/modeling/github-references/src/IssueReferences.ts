/**
 * GitHub's closing-keyword issue-reference grammar, as pure functions.
 *
 * **Details**
 *
 * GitHub links an issue to a pull request when the PR's description carries
 * `<keyword> #<number>` for one of nine documented keywords. Consumers speak
 * that grammar in two distinct dialects, and this module models exactly those
 * two — no service, no layer, nothing but strings in and values out:
 *
 * - **Inline-in-prose** (`harvestIssueReferences`): a reference may appear anywhere in
 *   running text — `"fixes #12 and closes #13"` — with mandatory whitespace
 *   and **no colon**, because that is the spelling GitHub itself scans PR
 *   bodies for. This is the dialect a release pipeline harvests from commit
 *   subjects and PR descriptions.
 * - **Bare-line** (`parseBareLineReference`): the whole line, after trimming, *is*
 *   the reference — `"Closes: #12"` — with an **optional colon**, because a
 *   generated references region writes one reference per line and a colon
 *   reads better there. GitHub does not require the colon; the region format
 *   allows it, so the parser must too. The dialects differ because their
 *   producers do: prose is written by humans for GitHub's scanner, the region
 *   is written by tooling for humans.
 *
 * Deliberately out of scope: cross-repo references (`owner/repo#N`) and
 * full-URL references (`https://github.com/owner/repo/issues/N`). Both are
 * real GitHub spellings, but neither dialect's producers emit them, and
 * guessing at their shape here would freeze an API nobody has driven.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "./internal/identity.ts"
import { parseEachLine } from "./internal/lines.ts"

/**
 * A documented GitHub closing keyword in canonical lowercase form.
 *
 * **Example** (Validate a canonical closing keyword)
 *
 * ```ts
 * import { ClosingKeyword } from "@beep/github-references/IssueReferences";
 * import * as S from "effect/Schema";
 *
 * S.is(ClosingKeyword)("fixes") // => true
 * ```
 *
 * @see {@link ClosingKeyword.Encoded} for the input alternatives including `"close"` and `"closes"`
 * @category models
 */
// literal-case: the closing keywords as GitHub documents and reads them
export const ClosingKeyword = LiteralKit([
  "close",
  "closes",
  "closed",
  "fix",
  "fixes",
  "fixed",
  "resolve",
  "resolves",
  "resolved"
]).pipe(
  $I.annotate("ClosingKeyword", { description: "A documented GitHub closing keyword in canonical lowercase form." })
)

export type ClosingKeyword = typeof ClosingKeyword.Type

export declare namespace ClosingKeyword {
  /**
   * A closing keyword as it is written.
   *
   * @see {@link ClosingKeyword} for the schema that distinguishes the cases including `"close"` and `"closes"`
   * @category models
   */
  export type Encoded = "close" | "closes" | "closed" | "fix" | "fixes" | "fixed" | "resolve" | "resolves" | "resolved"
}

/**
 * The nine closing keywords GitHub documents, lowercased.
 *
 * **Example** (Count the supported closing keywords)
 *
 * ```ts
 * import { CLOSING_KEYWORDS } from "@beep/github-references/IssueReferences";
 *
 * CLOSING_KEYWORDS.length // => 9
 * ```
 *
 * @category constants
 */
export const CLOSING_KEYWORDS = ClosingKeyword.literals

const CLOSING_KEYWORD_BY_NAME: R.ReadonlyRecord<string, ClosingKeyword> = ClosingKeyword.Enum

/**
 * A closing issue reference harvested from prose with its match offsets.
 *
 * **Example** (Validate a harvested reference with offsets)
 *
 * ```ts
 * import { IssueReference } from "@beep/github-references/IssueReferences";
 * import * as S from "effect/Schema";
 *
 * const reference = { issueNumber: 12, keyword: "fixes", start: 0, end: 9 };
 * S.is(IssueReference)(reference) // => true
 * ```
 *
 * @see {@link IssueReference.Encoded} for fields such as `issueNumber` and `keyword`
 * @category models
 */
export class IssueReference extends S.Opaque<IssueReference, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The referenced issue number. */
    issueNumber: S.Natural.pipe(S.annotateKey({ description: "The referenced safe integer issue number." })),
    /** The matched keyword, lowercased to its canonical form. */
    keyword: ClosingKeyword.pipe(
      S.annotateKey({
        description: "The matched closing keyword in canonical lowercase form."
      })
    ),
    /** Offset of the first character of the whole match (`keyword` through digits). */
    start: S.Natural.pipe(S.annotateKey({ description: "The offset of the first character of the whole match." })),
    /** Offset one past the last character of the whole match. */
    end: S.Natural.pipe(S.annotateKey({ description: "The offset one past the last character of the whole match." }))
  })
    .check(
      S.makeFilter(
        (reference) => (reference.end > reference.start ? undefined : "Expected end to be greater than start."),
        { description: "The exclusive end offset exceeds the start offset of the harvested match." }
      )
    )
    .pipe(
      $I.annotate("IssueReference", {
        description: "A closing issue reference harvested from prose with its match offsets."
      })
    )
) {}

export declare namespace IssueReference {
  /**
   * `IssueReference` as it is encoded.
   *
   * @see {@link IssueReference} for the schema that checks fields such as `issueNumber` and `keyword`
   * @category models
   */
  export interface Encoded {
    readonly issueNumber: number
    readonly keyword: ClosingKeyword.Encoded
    readonly start: number
    readonly end: number
  }
}

/**
 * The closing issue reference carried by a whole bare line.
 *
 * **Details**
 *
 * No offsets: in the bare-line dialect the whole line is the reference, so
 * positions within it locate nothing a caller acts on.
 *
 * {@link ClosingKeyword} lists the words that can introduce the issue number.
 *
 * **Example** (Validate a whole-line reference)
 *
 * ```ts
 * import { BareLineReference } from "@beep/github-references/IssueReferences";
 * import * as S from "effect/Schema";
 *
 * S.is(BareLineReference)({ issueNumber: 12, keyword: "closes" }) // => true
 * ```
 *
 * @see {@link BareLineReference.Encoded} for the `issueNumber` and `keyword` fields
 * @see {@link IssueReference} for the reference with source offsets
 * @category models
 */
export class BareLineReference extends S.Opaque<BareLineReference, { readonly brand: unique symbol }>()(
  S.Struct({
    /** The referenced issue number. */
    issueNumber: S.Natural.pipe(S.annotateKey({ description: "The referenced safe integer issue number." })),
    /** The matched keyword, lowercased to its canonical form. */
    keyword: ClosingKeyword.pipe(
      S.annotateKey({
        description: "The matched closing keyword in canonical lowercase form."
      })
    )
  }).pipe(
    $I.annotate("BareLineReference", { description: "The closing issue reference carried by a whole bare line." })
  )
) {}

export declare namespace BareLineReference {
  /**
   * `BareLineReference` as it is encoded.
   *
   * @see {@link BareLineReference} for the schema that checks the `issueNumber` and `keyword` fields
   * @category models
   */
  export interface Encoded {
    readonly issueNumber: number
    readonly keyword: ClosingKeyword.Encoded
  }
}

const CLOSING_KEYWORD_ALTERNATION = A.join(CLOSING_KEYWORDS, "|")

const INLINE_PATTERN = new RegExp(`\\b(${CLOSING_KEYWORD_ALTERNATION})\\s+#(\\d+)`, "gi")

const BARE_LINE_PATTERN = new RegExp(`^(${CLOSING_KEYWORD_ALTERNATION}):?[ \\t]+#(\\d+)$`, "i")

/**
 * Every inline closing reference in `text`, in document order.
 *
 * **Details**
 *
 * The **inline-in-prose** dialect: case-insensitive `<keyword> #<number>`
 * anywhere in the text, whitespace mandatory, colon not accepted — a colon
 * spelling belongs to the bare-line dialect and {@link parseBareLineReference}.
 * Duplicates are preserved: whether `fixes #1, fixes #1` means one reference
 * or two is the caller's business, not a parser's.
 *
 * The keyword needs only a word boundary before it, so markdown emphasis,
 * brackets and list markers around a reference do not hide it; a match's
 * span runs from the keyword through the last digit and excludes them.
 *
 * A match whose digits exceed `Number.MAX_SAFE_INTEGER` is skipped, not
 * misparsed. Cross-repo (`owner/repo#N`) and full-URL references are not
 * recognized.
 *
 * **Example** (Harvest inline closing references with offsets)
 *
 * ```ts
 * import { harvestIssueReferences } from "@beep/github-references/IssueReferences";
 * import * as A from "effect/Array";
 * import { pipe } from "effect/Function";
 *
 * const references = harvestIssueReferences("fixes #12 and closes #13");
 * pipe(
 *   references,
 *   A.map(({ issueNumber, keyword, start, end }) => `${keyword} #${issueNumber} at ${start}-${end}`),
 *   A.join(", ")
 * )
 * // => "fixes #12 at 0-9, closes #13 at 14-24"
 * ```
 *
 * @category converting
 */
export const harvestIssueReferences = (text: string): ReadonlyArray<IssueReference> => {
  const references: Array<IssueReference> = []
  const pattern = new RegExp(INLINE_PATTERN)
  let match: RegExpExecArray | null
  while ((match = pattern.exec(text)) !== null) {
    const issueNumber = Number(A.getUnsafe(match, 2))
    if (!Number.isSafeInteger(issueNumber)) continue
    const keyword = O.getOrThrow(R.get(CLOSING_KEYWORD_BY_NAME, Str.toLowerCase(A.getUnsafe(match, 1))))
    references.push(
      IssueReference.make({ issueNumber, keyword, start: match.index, end: match.index + match[0].length })
    )
  }
  return references
}

/**
 * The reference a whole line carries, or `Option.none()`.
 *
 * **Details**
 *
 * The **bare-line** dialect: after trimming, the entire line must be
 * `<keyword>[:] #<number>` — keyword case-insensitive, colon optional,
 * whitespace before the `#` mandatory. Trailing prose, a missing keyword, or
 * anything else at all is a rejection, never a partial parse; a line carries
 * one reference or none. Digits past `Number.MAX_SAFE_INTEGER` reject too,
 * for the same reason {@link harvestIssueReferences} skips them.
 *
 * **Example** (Parse a closing reference with an optional colon)
 *
 * ```ts
 * import { parseBareLineReference } from "@beep/github-references/IssueReferences";
 * import * as O from "effect/Option";
 *
 * const reference = parseBareLineReference("Closes: #12");
 * O.map(reference, ({ issueNumber, keyword }) => `${keyword} #${issueNumber}`) // => O.some("closes #12")
 * ```
 *
 * @category converting
 */
export const parseBareLineReference = (line: string): O.Option<BareLineReference> => {
  const match = BARE_LINE_PATTERN.exec(Str.trim(line))
  if (match === null) return O.none()
  const issueNumber = Number(A.getUnsafe(match, 2))
  if (!Number.isSafeInteger(issueNumber)) return O.none()
  const keyword = O.getOrThrow(R.get(CLOSING_KEYWORD_BY_NAME, Str.toLowerCase(A.getUnsafe(match, 1))))
  return BareLineReference.makeOption({ issueNumber, keyword })
}

/**
 * Every bare-line reference a whole text carries, one per line.
 *
 * **Details**
 *
 * The per-line convenience over {@link parseBareLineReference}: split on
 * `"\n"` (the parser's own trim absorbs a `"\r"`, so CRLF input needs no
 * special case), parse each line, and collect the accepted references in
 * line order. Rejected lines simply contribute nothing. The results carry
 * **no line numbers** — deliberately, because {@link BareLineReference} has
 * none and most consumers only aggregate the references; a consumer that
 * needs positions keeps its own split loop.
 *
 * **Example** (Collect accepted lines in order)
 *
 * ```ts
 * import { parseBareLines } from "@beep/github-references/IssueReferences";
 * import * as A from "effect/Array";
 * import { pipe } from "effect/Function";
 *
 * const references = parseBareLines("Closes: #12\r\nnot a reference\nfixes #13");
 * pipe(references, A.map(({ issueNumber, keyword }) => `${keyword} #${issueNumber}`), A.join(", "))
 * // => "closes #12, fixes #13"
 * ```
 *
 * @category converting
 */
export const parseBareLines = (text: string): ReadonlyArray<BareLineReference> =>
  parseEachLine(parseBareLineReference)(text)

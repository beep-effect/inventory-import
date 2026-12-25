/**
 * A law in the shape of the bans that came with a list of today's files: every code file git would commit is read,
 * but the folders it leaves out; each place it refuses is said with what to write instead; a listed file is passed
 * at the number of places it breaks the rule, which may only fall, against the files there are and against main
 * (`ledger.ts`). The bans differ in what they read and in their words, which a `ListedSpec` gives.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { RepoError } from "../../../Cli.errors.ts"
import { Repo } from "../../../Repo.service.ts"
import type { Line } from "../../../Report.schema.ts"
import { err, out } from "../../../Report.schema.ts"
import { readEntries, readLine } from "../../../Text.schema.ts"
import { $I } from "../../../internal/identity.ts"
import type { RewriteDraft } from "../../Fix/Fix.schema.ts"
import type { Stopped } from "./budget.ts"
import { LawRead, Unread, unreadable } from "./budget.ts"
import { hashedKitFiles } from "./kit.ts"
import type { EditLedger, Ledger } from "./ledger.ts"
import { Standing, ledgerAgainst, readLedger, standingOf, standingWords } from "./ledger.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { parsedAs } from "./tryCode.ts"

/**
 * What one file gives a law: the line of each place that breaks its rule, or where and why it was not read. A line
 * with two places is said twice: the ledger counts places, not lines.
 *
 * @category models
 */
export type ListedRead = LawRead<number>

/**
 * A file that may hold a number of places that break a law's rule for good, with the reason: code that cannot follow
 * the rule without changing what it does. Adding one needs a decision of its own.
 *
 * @category models
 */
export interface ListedException {
  /** The file, from the root. */
  readonly file: string
  /** How many places it may hold: exactly these, so one fixed lowers it. */
  readonly places: number
  /** Why the code cannot follow the rule, in words. */
  readonly reason: string
}

/**
 * The file a law reads besides its tree: its path from the root, its text, and the comments the parser gave.
 *
 * @category models
 */
export interface ListedSource {
  readonly file: string
  readonly source: string
  readonly comments: ReadonlyArray<unknown>
}

/**
 * One law of this shape: its name, its words, what it leaves out, its list, and how it reads a file's tree.
 *
 * @category models
 */
export interface ListedSpec {
  /** The root script's name, as the output starts: `dual:check`. */
  readonly check: string
  /** What the rule asks for, as a clause: "every helper of two values takes the one it acts on first and is dual". */
  readonly rule: string
  /** What a place breaks and what to write instead, as the line for it says. */
  readonly instead: string
  /**
   * The ledger's file, from the root (`ledger.ts`), or none once the sweep emptied and deleted it: then every place
   * outside an exception is refused, and nothing is compared with main.
   */
  readonly ledger: O.Option<string>
  /** The paths not read, from the root, a folder with its closing slash. */
  readonly leftOut: ReadonlyArray<string>
  /** Whether the files beep-effect's kit holds by their hashes are not read either (`kit.ts`). */
  readonly leavesHashedKit: boolean
  /** Skip a syntax visitor that cannot find a place here, without narrowing the full ledger audit. */
  readonly readsEdit?: (file: string) => boolean
  /** A narrower source scope, such as the UI packages discovered from their manifests. */
  readonly readsFile?: (file: string) => boolean
  /**
   * The narrower scope of a law whose files the UI packages decide, given their source roots (`uiPackages`): whoever
   * runs its fix reads the roots once and takes this in place of `readsFile` (`scopedToUi`).
   */
  readonly readsUi?: (sources: ReadonlyArray<string>) => (file: string) => boolean
  /** The offsets in a file's tree that break the rule, given the file's path, text and comments beside it. */
  readonly offsets: {
    /**
     * Data-last. Finding a zero-length comparison in a parsed file.
     *
     * **Example** (Finding a zero-length comparison in a parsed file)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { emptyChecksSpec } from "../IdiomRules.check.ts"
     * import type { ListedSpec } from "./listed.ts"
     * import { parsedAs } from "./tryCode.ts"
     *
     * const file = "sizes.ts"
     * const source = "export const matches = (items: ReadonlyArray<number>) => items.length === 0"
     * const parsed = parsedAs({ file, source })
     * const program = O.getOrThrow(parsed.program)
     * const read = { file, source, comments: parsed.comments }
     * const spec: ListedSpec = emptyChecksSpec
     * spec.offsets(read)(program).length // => 1
     * ```
     */
    (read: ListedSource): (program: Node) => ReadonlyArray<number>
    /**
     * Data-first. Accepting a nonzero size threshold.
     *
     * **Example** (Accepting a nonzero size threshold)
     *
     * ```ts
     * import * as O from "effect/Option"
     * import { emptyChecksSpec } from "../IdiomRules.check.ts"
     * import type { ListedSpec } from "./listed.ts"
     * import { parsedAs } from "./tryCode.ts"
     *
     * const file = "sizes.ts"
     * const source = "export const matches = (items: ReadonlyArray<number>) => items.length > 2"
     * const parsed = parsedAs({ file, source })
     * const program = O.getOrThrow(parsed.program)
     * const read = { file, source, comments: parsed.comments }
     * const spec: ListedSpec = emptyChecksSpec
     * spec.offsets(program, read).length // => 0
     * ```
     */
    (program: Node, read: ListedSource): ReadonlyArray<number>
  }
  /**
   * The rewrites that repair the places in a file's tree without changing what the code does, from the same tree and
   * text `offsets` reads, each edit at offsets of that text. A fix drafts them without naming its law: the one-parse
   * runner adds `check`. A law with none repairs nothing; the runner gives the tree to every law that has one.
   */
  readonly fix?: {
    /**
     * Data-last. Rewriting each `var` of a parsed file.
     *
     * **Example** (Rewriting each `var` of a parsed file)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { dual } from "effect/Function"
     * import * as O from "effect/Option"
     * import * as Str from "effect/String"
     * import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
     * import { emptyChecksSpec } from "../IdiomRules.check.ts"
     * import type { ListedSource, ListedSpec } from "./listed.ts"
     * import type { Node } from "./tryCode.ts"
     * import { parsedAs } from "./tryCode.ts"
     *
     * const lets: Exclude<ListedSpec["fix"], undefined> = dual(
     *   2,
     *   (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
     *     Str.startsWith("var ")(read.source)
     *       ? A.of(RewriteDraft.make({ at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
     *       : A.empty()
     * )
     * const file = "counts.ts"
     * const source = "var count = 1"
     * const parsed = parsedAs({ file, source })
     * const program = O.getOrThrow(parsed.program)
     * const read = { file, source, comments: parsed.comments }
     * const spec: ListedSpec = { ...emptyChecksSpec, fix: lets }
     * const drafts = spec.fix?.(read)(program) ?? []
     * A.length(drafts) // => 1
     * ```
     */
    (read: ListedSource): (program: Node) => ReadonlyArray<RewriteDraft>
    /**
     * Data-first. Leaving a file with no place to repair.
     *
     * **Example** (Leaving a file with no place to repair)
     *
     * ```ts
     * import * as A from "effect/Array"
     * import { dual } from "effect/Function"
     * import * as O from "effect/Option"
     * import * as Str from "effect/String"
     * import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
     * import { emptyChecksSpec } from "../IdiomRules.check.ts"
     * import type { ListedSource, ListedSpec } from "./listed.ts"
     * import type { Node } from "./tryCode.ts"
     * import { parsedAs } from "./tryCode.ts"
     *
     * const lets: Exclude<ListedSpec["fix"], undefined> = dual(
     *   2,
     *   (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
     *     Str.startsWith("var ")(read.source)
     *       ? A.of(RewriteDraft.make({ at: 0, what: "let for var", edits: [SpanEdit.make({ start: 0, end: 3, text: "let" })] }))
     *       : A.empty()
     * )
     * const file = "counts.ts"
     * const source = "let count = 1"
     * const parsed = parsedAs({ file, source })
     * const program = O.getOrThrow(parsed.program)
     * const read = { file, source, comments: parsed.comments }
     * const spec: ListedSpec = { ...emptyChecksSpec, fix: lets }
     * const drafts = spec.fix?.(program, read) ?? []
     * A.length(drafts) // => 0
     * ```
     */
    (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft>
  }
  /** The files that may hold places for good, each with its number and reason. */
  readonly exceptions: ReadonlyArray<ListedException>
}

/**
 * How many of a file's places its law's exceptions allow: none for a file they do not name.
 *
 * **Example** (Reading the allowed count for a file)
 *
 * ```ts
 * import { exceptedIn } from "./listed.ts"
 *
 * exceptedIn({ exceptions: [{ file: "a.ts", places: 2, reason: "…" }] })("a.ts") // => 2
 * ```
 *
 * @category getters
 */
export const exceptedIn =
  (spec: Pick<ListedSpec, "exceptions">) =>
  (file: string): number =>
    O.match(
      A.findFirst(spec.exceptions, (exception) => exception.file === file),
      { onNone: () => 0, onSome: (exception) => exception.places }
    )

/**
 * The fields of the cases every law with a ledger answers with, whatever it reads: that a place breaks the rule,
 * that only the ledger or what it reads does not hold, that git could not list the files, and what the ledger says. A law's own finding spreads them beside its own cases.
 *
 * @category constants
 */
export const ledgerLawCases = {
  // A place breaks the rule.
  Broken: {},
  // No place breaks it, but the ledger, or what the law reads, does not hold.
  Unheld: {},
  Unlisted: {
    why: S.String.pipe(
      $I.annotate("LedgerListingWhy", { description: "What git said when it could not list the files" }),
      S.annotateKey({ description: "What git said when it could not list the files" })
    )
  },
  Ledger: {
    said: S.String.pipe(
      $I.annotate("Said", { description: "What the ledger says against the files and against main" }),
      S.annotateKey({ description: "What the ledger says against the files and against main" })
    )
  }
}

/**
 * The count of files with listed places, reported when a law passes.
 *
 * @category constants
 */
export const listedPlaces = {
  listed: S.Int.pipe(
    $I.annotate("Listed", { description: "The number of files with places held in the ledger" }),
    S.annotateKey({ description: "How many files the ledger still lists, each holding its number of places" })
  )
}

/** How a listed file's number moved, and what to do. */
const movedWords = S.String.pipe(S.annotateKey({ description: "How it moved, and what to do" }))

/**
 * The file, ledger standing and explanation used by laws that count places in a file.
 *
 * @category constructors
 */
export const standingFindingFields = (fileDescription = "A listed file whose number of places moved") => ({
  file: S.String.pipe(S.annotateKey({ description: fileDescription })),
  standing: Standing.pipe(S.annotateKey({ description: "How its number stands against the ledger's" })),
  words: movedWords
})

/**
 * The file, whether its number grew, and explanation used by laws that count places in a file and say only whether
 * the number grew.
 *
 * @category constructors
 */
export const grewFindingFields = (fileDescription: string) => ({
  file: S.String.pipe(S.annotateKey({ description: fileDescription })),
  grew: S.Boolean.pipe(
    S.annotateKey({ description: "Whether its number rose above the ledger's, which is code that breaks the rule" })
  ),
  words: movedWords
})

/**
 * The field of what a ledger says against the files and against main, for a law whose finding names no schema for
 * it.
 *
 * @category constructors
 */
export const ledgerSaidCase = () => ({
  said: S.String.pipe(S.annotateKey({ description: "What the ledger says against the files and against main" }))
})

/**
 * The field of what git said when it could not list the files, for a law whose finding names no schema for it.
 *
 * @category constructors
 */
export const unlistedCase = () => ({
  why: S.String.pipe(S.annotateKey({ description: "What git said when it could not list the files" }))
})

/**
 * The fields of a package that could not be read, for a run that goes on with the other packages.
 *
 * @category constructors
 */
export const unreadPackageCase = () => ({
  path: S.String.pipe(S.annotateKey({ description: "The file or folder that could not be read, from the root" })),
  why: S.String.pipe(S.annotateKey({ description: "What stopped the reading" }))
})

/**
 * The fields of a comment that silences a rule: its place and its directive, as written.
 *
 * @category constructors
 */
export const silencedCase = () => ({
  place: S.String.pipe(S.annotateKey({ description: "The file and line of the comment, as file:line" })),
  directive: S.String.pipe(S.annotateKey({ description: "The comment's directive, as written" }))
})

/**
 * The location and reason a law stopped reading a file.
 *
 * @category constructors
 */
export const unreadFindingCase = () => ({
  place: S.String.pipe(S.annotateKey({ description: "The file and line the law stopped at, as file:line" })),
  why: S.String.pipe(S.annotateKey({ description: "Why the law did not read the file, in words" }))
})

/**
 * The field of a place that breaks a law's rule: its file and line.
 *
 * @category constructors
 */
export const placeAtCase = () => ({
  place: S.String.pipe(S.annotateKey({ description: "The file and line, as file:line" }))
})

/**
 * The cases every law with a ledger answers with beside its own: `ledgerLawCases`, a listed file whose number moved
 * (`fileDescription` names that file) and a file it could not read.
 *
 * @category constructors
 */
export const ledgerLawFindingCases = (fileDescription?: string) => ({
  ...ledgerLawCases,
  Standing: standingFindingFields(fileDescription),
  Unread: unreadFindingCase()
})

/**
 * What a law with a list of today's files finds
 *
 * **Details**
 *
 * A union of `Clean`, which carries no fields, `At`, which carries the place as file:line, and the cases shared by ledger laws.
 *
 * @see {@link ListedFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Broken.Encoded`
 * @category models
 */
export const ListedFinding = S.TaggedUnion({
  Clean: {},
  At: placeAtCase(),
  ...ledgerLawFindingCases()
}).pipe($I.annotate("ListedFinding", { description: "What a law with a list of today's files finds" }))

export type ListedFinding = typeof ListedFinding.Type

/** The ledger's standing, named apart from the `Standing` case inside `ListedFinding`'s namespace. */
type LedgerStandingEncoded = Standing.Encoded

export declare namespace ListedFinding {
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<ListedFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `ListedFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Broken"`.
   *
   * @category models
   */
  export type Broken = Extract<ListedFinding, { readonly _tag: "Broken" }>
  /**
   * The wire representation of the `Broken` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Broken {
    /**
     * The `Broken` case of `ListedFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Broken"
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Unheld"`.
   *
   * @category models
   */
  export type Unheld = Extract<ListedFinding, { readonly _tag: "Unheld" }>
  /**
   * The wire representation of the `Unheld` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unheld {
    /**
     * The `Unheld` case of `ListedFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unheld"
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<ListedFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `ListedFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"At"`. Read the decoded payload from `place`.
   *
   * @category models
   */
  export type At = Extract<ListedFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `ListedFinding` in its serialized form, with `place`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly place: string
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Standing"`.
   *
   * @category models
   */
  export type Standing = Extract<ListedFinding, { readonly _tag: "Standing" }>
  /**
   * The wire representation of the `Standing` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Standing {
    /**
     * The `Standing` case of `ListedFinding` in its serialized form, with `file`, `standing`, `words`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Standing"
      readonly file: string
      readonly standing: LedgerStandingEncoded
      readonly words: string
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Ledger"`. Read the decoded payload from `said`.
   *
   * @category models
   */
  export type Ledger = Extract<ListedFinding, { readonly _tag: "Ledger" }>
  /**
   * The wire representation of the `Ledger` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Ledger {
    /**
     * The `Ledger` case of `ListedFinding` in its serialized form, with `said`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Ledger"
      readonly said: string
    }
  }
  /**
   * Narrows `ListedFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<ListedFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `ListedFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `ListedFinding` in its serialized form, with `place`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly place: string
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `ListedFinding` schema.
   *
   * @see {@link ListedFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Broken.Encoded`
   * @category models
   */
  export type Encoded =
    | Clean.Encoded
    | Broken.Encoded
    | Unheld.Encoded
    | Unlisted.Encoded
    | At.Encoded
    | Standing.Encoded
    | Ledger.Encoded
    | Unread.Encoded
}

/**
 * The encoded cases every law with a ledger shares, whatever it reads: a heading, files git could not list, a listed
 * file whose number moved and what the ledger says. A law's own `Encoded` adds its clean case and its places.
 *
 * @category models
 */
export type LedgerCasesEncoded =
  | ListedFinding.Broken.Encoded
  | ListedFinding.Unheld.Encoded
  | ListedFinding.Unlisted.Encoded
  | ListedFinding.Standing.Encoded
  | ListedFinding.Ledger.Encoded

/**
 * The encoded cases of `ledgerLawFindingCases`: `LedgerCasesEncoded` and a file the law could not read.
 *
 * @category models
 */
export type LedgerLawEncoded = LedgerCasesEncoded | ListedFinding.Unread.Encoded

/**
 * Whether `file` is a Bombadil specification (`*.bombadil.ts`): Bombadil runs these files in its own browser-page
 * runtime where Effect cannot be imported, so the repository's Effect source laws do not read them.
 *
 * @category predicates
 */
export const isBombadilSpec = (file: string): boolean => Str.endsWith(".bombadil.ts")(file)

const isCode = (file: string) => Str.match(/\.[cm]?[jt]sx?$/)(file).pipe(O.isSome) && !isBombadilSpec(file)

/** Whether a law's own narrower scope takes a file: every file when it has none. */
const narrowedTo =
  (spec: Pick<ListedSpec, "readsFile">) =>
  (file: string): boolean =>
    O.match(O.fromUndefinedOr(spec.readsFile), { onNone: () => true, onSome: (reads) => reads(file) })

/**
 * Whether a law reads a file: the one scope its run over the tree lists and its fix is given.
 *
 * **Details**
 *
 * The file, from the root, is code, sits in no folder of `leftOut`, is not one of `hashedKit` (the files beep-effect's
 * kit holds by their hashes) when the law leaves the kit out, and passes `readsFile` when the law has one. The law's
 * exceptions are not read here.
 *
 * @category predicates
 */
export const readsFileOf: {
  /**
   * Data-last. Leaving a folder the law leaves out.
   *
   * **Example** (Leaving a folder the law leaves out)
   *
   * ```ts
   * import { emptyChecksSpec } from "../IdiomRules.check.ts"
   * import { readsFileOf } from "./listed.ts"
   *
   * readsFileOf({ file: "vendor/a.ts", hashedKit: [] })(emptyChecksSpec) // => false
   * ```
   */
  (at: { readonly file: string; readonly hashedKit: ReadonlyArray<string> }): (spec: ListedSpec) => boolean
  /**
   * Data-first. Reading a file of code.
   *
   * **Example** (Reading a file of code)
   *
   * ```ts
   * import { emptyChecksSpec } from "../IdiomRules.check.ts"
   * import { readsFileOf } from "./listed.ts"
   *
   * readsFileOf(emptyChecksSpec, { file: "src/a.ts", hashedKit: [] }) // => true
   * ```
   */
  (spec: ListedSpec, at: { readonly file: string; readonly hashedKit: ReadonlyArray<string> }): boolean
} = dual(
  2,
  (spec: ListedSpec, at: { readonly file: string; readonly hashedKit: ReadonlyArray<string> }): boolean =>
    isCode(at.file) &&
    !A.some(spec.leftOut, (path) => Str.startsWith(path)(at.file)) &&
    !(spec.leavesHashedKit && A.contains(at.hashedKit, at.file)) &&
    narrowedTo(spec)(at.file)
)

/**
 * A law with its scope narrowed to the UI packages whose source roots are `sources`, when the UI packages decide its
 * files: its `readsUi` given the roots, in place of `readsFile`. Any other law is given back as it is.
 *
 * @category combinators
 */
export const scopedToUi: {
  /**
   * Data-last. Reading a component file of a UI package.
   *
   * **Example** (Reading a component file of a UI package)
   *
   * ```ts
   * import { propsTypesSpec } from "../PropsTypes.check.ts"
   * import { readsFileOf, scopedToUi } from "./listed.ts"
   *
   * const file = "packages/review/src/Region/Panel.component.tsx"
   * readsFileOf(scopedToUi(["packages/review/src/"])(propsTypesSpec), { file, hashedKit: [] }) // => true
   * ```
   */
  (sources: ReadonlyArray<string>): (spec: ListedSpec) => ListedSpec
  /**
   * Data-first. Giving back a law the UI packages do not scope.
   *
   * **Example** (Giving back a law the UI packages do not scope)
   *
   * ```ts
   * import { emptyChecksSpec } from "../IdiomRules.check.ts"
   * import { scopedToUi } from "./listed.ts"
   *
   * scopedToUi(emptyChecksSpec, ["packages/review/src/"]) === emptyChecksSpec // => true
   * ```
   */
  (spec: ListedSpec, sources: ReadonlyArray<string>): ListedSpec
} = dual(2, (spec: ListedSpec, sources: ReadonlyArray<string>): ListedSpec =>
  spec.readsUi === undefined ? spec : { ...spec, readsFile: spec.readsUi(sources) }
)

/**
 * The lines of one file that break the rule `offsets` reads, or where and why it was not read.
 *
 * @category getters
 */
export const readListed: {
  /**
   * Data-last. Converting an offending source offset to its line.
   *
   * **Example** (Converting an offending source offset to its line)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   * import { foundIn } from "./budget.ts"
   * import { readListed } from "./listed.ts"
   *
   * const source = "export const a = 1\nexport const b = 2"
   * const report = readListed(() => [O.getOrThrow(Str.indexOf("b =")(source))])({ file: "a.ts", source })
   * foundIn(report) // => [2]
   * ```
   */
  (
    offsets: (program: Node, read: ListedSource) => ReadonlyArray<number>
  ): (input: { readonly file: string; readonly source: string }) => ListedRead
  /**
   * Data-first. Converting an offending source offset to its line.
   *
   * **Example** (Converting an offending source offset to its line)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import * as Str from "effect/String"
   * import { foundIn } from "./budget.ts"
   * import { readListed } from "./listed.ts"
   *
   * const source = "export const a = 1\nexport const b = 2"
   * const report = readListed({ file: "a.ts", source }, () => [O.getOrThrow(Str.indexOf("b =")(source))])
   * foundIn(report) // => [2]
   * ```
   */
  (
    input: { readonly file: string; readonly source: string },
    offsets: (program: Node, read: ListedSource) => ReadonlyArray<number>
  ): ListedRead
} = dual(
  2,
  (
    input: { readonly file: string; readonly source: string },
    offsets: (program: Node, read: ListedSource) => ReadonlyArray<number>
  ) => listedReader(input)(offsets)
)

/**
 * Parse one revision once. Each law still interprets the same source, comments and parse failure independently.
 *
 * **Example** (Locating two findings in one parse)
 *
 * ```ts
 * import { foundIn } from "./budget.ts"
 * import { listedReader } from "./listed.ts"
 *
 * const read = listedReader({ file: "a.ts", source: "let a = 1\nlet b = 2" })
 * foundIn(read(() => [0])) // => [1]
 * foundIn(read(() => [10])) // => [2]
 * ```
 *
 * @category getters
 */
export const listedReader = (input: {
  readonly file: string
  readonly source: string
}): ((offsets: (program: Node, read: ListedSource) => ReadonlyArray<number>) => ListedRead) => {
  const lineAt = linesOf(input.source)
  const unreadAt = (stopped: Stopped) => (): ListedRead =>
    LawRead.Stopped({ line: lineAt(stopped.at), unread: stopped.unread })
  const refused = O.fromUndefinedOr(unreadable(input.source))
  if (O.isSome(refused)) return unreadAt(refused.value)
  const whole = parsedAs(input)
  if (O.isSome(whole.failed)) return unreadAt(whole.failed.value)
  const { program, comments } = whole
  if (O.isNone(program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) })
  return (offsets) =>
    LawRead.Read({
      found: A.sort(A.map(offsets(program.value, { ...input, comments }), lineAt), Order.Number)
    })
}

/**
 * The line of a law that could not ask git for its files, with what git said.
 *
 * @category formatting
 */
export const unlistedLine = ({ why }: { readonly why: string }): Line =>
  err(`git could not list the files, so none was checked: ${why}`)

/**
 * The lines printed by ledger-backed laws for files git could not list, a changed standing, a ledger message or an
 * unread file.
 *
 * @category constants
 */
export const ledgerFindingLines = {
  Unlisted: unlistedLine,
  Standing: ({ file, words }: { readonly file: string; readonly words: string }) => err(`${file}  ${words}`),
  Ledger: ({ said }: { readonly said: string }) => err(said),
  Unread: ({ place, why }: ListedFinding.Unread) => err(`${place}  ${why}`)
}

/**
 * The parts of a ledger law's finding union that `answeredFindings` reads: its type, which finding is a place that
 * breaks the rule or a listed file whose number grew, and the two headings that go before them.
 *
 * @category models
 */
export interface AnsweredLaw<Finding> {
  readonly Type: Finding
  readonly guards: {
    readonly At: (finding: unknown) => boolean
    readonly Standing: (finding: unknown) => finding is { readonly standing: Standing }
  }
  readonly cases: {
    readonly Broken: { readonly make: (input: {}) => Finding }
    readonly Unheld: { readonly make: (input: {}) => Finding }
  }
}

/**
 * What a ledger law found: its problems, and the finding it answers with when there are none.
 *
 * @category models
 */
export interface Answered<Finding> {
  readonly problems: ReadonlyArray<Finding>
  readonly clean: Finding
}

/**
 * A ledger law's answer: its problems under the heading they earn, or its clean finding when there are none. A place
 * that breaks the rule, or a listed file whose number grew, makes the heading `Broken`; any other problem only means
 * the ledger, or what the law reads, does not hold, so the heading is `Unheld`.
 *
 * @category combinators
 */
export const answeredFindings: {
  /**
   * Data-last: the law first, for a pipe over what it found.
   *
   * **Example** (Answering clean when nothing was found)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { pipe } from "effect/Function"
   * import { ListedFinding, answeredFindings } from "./listed.ts"
   *
   * const found = pipe({ problems: [], clean: ListedFinding.cases.Clean.make({}) }, answeredFindings(ListedFinding))
   * A.map(found, (finding) => finding._tag) // => ["Clean"]
   * ```
   */
  <Finding>(law: AnsweredLaw<Finding>): (self: Answered<Finding>) => ReadonlyArray<Finding>
  /**
   * Data-first: what the law found, then the law.
   *
   * **Example** (Heading a place that breaks the rule)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import { ListedFinding, answeredFindings } from "./listed.ts"
   *
   * const found = answeredFindings(
   *   { problems: [ListedFinding.cases.At.make({ place: "a.ts:3" })], clean: ListedFinding.cases.Clean.make({}) },
   *   ListedFinding
   * )
   * A.map(found, (finding) => finding._tag) // => ["Broken", "At"]
   * ```
   */
  <Finding>(self: Answered<Finding>, law: AnsweredLaw<Finding>): ReadonlyArray<Finding>
} = dual(2, <Finding>(self: Answered<Finding>, law: AnsweredLaw<Finding>): ReadonlyArray<Finding> =>
  A.isReadonlyArrayNonEmpty(self.problems)
    ? A.prepend(
        self.problems,
        A.some(
          self.problems,
          (problem) =>
            law.guards.At(problem) || (law.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
        )
          ? law.cases.Broken.make({})
          : law.cases.Unheld.make({})
      )
    : A.of(self.clean)
)

/**
 * Read each file and compare its finding count with the ledger. An unread file keeps every diagnostic because its
 * count is unknown. A file whose count grew shows the change before its findings so the new places can be located.
 * Results follow the caller's file order.
 *
 * **Example** (Keeping all diagnostics when a file was only partly read)
 *
 * ```ts
 * import * as Effect from "effect/Effect"
 * import { heldFindings } from "./listed.ts"
 *
 * const found = await Effect.runPromise(heldFindings({
 *   files: ["a.ts"], ledger: { "a.ts": 2 }, path: "ledgers/names.json",
 *   read: () => Effect.succeed(["a.ts:3", "unread"]),
 *   isUnread: (finding) => finding === "unread", report: ({ words }) => words
 * }))
 * found // => ["a.ts:3", "unread"]
 * ```
 *
 * @category programs
 */
export const heldFindings = <Finding, E, R>(input: {
  readonly files: ReadonlyArray<string>
  readonly ledger: Ledger
  readonly path: string
  readonly read: (file: string) => Effect.Effect<ReadonlyArray<Finding>, E, R>
  readonly isUnread: (finding: NoInfer<Finding>) => boolean
  readonly report: (at: {
    readonly file: string
    readonly words: string
    readonly standing: Standing
  }) => NoInfer<Finding>
}): Effect.Effect<ReadonlyArray<Finding>, E, R> =>
  Effect.map(
    Effect.forEach(input.files, (file) => Effect.map(input.read(file), (found) => ({ file, found })), {
      concurrency: 16
    }),
    (results) =>
      A.flatMap(results, ({ file, found }): ReadonlyArray<Finding> => {
        if (A.some(found, input.isUnread)) return found
        const standing = standingOf(input.ledger, { file, now: A.length(found) })
        if (O.isNone(standing)) return found
        const words = standingWords(standing.value, input.path)
        if (O.isNone(words)) return A.empty()
        const change = input.report({ file, words: words.value, standing: standing.value })
        return Standing.guards.Grew(standing.value) ? A.prepend(found, change) : A.of(change)
      })
  )

/**
 * The line each finding of `spec`'s law prints.
 *
 * @category formatting
 */
export const listedSentence = (spec: ListedSpec): ((finding: ListedFinding) => Line) => {
  const notRead = `${A.join(spec.leftOut, ", ")}${spec.leavesHashedKit ? " and the kit's hashed files" : ""} are not read${O.match(spec.ledger, { onNone: () => "", onSome: (ledger) => `; the files in ${ledger} are listed` })}`
  return ListedFinding.match({
    Clean: () => out(`${spec.check} OK  ${spec.rule} (${notRead})`),
    Broken: () => err(`${spec.check} FAIL  not ${spec.rule}. Write what each line says instead (${notRead}):`),
    Unheld: () => err(`${spec.check} FAIL  its ledger, or what it reads, does not hold (${notRead}):`),
    At: ({ place }) => err(`${place}  ${spec.instead}`),
    ...ledgerFindingLines
  })
}

/**
 * The files git would commit that `keep` answers for, from the root, or what git said when it could not list them.
 * Every file, each ended by a zero byte: with no `-z` git quotes a name that has a letter outside ASCII, and a quoted
 * name is no file. Once each, though a merge holds a file at three stages. No pathspec either: a file in a folder
 * nobody thought of is still listed. A tracked file gone from the folder is passed over.
 *
 * @category programs
 */
export const committedFiles = (
  keep: (file: string) => boolean
): Effect.Effect<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> =>
  listPresentFiles({ keep, concurrency: 1 })

/**
 * List the paths git would commit, filtering for present files with the caller's concurrency.
 *
 * @category programs
 */
export const listPresentFiles = Effect.fn("listed.committedFiles")(function* (options: {
  readonly keep: (file: string) => boolean
  readonly concurrency: number
  readonly literalFile?: string
}): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> {
  const repo = yield* Repo
  const paths = options.literalFile === undefined ? [] : ["--", `:(literal)${options.literalFile}`]
  const git = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate",
    ...paths
  ])
  if (git.code !== 0) {
    const said = yield* readLine(git.stderr)
    return Result.fail(said)
  }
  const entries = yield* readEntries(git.stdout)
  const files = yield* Effect.filter(
    A.filter(entries, options.keep),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: options.concurrency }
  )
  return Result.succeed(files)
})

/**
 * List a law's code paths and vendor manifests, preserving its chosen Git listing format and working directory.
 *
 * @category programs
 */
export const listedWithVendor = Effect.fn("listed.listedWithVendor")(function* (options: {
  readonly code: ReadonlyArray<string>
  readonly zeroTerminated: boolean
}): Effect.fn.Return<Result.Result<{ readonly code: string; readonly vendor: string }, string>, RepoError, Repo> {
  const repo = yield* Repo
  const git = (pathspec: ReadonlyArray<string>) =>
    options.zeroTerminated
      ? repo.run("git", ["ls-files", "-z", "--cached", "--others", "--exclude-standard", ...pathspec], {
          cwd: repo.root
        })
      : repo.run("git", ["ls-files", "--cached", "--others", "--exclude-standard", ...pathspec])
  const code = yield* git(["--", ...options.code])
  const vendor = yield* git(["--", ":(glob)packages/**/vendor.json"])
  if (code.code !== 0 || vendor.code !== 0) {
    const said = yield* readLine(code.code !== 0 ? code.stderr : vendor.stderr)
    return Result.fail(said)
  }
  return Result.succeed({ code: code.stdout, vendor: vendor.stdout })
})

/**
 * Keep each listed source path outside vendored packages, omitting declaration files.
 *
 * @category getters
 */
export const ownListedFiles: {
  /**
   * Data-last. Excluding the subtree of a vendored kit.
   *
   * **Example** (Excluding the subtree of a vendored kit)
   *
   * ```ts
   * import { ownListedFiles } from "./listed.ts"
   *
   * ownListedFiles(["ui/vendor.json"])(["ui/button.ts", "app.ts"]) // => ["app.ts"]
   * ```
   */
  (vendored: ReadonlyArray<string>): (listed: ReadonlyArray<string>) => ReadonlyArray<string>
  /**
   * Data-first. Skipping duplicate files and declaration outputs.
   *
   * **Example** (Skipping duplicate files and declaration outputs)
   *
   * ```ts
   * import { ownListedFiles } from "./listed.ts"
   *
   * ownListedFiles(["a.ts", "a.ts", "a.d.ts"], []) // => ["a.ts"]
   * ```
   */
  (listed: ReadonlyArray<string>, vendored: ReadonlyArray<string>): ReadonlyArray<string>
} = dual(2, (listed: ReadonlyArray<string>, vendored: ReadonlyArray<string>): ReadonlyArray<string> => {
  const kit = A.map(A.filter(vendored, Str.isNonEmpty), (file) =>
    Str.slice(0, file.length - "vendor.json".length)(file)
  )
  return A.dedupe(
    A.filter(
      listed,
      (file) =>
        Str.isNonEmpty(file) &&
        !Str.endsWith(".d.ts")(file) &&
        !isBombadilSpec(file) &&
        !A.some(kit, (folder) => Str.startsWith(folder)(file))
    )
  )
})

/**
 * The code files git would commit that `keep` answers for, from the root, or what git said when it could not list
 * them (`committedFiles`, kept to code).
 *
 * @category programs
 */
export const codeFiles = (
  keep: (file: string) => boolean
): Effect.Effect<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> =>
  committedFiles((file) => isCode(file) && keep(file))

type LedgerScope = Result.Result<
  { readonly ledger: Ledger; readonly files: ReadonlyArray<string> },
  ListedFinding.Ledger | ListedFinding.Unlisted
>

/**
 * Read a required ledger, then list the code files the law checks against it.
 *
 * @category programs
 */
export const readLedgerScope: {
  /**
   * Data-last. Reporting a repository whose files cannot be listed.
   *
   * **Example** (Reporting a repository whose files cannot be listed)
   *
   * ```ts
   * import { readLedgerScope } from "./listed.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree } from "../../../../test/support/tree.ts"
   * import * as Result from "effect/Result"
   *
   * const result = await Effect.runPromise(inTree({}, readLedgerScope(() => true)("ledgers/calls.json")))
   * Result.isFailure(result) // => true
   * ```
   */
  (keep: (file: string) => boolean): (path: string) => Effect.Effect<LedgerScope, RepoError, Repo>
  /**
   * Data-first. Listing only selected code files.
   *
   * **Example** (Listing only selected code files)
   *
   * ```ts
   * import { readLedgerScope } from "./listed.ts"
   * import * as Effect from "effect/Effect"
   * import { inTree, onMain } from "../../../../test/support/tree.ts"
   * import * as Result from "effect/Result"
   *
   * const task = Effect.gen(function* () {
   *   yield* onMain()
   *   return yield* readLedgerScope("ledgers/calls.json", (file) => file === "src/a.ts")
   * })
   * const result = await Effect.runPromise(inTree({"src/a.ts":"export {}","src/b.ts":"export {}"}, task))
   * Result.getOrThrow(result).files // => ["src/a.ts"]
   * ```
   */
  (path: string, keep: (file: string) => boolean): Effect.Effect<LedgerScope, RepoError, Repo>
} = dual(
  2,
  Effect.fn("listed.readLedgerScope")(function* (
    path: string,
    keep: (file: string) => boolean
  ): Effect.fn.Return<LedgerScope, RepoError, Repo> {
    const ledger = yield* readLedger(path)
    if (Result.isFailure(ledger)) return Result.fail(ListedFinding.cases.Ledger.make({ said: ledger.failure }))
    const listed = yield* codeFiles(keep)
    return Result.mapBoth(listed, {
      onFailure: (why) => ListedFinding.cases.Unlisted.make({ why }),
      onSuccess: (files) => ({ ledger: ledger.success, files })
    })
  })
)

/**
 * The code files git would commit that `spec`'s law reads, from the root, or what git said when it could not list them.
 *
 * @category programs
 */
export const listedFiles = Effect.fn("listed.listedFiles")(function* (
  spec: ListedSpec
): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> {
  const hashed = spec.leavesHashedKit ? yield* hashedKitFiles() : []
  return yield* committedFiles((file) => readsFileOf(spec, { file, hashedKit: hashed }))
})

/**
 * Keeps the listed files the caller requested, in listing order. An empty request selects the full list.
 *
 * **Example** (Select the requested files that exist)
 *
 * ```ts
 * import { namedIn } from "./listed.ts"
 *
 * namedIn({ asked: ["c.ts", "a.ts"], listed: ["a.ts", "b.ts"] }) // => ["a.ts"]
 * ```
 *
 * @category getters
 */
export const namedIn = ({
  asked,
  listed
}: {
  readonly asked: ReadonlyArray<string>
  readonly listed: ReadonlyArray<string>
}): ReadonlyArray<string> =>
  A.isReadonlyArrayNonEmpty(asked) ? A.filter(listed, (file) => A.contains(asked, file)) : listed

/**
 * Runs `law.spec`'s law over the code files git would commit that `law.only` names (paths from the working directory or
 * absolute), or over every one when it names none, from the repository's root. Given files, it is how an edit is
 * answered at once: it refuses a place in a file its ledger does not name and a listed file that gained one, and
 * leaves a number that fell, and the ledger against main, to the run over the whole tree.
 *
 * @category programs
 */
export const listedLawOf = (law: {
  readonly spec: ListedSpec
  readonly only: ReadonlyArray<string>
}): Effect.Effect<ReadonlyArray<ListedFinding>, RepoError, Repo> =>
  listedRun({ spec: law.spec, only: law.only, changed: O.none() })

interface CapturedEdit {
  readonly files: ReturnType<typeof listedFiles>
  readonly reader: Effect.Effect<ReturnType<typeof listedReader>, RepoError>
  readonly main?: EditLedger
}

/**
 * Runs `law.spec`'s law by file: over the files `law.changed` names (paths from the root, since the commit its ledger is
 * compared with, a deleted file and both names of a move among them), against main's ledger. Each named file is held
 * as the run over the whole tree holds it, a number that fell included, and the ledger's lines for the named files
 * are compared with main's (`ledgerAgainst`); a file not named is not read. It gives the whole run's verdict only
 * while nothing else it reads changed (its ledger, its source, what lists or routes its files): the caller runs it
 * whole then (`LawsByFile.rules.ts`).
 *
 * @category programs
 */
export const listedLawByFile = (law: {
  readonly edit?: CapturedEdit
  readonly spec: ListedSpec
  readonly changed: ReadonlyArray<string>
}): Effect.Effect<ReadonlyArray<ListedFinding>, RepoError, Repo> =>
  listedRun({ ...law, only: [], changed: O.some(law.changed) })

/** The findings of a refused run, under its verdict: broken where a place is new or a number grew, else unheld. */
const refusedWith = (problems: ReadonlyArray<ListedFinding>): ReadonlyArray<ListedFinding> =>
  A.prepend<ListedFinding, ListedFinding>(
    problems,
    A.some(
      problems,
      (problem) =>
        ListedFinding.guards.At(problem) ||
        (ListedFinding.guards.Standing(problem) && Standing.guards.Grew(problem.standing))
    )
      ? ListedFinding.cases.Broken.make({})
      : ListedFinding.cases.Unheld.make({})
  )

/** What main's ledger says against `run.now`, over the files the law reads; nothing for a law with no ledger. */
const againstMain = (run: {
  readonly spec: ListedSpec
  readonly now: Ledger
  readonly files: ReadonlyArray<string>
}): Effect.Effect<ReadonlyArray<string>, RepoError, Repo> =>
  O.match(run.spec.ledger, {
    onNone: () => Effect.succeed(A.empty<string>()),
    onSome: (path) => ledgerAgainst({ path, now: run.now, files: run.files })
  })

/**
 * What a run reads. Named on the command line: what an edit is answered with at once. By file (`changed`): as the
 * whole run holds each file, and a change that names no file the law reads reads none; `held` is then the ledger's
 * lines for the changed files, and otherwise the whole ledger. A run is `quiet` when it answers an edit, by name or
 * against main's ledger (`main`): it says only what the edit added.
 */
const scopeOf = (run: {
  readonly changed: O.Option<ReadonlyArray<string>>
  readonly main: EditLedger | undefined
  readonly only: ReadonlyArray<string>
  readonly listed: ReadonlyArray<string>
}): {
  readonly quiet: boolean
  readonly files: ReadonlyArray<string>
  readonly held: (ledger: Ledger) => Ledger
} =>
  O.match(run.changed, {
    onNone: () => ({
      quiet: A.isReadonlyArrayNonEmpty(run.only),
      files: namedIn({ asked: run.only, listed: run.listed }),
      held: (ledger: Ledger) => ledger
    }),
    onSome: (changed) => ({
      quiet: run.main !== undefined,
      files: A.filter(run.listed, (file) => A.contains(changed, file)),
      held: (ledger: Ledger) => R.filter(ledger, (_, file: string) => A.contains(changed, file))
    })
  })

/**
 * Run one law on the file captured for this edit, retaining its own scope, ledger and exceptions.
 *
 * @category models
 */
export type ListedEdit = (
  spec: ListedSpec & { readonly main?: EditLedger }
) => Effect.Effect<ReadonlyArray<ListedFinding>, RepoError, Repo>

/**
 * Share the Git membership check, kit manifests and parsed source only within one edit. Git still decides
 * whether an untracked file is ignored. Literal matching keeps brackets and other path syntax in file names.
 *
 * **Details**
 *
 * A failed read leaves the next law free to try again. The remaining laws share the first successful read.
 *
 * **Example** (Checking the same edit for two different mistakes)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as Effect from "effect/Effect"
 * import { inTree, onMain } from "../../../../test/support/tree.ts"
 * import { emptyChecksSpec, moduleHeadersSpec } from "../IdiomRules.check.ts"
 * import { ListedFinding, listedEdit } from "./listed.ts"
 *
 * const file = "packages/x/src/a.ts"
 * const task = Effect.gen(function* () {
 *   yield* onMain()
 *   const check = yield* listedEdit(file)
 *   const empty = yield* check(emptyChecksSpec)
 *   const header = yield* check(moduleHeadersSpec)
 *   return [A.some(empty, ListedFinding.guards.At), A.some(header, ListedFinding.guards.At)]
 * })
 * const found = await Effect.runPromise(inTree({ [file]: "export const x = 1" }, task))
 * found // => [false, true]
 * ```
 *
 * @category programs
 */
export const listedEdit = Effect.fn("listed.listedEdit")(function* (
  path: string
): Effect.fn.Return<ListedEdit, never, Repo> {
  const repo = yield* Repo
  const file = repo.relative(repo.resolve(repo.cwd, path), repo.root)
  const present = yield* listPresentFiles({ literalFile: file, keep: (entry) => entry === file, concurrency: 1 }).pipe(
    Effect.cachedWithTTL((exit) =>
      Exit.isSuccess(exit) && Result.isSuccess(exit.value) ? Duration.infinity : Duration.zero
    )
  )
  const kit = yield* hashedKitFiles().pipe(
    Effect.cachedWithTTL((exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero))
  )
  const reader = yield* repo.text(repo.join(repo.root, file)).pipe(
    Effect.map((source) => listedReader({ file, source })),
    Effect.cachedWithTTL((exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero))
  )
  const files = Effect.fnUntraced(function* (
    spec: ListedSpec
  ): Effect.fn.Return<Result.Result<ReadonlyArray<string>, string>, RepoError, Repo> {
    if (spec.readsEdit !== undefined && !spec.readsEdit(file)) return Result.succeed(A.empty<string>())
    const hashedKit = spec.leavesHashedKit ? yield* kit : []
    if (!readsFileOf(spec, { file, hashedKit })) return Result.succeed(A.empty<string>())
    return yield* present
  })
  return (spec: ListedSpec & { readonly main?: EditLedger }) => {
    const edit = { files: files(spec), reader }
    return spec.main === undefined
      ? listedRun({ spec, only: [path], changed: O.none(), edit })
      : listedLawByFile({ spec, changed: [file], edit: { ...edit, main: spec.main } })
  }
})

/**
 * The ledger a run holds its files to: none for a law without one, main's part for the first file of an edit, else
 * the working ledger.
 */
const ledgerOf = Effect.fnUntraced(function* (run: {
  readonly spec: ListedSpec
  readonly main: EditLedger | undefined
  readonly first: O.Option<string>
}): Effect.fn.Return<Result.Result<Ledger, string>, RepoError, Repo> {
  if (O.isNone(run.spec.ledger)) return Result.succeed<Ledger>({})
  if (run.main === undefined) return yield* readLedger(run.spec.ledger.value)
  // An edit of a file the law does not read holds nothing, and reads no ledger.
  if (O.isNone(run.first)) return Result.succeed<Ledger>({})
  const held = yield* run.main({ file: run.first.value, shard: run.spec.ledger.value })
  return Result.succeed(held)
})

/**
 * What the places found in one file say against the ledger. A `quiet` run answers an edit: it says a new place and a
 * number that grew, and leaves a number that fell or an allowance no longer needed to the run over the whole tree.
 */
const heldTo = (at: {
  readonly spec: ListedSpec
  readonly file: string
  readonly found: ReadonlyArray<number>
  readonly ledger: Ledger
  readonly quiet: boolean
}): ReadonlyArray<ListedFinding> => {
  const { spec, file, found } = at
  const excepted = exceptedIn(spec)(file)
  if (A.length(found) < excepted) {
    return A.of(
      ListedFinding.cases.Ledger.make({
        said: `${file}  holds ${A.length(found)} places, and its exception in ${spec.check}'s source allows ${excepted}: lower the exception to what it holds`
      })
    )
  }
  const locations = () => A.map(A.dedupe(found), (line) => ListedFinding.cases.At.make({ place: `${file}:${line}` }))
  return O.match(standingOf(at.ledger, { file, now: A.length(found) - excepted }), {
    onNone: () => (A.length(found) === excepted ? [] : locations()),
    onSome: (standing) =>
      at.quiet && !Standing.guards.Grew(standing)
        ? []
        : O.match(
            standingWords(
              standing,
              O.getOrElse(spec.ledger, () => spec.check)
            ),
            {
              onNone: () => [],
              onSome: (words) => {
                const count = ListedFinding.cases.Standing.make({ file, words, standing })
                return Standing.guards.Grew(standing) ? A.prepend(locations(), count) : A.of(count)
              }
            }
          )
  })
}

/** What one file says against the ledger, read from the folder or through the reader an edit captured. */
const saidOf = Effect.fnUntraced(function* (at: {
  readonly spec: ListedSpec
  readonly file: string
  readonly edit: CapturedEdit | undefined
  readonly ledger: Ledger
  readonly quiet: boolean
}): Effect.fn.Return<ReadonlyArray<ListedFinding>, RepoError, Repo> {
  const { spec, file } = at
  const repo = yield* Repo
  const reader = yield* at.edit === undefined
    ? Effect.map(repo.text(repo.join(repo.root, file)), (source) => listedReader({ file, source }))
    : at.edit.reader
  return LawRead.$match(reader(spec.offsets), {
    Stopped: ({ line, unread }) =>
      A.of(ListedFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })),
    Read: ({ found }) => heldTo({ spec, file, found, ledger: at.ledger, quiet: at.quiet })
  })
})

/** A listed law over the whole tree, the files named on the command line, or the files changed since main. */
const listedRun = Effect.fn("listed.listedLawOf")(function* (law: {
  readonly spec: ListedSpec
  readonly only: ReadonlyArray<string>
  readonly changed: O.Option<ReadonlyArray<string>>
  readonly edit?: CapturedEdit
}): Effect.fn.Return<ReadonlyArray<ListedFinding>, RepoError, Repo> {
  const { spec, only, changed } = law
  const repo = yield* Repo
  const listed = yield* law.edit === undefined ? listedFiles(spec) : law.edit.files
  if (Result.isFailure(listed)) return refusedWith([ListedFinding.cases.Unlisted.make({ why: listed.failure })])
  const main = law.edit?.main
  const { quiet, files, held } = scopeOf({
    changed,
    main,
    listed: listed.success,
    only: A.map(only, (file) => repo.relative(repo.resolve(repo.cwd, file), repo.root))
  })
  const ledger = yield* ledgerOf({ spec, main, first: A.head(files) })
  if (Result.isFailure(ledger)) return refusedWith([ListedFinding.cases.Ledger.make({ said: ledger.failure })])
  const found = yield* Effect.forEach(
    files,
    (file) => saidOf({ spec, file, edit: law.edit, ledger: ledger.success, quiet }),
    { concurrency: 1 }
  )
  // By file, the ledger's lines for the named files are compared with main's, against every file the law reads.
  const against = quiet ? [] : yield* againstMain({ spec, now: held(ledger.success), files: listed.success })
  const problems = A.appendAll(
    A.map(against, (said) => ListedFinding.cases.Ledger.make({ said })),
    A.flatten(found)
  )
  return A.isReadonlyArrayNonEmpty(problems)
    ? refusedWith(problems)
    : A.of<ListedFinding>(ListedFinding.cases.Clean.make({}))
})

/**
 * Runs `spec`'s law over every code file git would commit, from the repository's root.
 *
 * @category programs
 */
export const listedLaw = (spec: ListedSpec) => listedLawOf({ spec, only: [] })

/**
 * Run ledger-free laws in file order. Each source tree lives only while its readers run. Keep the
 * findings in spec order, including separate results for every rule in a multi-rule command.
 *
 * @category programs
 */
export const listedTogether = Effect.fn("listed.together")(function* (
  specs: ReadonlyArray<ListedSpec>
): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const hashedKit = yield* hashedKitFiles()
  const reads = (file: string) => readsFileOf({ file, hashedKit })
  const listed = yield* committedFiles((file) => A.some(specs, reads(file)))
  if (Result.isFailure(listed)) {
    const failed = refusedWith([ListedFinding.cases.Unlisted.make({ why: listed.failure })])
    return A.flatMap(specs, (spec) => A.map(failed, listedSentence(spec)))
  }
  const results = A.map(specs, (spec) => ({ spec, problems: A.empty<ListedFinding>() }))
  yield* Effect.forEach(
    listed.success,
    Effect.fnUntraced(function* (file): Effect.fn.Return<void, RepoError> {
      const source = yield* repo.text(repo.join(repo.root, file))
      const reader = listedReader({ file, source })
      for (const { spec, problems } of results) {
        if (!reads(file)(spec)) continue
        const found = LawRead.$match(reader(spec.offsets), {
          Stopped: ({ line, unread }) =>
            A.of(ListedFinding.cases.Unread.make({ place: `${file}:${line}`, why: Unread.unreadSentence(unread) })),
          Read: ({ found }) => heldTo({ spec, file, found, ledger: {}, quiet: false })
        })
        for (const finding of found) problems.push(finding)
      }
    }),
    { concurrency: 1, discard: true }
  )
  return A.flatMap(results, ({ spec, problems }) => {
    if (O.isSome(spec.ledger)) return [err(`${spec.check} needs a separate ledger comparison`)]
    const findings = A.isReadonlyArrayNonEmpty(problems)
      ? refusedWith(problems)
      : A.of<ListedFinding>(ListedFinding.cases.Clean.make({}))
    return A.map(findings, listedSentence(spec))
  })
})

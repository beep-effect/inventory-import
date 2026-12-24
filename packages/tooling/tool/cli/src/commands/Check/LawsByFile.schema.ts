/**
 * The ledger laws that judge one file at a time, and how one is run on a change: by file, the changed files against
 * main's ledger, or whole. A law is run by file only once the both-ways comparison over the latest 50 merges into main
 * (`bun run beep check by-file`) ran it by file on a main that passed it and found no such merge on which its two
 * verdicts differ; a difference where main already failed the law does not count. The comparison's result is kept
 * beside the list (`by-file-comparisons.json`), and a test holds the one to the other.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A ledger law that has a by-file mode
 *
 * **Details**
 *
 * A ledger law whose shape can judge only the changed files against main's ledger: each is a listed law
 * (`listedLawOf`), which reads each file alone. Having the mode does not put a law on {@link ByFileLaw}; the comparison does.
 * The other ledger laws read across files (a goal's name, a package's manifest, the words declared anywhere) or have
 * a shape of their own, and run whole.
 *
 * @see {@link FileLaw.Encoded} for the input alternatives including `"literal-aliases"` and `"option-identity"`
 * @category models
 */
// literal-case: the names of commands typed on the command line (`bun run beep laws readonly`)
export const FileLaw = LiteralKit([
  "literal-aliases",
  "option-identity",
  "readonly",
  "test-asserts",
  "test-bodies",
  "unrun-examples"
]).pipe($I.annotate("FileLaw", { description: "A ledger law that has a by-file mode" }))

export type FileLaw = typeof FileLaw.Type

export declare namespace FileLaw {
  /**
   * `FileLaw` as it is written: the name of a command under `bun run beep laws`.
   *
   * @see {@link FileLaw} for the schema that distinguishes the cases including `"literal-aliases"` and `"option-identity"`
   * @category models
   */
  export type Encoded =
    | "literal-aliases"
    | "option-identity"
    | "readonly"
    | "test-asserts"
    | "test-bodies"
    | "unrun-examples"
}

/**
 * A ledger law run by file
 *
 * **Details**
 *
 * A ledger law that `bun run beep check ledger-laws` runs by file on a change: the changed files against main's
 * ledger. Exactly the {@link FileLaw}s whose recorded comparison ran them by file at least once on a main that passed them,
 * with no differing verdict there (`differed` empty); a difference where main already failed the law
 * (`differedOnRed`) is kept in the record and does not count. The CLI's test holds the list to the record.
 *
 * @see {@link ByFileLaw.Encoded} for the input alternatives including `"literal-aliases"` and `"option-identity"`
 * @see {@link LawComparison} for the comparison that records differing results
 * @category models
 */
// literal-case: the names of commands typed on the command line (`bun run beep laws readonly`)
export const ByFileLaw = LiteralKit([
  "literal-aliases",
  "option-identity",
  "readonly",
  "test-asserts",
  "test-bodies",
  "unrun-examples"
]).pipe($I.annotate("ByFileLaw", { description: "A ledger law run by file" }))

export type ByFileLaw = typeof ByFileLaw.Type

export declare namespace ByFileLaw {
  /**
   * `ByFileLaw` as it is written: the name of a command under `bun run beep laws`.
   *
   * @see {@link ByFileLaw} for the schema that distinguishes the cases including `"literal-aliases"` and `"option-identity"`
   * @category models
   */
  export type Encoded =
    | "literal-aliases"
    | "option-identity"
    | "readonly"
    | "test-asserts"
    | "test-bodies"
    | "unrun-examples"
}

/**
 * How the ledger laws are run
 *
 * **Details**
 *
 * `chosen` runs each law on {@link ByFileLaw} by file and the rest whole; `whole` runs every law whole, as the nightly run
 * and a check that trusts nothing should; `by-file` runs every {@link FileLaw} by file, listed or not, which is what the
 * both-ways comparison sets beside the whole run.
 *
 * @see {@link LedgerLawsMode.Encoded} for the input alternatives including `"chosen"` and `"whole"`
 * @category models
 */
// literal-case: typed on the command line (`beep check ledger-laws --mode chosen|whole|by-file`)
export const LedgerLawsMode = LiteralKit(["chosen", "whole", "by-file"]).pipe(
  $I.annotate("LedgerLawsMode", { description: "How the ledger laws are run" })
)

export type LedgerLawsMode = typeof LedgerLawsMode.Type

export declare namespace LedgerLawsMode {
  /**
   * `LedgerLawsMode` as it is written.
   *
   * @see {@link LedgerLawsMode} for the schema that distinguishes the cases including `"chosen"` and `"whole"`
   * @category models
   */
  export type Encoded = "chosen" | "whole" | "by-file"
}

/**
 * How one law was run
 *
 * **Details**
 *
 * `Whole`, over every file it reads, with why it was not run by file; or `ByFile`, over the files changed since the
 * commit its ledger is compared with (`base`).
 *
 * @see {@link LawRun.Encoded} for the cases tagged `Whole` and `ByFile`
 * @category models
 */
export const LawRun = S.TaggedUnion({
  Whole: { why: S.String.pipe(S.annotateKey({ description: "Why it was not run by file" })) },
  ByFile: {
    base: S.String.pipe(S.annotateKey({ description: "The commit main's ledger is read at" })),
    changed: S.Array(S.String).pipe(
      S.annotateKey({
        description: "The paths changed since then, from the root: deleted ones and both names of a move"
      })
    )
  }
}).pipe($I.annotate("LawRun", { description: "How one law was run" }))

export type LawRun = typeof LawRun.Type

export declare namespace LawRun {
  /**
   * `LawRun` as it is written.
   *
   * @see {@link LawRun} for the schema that checks the cases tagged `Whole` and `ByFile`
   * @category models
   */
  export type Encoded =
    | { readonly _tag: "Whole"; readonly why: string }
    | { readonly _tag: "ByFile"; readonly base: string; readonly changed: ReadonlyArray<string> }
}

/**
 * One law's both-ways comparison over merged history
 *
 * **Details**
 *
 * What `bun run beep check by-file --write` found for one law: the merges compared, from the oldest to the newest,
 * how many there were, on how many the law really ran by file (on the others its by-file run fell back to the whole
 * run), on how many main already failed it whole before the merge, on how many it ran by file while main passed it,
 * and the merges on which the two verdicts differed,
 * apart by whether main passed the law before the merge (`differed`) or already failed it (`differedOnRed`): there the
 * whole run fails on files the merge did not touch, which the by-file run does not read.
 *
 * @see {@link LawComparison.Encoded} for fields such as `law` and `from`
 * @category models
 */
export class LawComparison extends S.Class<LawComparison, { readonly brand: unique symbol }>($I.id("LawComparison"))(
  {
    law: FileLaw.pipe(S.annotateKey({ description: "The law, by the name of its command" })),
    from: S.String.pipe(S.annotateKey({ description: "The oldest merge compared" })),
    to: S.String.pipe(S.annotateKey({ description: "The newest merge compared" })),
    changes: S.Int.pipe(S.annotateKey({ description: "How many merges were compared" })),
    byFile: S.Int.pipe(S.annotateKey({ description: "On how many the law ran by file, not whole" })),
    redBefore: S.Int.pipe(S.annotateKey({ description: "On how many main failed the law whole before the merge" })),
    byFileOnGreen: S.Int.pipe(
      S.annotateKey({ description: "On how many the law ran by file while main passed it before the merge" })
    ),
    differed: S.Array(S.String).pipe(
      S.annotateKey({ description: "The merges on which the two verdicts differed, main passing the law before" })
    ),
    differedOnRed: S.Array(S.String).pipe(
      S.annotateKey({ description: "The merges on which the two verdicts differed, main failing the law already" })
    )
  },
  { description: "One law's both-ways comparison over merged history" }
) {}

export declare namespace LawComparison {
  /**
   * `LawComparison` as it is written.
   *
   * @see {@link LawComparison} for the schema that checks fields such as `law` and `from`
   * @category models
   */
  export interface Encoded {
    readonly law: FileLaw.Encoded
    readonly from: string
    readonly to: string
    readonly changes: number
    readonly byFile: number
    readonly redBefore: number
    readonly byFileOnGreen: number
    readonly differed: ReadonlyArray<string>
    readonly differedOnRed: ReadonlyArray<string>
  }
}

/**
 * The recorded comparisons, as their file holds them
 *
 * **Details**
 *
 * The file `by-file-comparisons.json` of the CLI's package: JSON, one comparison a law.
 *
 * @see {@link LawComparisons.Encoded} for the law comparisons supplied as a string
 * @category models
 */
export const LawComparisons = S.fromJsonString(S.Array(LawComparison), { space: 2 }).pipe(
  $I.annotate("LawComparisons", { description: "The recorded comparisons, as their file holds them" })
)

export type LawComparisons = typeof LawComparisons.Type

export declare namespace LawComparisons {
  /**
   * `LawComparisons` as it is written: the file's JSON text.
   *
   * @see {@link LawComparisons} for the schema that checks the law comparisons supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The file the comparison's result is kept in, from the root.
 *
 * @category constants
 */
export const lawComparisonsFile = "packages/tooling/tool/cli/by-file-comparisons.json"

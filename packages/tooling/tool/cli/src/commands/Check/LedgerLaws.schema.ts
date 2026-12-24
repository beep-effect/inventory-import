/**
 * The laws that compare their ledger with main's, and what one of them answers when they run together in one process
 * (`bun run beep check ledger-laws`). Main is no file turbo can hash, so none of them
 * is ever replayed; each used to be a process of its own that started the CLI, listed the tree and read every code
 * file again. Each is still a task of the tooling package's `turbo.json` and a script of its `package.json`, run by
 * hand by its own name; the check runs them through the one task `ledger-laws:check` instead. A law that reads no
 * ledger and nothing of main is not here: it is a task of its own whose inputs are the files it reads, and turbo
 * replays it while none of them changes.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Rpc from "effect/rpc/Rpc"
import * as RpcGroup from "effect/rpc/RpcGroup"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { Line } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { LawRun } from "./LawsByFile.schema.ts"

/**
 * A law whose ledger is compared with main's
 *
 * **Details**
 *
 * A law whose ledger is compared with main's, by the name of its command under `bun run beep laws`; its task is the
 * name with `:check` after it. The list is the one the tooling package's `turbo.json` says it of ("Its ledger is
 * compared with main's"), held by the CLI's turbo cache test.
 *
 * @see {@link LedgerLaw.Encoded} for the input alternatives including `"assertions"` and `"atom-builds"`
 * @category models
 */
// literal-case: the names of commands typed on the command line (`bun run beep laws readonly`)
export const LedgerLaw = LiteralKit([
  "assertions",
  "atom-builds",
  "atom-names",
  "block-files",
  "component-names",
  "defaults",
  "diagnostics",
  "event-props",
  "fast-refresh",
  "literal-aliases",
  "module-folders",
  "option-identity",
  "or-die",
  "pattern-keys",
  "props-types",
  "readonly",
  "test-asserts",
  "test-bodies",
  "unchecked",
  "unions",
  "unrun-examples",
  "waits",
  "words"
]).pipe($I.annotate("LedgerLaw", { description: "A law whose ledger is compared with main's" }))

export type LedgerLaw = typeof LedgerLaw.Type

export declare namespace LedgerLaw {
  /**
   * `LedgerLaw` as it is written: the name of a command under `bun run beep laws`.
   *
   * @see {@link LedgerLaw} for the schema that distinguishes the cases including `"assertions"` and `"atom-builds"`
   * @category models
   */
  export type Encoded =
    | "assertions"
    | "atom-builds"
    | "atom-names"
    | "block-files"
    | "component-names"
    | "defaults"
    | "diagnostics"
    | "event-props"
    | "fast-refresh"
    | "literal-aliases"
    | "module-folders"
    | "option-identity"
    | "or-die"
    | "pattern-keys"
    | "props-types"
    | "readonly"
    | "test-asserts"
    | "test-bodies"
    | "unchecked"
    | "unions"
    | "unrun-examples"
    | "waits"
    | "words"
}

/**
 * Whether a law passed
 *
 * **Details**
 *
 * How one law ended in the run: `Passed`, or `Failed`, whether it found problems or could not do its work (it printed
 * why either way).
 *
 * @see {@link LawOutcome.Encoded} for the input alternatives `"Passed"` and `"Failed"`
 * @category models
 */
// literal-case: the two words a verdict prints
export const LawOutcome = LiteralKit(["Passed", "Failed"]).pipe(
  $I.annotate("LawOutcome", { description: "Whether a law passed" })
)

export type LawOutcome = typeof LawOutcome.Type

export declare namespace LawOutcome {
  /**
   * `LawOutcome` as it is written.
   *
   * @see {@link LawOutcome} for the schema that distinguishes the cases `"Passed"` and `"Failed"`
   * @category models
   */
  export type Encoded = "Passed" | "Failed"
}

/**
 * One law's verdict in the run
 *
 * **Details**
 *
 * What one law of the run answered, under its own name: whether it passed, how long it took, and whether it was run
 * by file or whole. What it found is what it printed, as it prints alone; the verdict is the line said after it.
 *
 * @see {@link LawVerdict.Encoded} for fields such as `law` and `outcome`
 * @category models
 */
export class LawVerdict extends S.Class<LawVerdict, { readonly brand: unique symbol }>($I.id("LawVerdict"))(
  {
    law: LedgerLaw.pipe(S.annotateKey({ description: "The law, by the name of its command" })),
    outcome: LawOutcome.pipe(S.annotateKey({ description: "Whether it passed" })),
    took: S.DurationFromMillis.pipe(S.annotateKey({ description: "How long it took" })),
    ran: LawRun.pipe(S.annotateKey({ description: "Whether it was run by file or whole, and why" }))
  },
  { description: "One law's verdict in the run" }
) {
  /** The verdicts of a run, and as the file `--verdicts-to` names holds them: JSON. */
  static readonly Collection = S.Array(LawVerdict).pipe(
    withStatics((collection) => ({
      FromJson: S.fromJsonString(collection).pipe(
        withStatics((codec) => ({ encodeEffect: S.encodeEffect(codec), decodeEffect: S.decodeEffect(codec) }))
      )
    }))
  )
}

export declare namespace LawVerdict {
  /**
   * `LawVerdict` as it is written.
   *
   * @see {@link LawVerdict} for the schema that checks fields such as `law` and `outcome`
   * @category models
   */
  export interface Encoded {
    readonly law: LedgerLaw.Encoded
    readonly outcome: LawOutcome.Encoded
    readonly took: number
    readonly ran: LawRun.Encoded
  }
}

/**
 * The task a ledger law is in the tooling package's `turbo.json` and `package.json`: its name with `:check` after
 * it, so `readonly` is `readonly:check`.
 *
 * @category converting
 */
export const ledgerLawTask = (law: LedgerLaw): string => `${law}:check`

/**
 * One law run on a worker thread
 *
 * **Details**
 *
 * What a worker thread answers for one law: whether it passed, how long it took there, and every line it printed, in
 * order, held so that the run prints it whole under the law's name.
 *
 * @see {@link LawAnswer.Encoded} for fields such as `outcome` and `took`
 * @category models
 */
export class LawAnswer extends S.Class<LawAnswer, { readonly brand: unique symbol }>($I.id("LawAnswer"))(
  {
    outcome: LawOutcome.pipe(S.annotateKey({ description: "Whether it passed" })),
    took: S.DurationFromMillis.pipe(S.annotateKey({ description: "How long it took on its thread" })),
    lines: S.Array(Line).pipe(S.annotateKey({ description: "What it printed, in order" }))
  },
  { description: "One law run on a worker thread" }
) {}

export declare namespace LawAnswer {
  /**
   * `LawAnswer` as it is written.
   *
   * @see {@link LawAnswer} for the schema that checks fields such as `outcome` and `took`
   * @category models
   */
  export interface Encoded {
    readonly outcome: LawOutcome.Encoded
    readonly took: number
    readonly lines: ReadonlyArray<Line.Encoded>
  }
}

/**
 * What the run asks a worker thread (`LedgerLaws.main.ts`): run one law, by its command's name, as its plan says
 * (`LawRun`: by file or whole), and answer its `LawAnswer`.
 *
 * @category services
 */
export class LedgerLawRpcs extends RpcGroup.make(
  Rpc.make("RunLaw", {
    payload: {
      law: LedgerLaw.pipe(S.annotateKey({ description: "The law to run, by the name of its command" })),
      run: LawRun.pipe(S.annotateKey({ description: "Whether to run it by file or whole" }))
    },
    success: LawAnswer
  })
) {}

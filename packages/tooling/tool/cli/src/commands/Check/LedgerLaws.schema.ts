/**
 * The laws that compare their ledger with main's, and what one of them answers when they run together in one process
 * (`bun run beep check ledger-laws`, goals/check-footprint, step 9). Main is no file turbo can hash, so none of them
 * is ever replayed; each used to be a process of its own that started the CLI, listed the tree and read every code
 * file again. Each is still a task of the tooling package's `turbo.json` and a script of its `package.json`, run by
 * hand by its own name; the check runs them through the one task `ledger-laws:check` instead.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * A law whose ledger is compared with main's
 *
 * **Details**
 *
 * A law whose ledger is compared with main's, by the name of its command under `bun run beep laws`; its task is the
 * name with `:check` after it. The list is the one the tooling package's `turbo.json` says it of ("Its ledger is
 * compared with main's"), held by the CLI's turbo cache test.
 *
 * @category models
 */
// literal-case: the names of commands typed on the command line (`bun run beep laws dual`)
export const LedgerLaw = LiteralKit([
  "assertions",
  "atom-builds",
  "atom-names",
  "block-files",
  "cause-string",
  "comment-paths",
  "component-names",
  "decision-pointers",
  "defaults",
  "diagnostics",
  "die",
  "dual",
  "empty-checks",
  "event-props",
  "fast-refresh",
  "fn-return",
  "hazards",
  "literal-aliases",
  "loggers",
  "metrics",
  "module-folders",
  "module-headers",
  "native-arrays",
  "opaque-structs",
  "option-identity",
  "or-die",
  "pattern-keys",
  "props-types",
  "provenance",
  "readonly",
  "reporting",
  "runs",
  "schema-types",
  "scopes",
  "scripts",
  "service-shape",
  "span-keys",
  "squash",
  "swallow",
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
   * @category models
   */
  export type Encoded =
    | "assertions"
    | "atom-builds"
    | "atom-names"
    | "block-files"
    | "cause-string"
    | "comment-paths"
    | "component-names"
    | "decision-pointers"
    | "defaults"
    | "diagnostics"
    | "die"
    | "dual"
    | "empty-checks"
    | "event-props"
    | "fast-refresh"
    | "fn-return"
    | "hazards"
    | "literal-aliases"
    | "loggers"
    | "metrics"
    | "module-folders"
    | "module-headers"
    | "native-arrays"
    | "opaque-structs"
    | "option-identity"
    | "or-die"
    | "pattern-keys"
    | "props-types"
    | "provenance"
    | "readonly"
    | "reporting"
    | "runs"
    | "schema-types"
    | "scopes"
    | "scripts"
    | "service-shape"
    | "span-keys"
    | "squash"
    | "swallow"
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
   * @category models
   */
  export type Encoded = "Passed" | "Failed"
}

/**
 * One law's verdict in the run
 *
 * **Details**
 *
 * What one law of the run answered, under its own name: whether it passed and how long it took. What it found is
 * what it printed, as it prints alone; the verdict is the line said after it.
 *
 * @category models
 */
export class LawVerdict extends S.Class<LawVerdict, { readonly brand: unique symbol }>($I.id("LawVerdict"))(
  {
    law: LedgerLaw.pipe(S.annotateKey({ description: "The law, by the name of its command" })),
    outcome: LawOutcome.pipe(S.annotateKey({ description: "Whether it passed" })),
    took: S.DurationFromMillis.pipe(S.annotateKey({ description: "How long it took" }))
  },
  { description: "One law's verdict in the run" }
) {}

export declare namespace LawVerdict {
  /**
   * `LawVerdict` as it is written.
   *
   * @category models
   */
  export interface Encoded {
    readonly law: LedgerLaw.Encoded
    readonly outcome: LawOutcome.Encoded
    readonly took: number
  }
}

/**
 * The task a ledger law is in the tooling package's `turbo.json` and `package.json`: its name with `:check` after
 * it, so `dual` is `dual:check`.
 *
 * @category converting
 */
export const ledgerLawTask = (law: LedgerLaw): string => `${law}:check`

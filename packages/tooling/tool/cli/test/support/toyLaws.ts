/**
 * Laws made for a test of the safe fixes: no place, no ledger, and a fix of their own, so a test of the runner or of
 * the edit hook reads what a fix did without a real law's rules. The one thing not to break: each fix's rewrites are
 * the same for the same text, so a test that runs them twice sees the same thing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../src/commands/Fix/Fix.schema.ts"
import type { ListedSource, ListedSpec } from "../../src/commands/Laws/internal/listed.ts"
import type { Node } from "../../src/commands/Laws/internal/tryCode.ts"
import { nodes } from "../../src/commands/Laws/internal/tryCode.ts"

/** The declarations at the top of a file written with `kind` (`var`, `let`). */
export const declarationsOf =
  (kind: string) =>
  (program: Node): ReadonlyArray<Node> =>
    A.filter(
      nodes(program["body"]),
      (statement) => statement.type === "VariableDeclaration" && statement["kind"] === kind
    )

/** A law of the test, with no place and no ledger, that fixes with `fix`. */
export const toyLaw: {
  (fix: Exclude<ListedSpec["fix"], undefined>): (check: string) => ListedSpec
  (check: string, fix: Exclude<ListedSpec["fix"], undefined>): ListedSpec
} = dual(2, (check: string, fix: Exclude<ListedSpec["fix"], undefined>): ListedSpec => ({
  check,
  rule: "the test's rule",
  instead: "what the test writes instead",
  ledger: O.none(),
  leftOut: ["generated/"],
  leavesHashedKit: true,
  offsets: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<number> => A.empty()),
  fix,
  exceptions: [{ file: "src/Excepted.ts", places: 1, reason: "the test's exception" }]
}))

/** Every `var` of a declaration at the top of the file written `word`. */
export const keywordFix = (word: string): Exclude<ListedSpec["fix"], undefined> =>
  dual(2, (program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> =>
    A.map(declarationsOf("var")(program), (statement) =>
      RewriteDraft.make({
        at: statement.start,
        what: `${word} for var`,
        edits: [SpanEdit.make({ start: statement.start, end: statement.start + 3, text: word })]
      })
    )
  )

/** `var` becomes `let`. */
export const lets = toyLaw("lets:check", keywordFix("let"))

/** Every declaration at the top of the file not exported yet is exported, by a rewrite of its whole span. */
export const exportsLaw = toyLaw(
  "exports:check",
  dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> =>
    A.map(
      A.filter(nodes(program["body"]), (statement) => statement.type === "VariableDeclaration"),
      (statement) =>
        RewriteDraft.make({
          at: statement.start,
          what: "export for a declaration",
          edits: [
            SpanEdit.make({
              start: statement.start,
              end: statement.end,
              text: `export ${Str.slice(statement.start, statement.end)(read.source)}`
            })
          ]
        })
    )
  )
)

/** A fix that stops: the edit it makes runs backwards, which `SpanEdit` refuses. */
export const stopping = toyLaw(
  "stopping:check",
  dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> =>
    A.of(
      RewriteDraft.make({
        at: 0,
        what: "an edit that runs backwards",
        edits: [SpanEdit.make({ start: 3, end: 1, text: "" })]
      })
    )
  )
)

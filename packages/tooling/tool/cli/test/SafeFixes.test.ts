/**
 * The one-parse runner of the safe fixes, over laws made for the test: which laws a file is given to, one pass, the
 * passes to a fixed point, a rewrite left for a later pass, a fix that never settles, a fix that breaks the text, a fix
 * that stops, and the service that runs it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { FixOutcome, LedgerGuard } from "../src/commands/Fix/Fix.schema.ts"
import { FixEnd, FixSubject, RewriteDraft, SpanEdit } from "../src/commands/Fix/Fix.schema.ts"
import { maxFixPasses } from "../src/commands/Fix/SafeFixes.data.ts"
import { fixedOnce, fixedPoint, fixesFile, leftAsIs } from "../src/commands/Fix/SafeFixes.rules.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { emptyChecksSpec } from "../src/commands/Laws/IdiomRules.check.ts"
import type { ListedSource, ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import type { Node } from "../src/commands/Laws/internal/tryCode.ts"
import { nodes } from "../src/commands/Laws/internal/tryCode.ts"
import { expectFixedPoint, fixedFile } from "./support/fixes.ts"
import { inTree } from "./support/tree.ts"

/** The declarations at the top of a file written with `kind` (`var`, `let`). */
const declarationsOf =
  (kind: string) =>
  (program: Node): ReadonlyArray<Node> =>
    A.filter(
      nodes(program["body"]),
      (statement) => statement.type === "VariableDeclaration" && statement["kind"] === kind
    )

/** A law of the test, with no place and no ledger, that fixes with `fix`. */
const toyLaw: {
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
const keywordFix = (word: string): Exclude<ListedSpec["fix"], undefined> =>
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
const lets = toyLaw("lets:check", keywordFix("let"))

/** `var` becomes `const`: the same span as `lets`, written differently. */
const consts = toyLaw("consts:check", keywordFix("const"))

/** Every declaration at the top of the file not exported yet is exported, by a rewrite of its whole span. */
const exportsLaw = toyLaw(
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

/** A `;` at the end of the file, every pass: a fix that never settles. */
const forever = toyLaw(
  "forever:check",
  dual(2, (_program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> => {
    const end = Str.length(read.source)
    return A.of(
      RewriteDraft.make({
        at: end,
        what: "one more ;",
        edits: [SpanEdit.make({ start: end, end, text: ";" })]
      })
    )
  })
)

/** `let` becomes `let = =`, which does not parse: a fix that breaks the text. */
const breaking = toyLaw(
  "breaking:check",
  dual(2, (program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> =>
    A.map(declarationsOf("let")(program), (statement) =>
      RewriteDraft.make({
        at: statement.start,
        what: "let = =",
        edits: [SpanEdit.make({ start: statement.start, end: statement.start + 3, text: "let = =" })]
      })
    )
  )
)

/** Two edits that meet in one rewrite: a bug of its fix. */
const tangled = toyLaw(
  "tangled:check",
  dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> =>
    A.of(
      RewriteDraft.make({
        at: 0,
        what: "two edits that meet",
        edits: [SpanEdit.make({ start: 0, end: 3, text: "let" }), SpanEdit.make({ start: 1, end: 2, text: "x" })]
      })
    )
  )
)

/** A fix that stops: the edit it makes runs backwards, which `SpanEdit` refuses. */
const stopping = toyLaw(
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

/** `lets`, for a law whose `readsFile` refuses every file. */
const refusing: ListedSpec = { ...lets, check: "refusing:check", readsFile: () => false }

/** The file `fixedFile` with `source`. */
const subjectOf = (source: string): FixSubject => FixSubject.make({ file: fixedFile, source, hashedKit: [] })

/** Each rewrite written, as its law, its pass and its line. */
const writtenOf = (
  outcome: FixOutcome
): ReadonlyArray<{ readonly law: string; readonly pass: number; readonly line: number }> =>
  A.map(outcome.applied, (written) => ({ law: written.rewrite.law, pass: written.pass, line: written.line }))

describe("fixesFile", () => {
  const at = (file: string): FixSubject => FixSubject.make({ file, source: "var a = 1", hashedKit: ["kit/Held.ts"] })

  it("gives a code file to a law with a fix that reads it", () => {
    expect(fixesFile(lets, at("src/a.ts"))).toBe(true)
    expect(fixesFile(lets, at("src/a.tsx"))).toBe(true)
  })

  it("keeps from it a file that is not code, a folder it leaves out, the kit's hashed files and its exceptions", () => {
    expect(fixesFile(lets, at("docs/a.md"))).toBe(false)
    expect(fixesFile(lets, at("generated/a.ts"))).toBe(false)
    expect(fixesFile(lets, at("kit/Held.ts"))).toBe(false)
    expect(fixesFile(lets, at("src/Excepted.ts"))).toBe(false)
    expect(fixesFile({ ...lets, leavesHashedKit: false }, at("kit/Held.ts"))).toBe(true)
  })

  it("keeps from it a file whose subject names the law's ledger as holding it, and gives that file to other laws", () => {
    const held = FixSubject.make({ file: "src/a.ts", source: "var a = 1", hashedKit: [], ledgered: ["lets:check"] })
    expect(fixesFile(lets, held)).toBe(false)
    expect(fixesFile(exportsLaw, held)).toBe(true)
  })

  it("keeps from it every file its readsFile refuses, and every file from a law with no fix", () => {
    expect(fixesFile(refusing, at("src/a.ts"))).toBe(false)
    expect(fixesFile(emptyChecksSpec, at("src/a.ts"))).toBe(false)
  })
})

describe("fixedOnce", () => {
  it("gives the one tree to every law and writes their rewrites in one pass, each with its law, pass and line", () => {
    const pass = fixedOnce(subjectOf("var a = 1\nvar b = 2\n"), [lets, forever])
    expect(pass.text).toBe("let a = 1\nlet b = 2\n;")
    expect(writtenOf(pass)).toEqual([
      { law: "lets:check", pass: 1, line: 1 },
      { law: "lets:check", pass: 1, line: 2 },
      { law: "forever:check", pass: 1, line: 3 }
    ])
    expect(pass.passes).toBe(1)
    expect(pass.end).toEqual(FixEnd.cases.Unsettled.make({}))
  })

  it("gives the first law listed a place two laws rewrite, and leaves the other's rewrite", () => {
    const pass = fixedOnce(subjectOf("var a = 1\n"), [consts, lets])
    expect(pass.text).toBe("const a = 1\n")
    expect(A.map(pass.deferred, (deferral) => [deferral._tag, deferral.rewrite.law])).toEqual([
      ["Overlapped", "lets:check"]
    ])
  })

  it("parses nothing and writes nothing for a file no law reads", () => {
    expect(fixedOnce(subjectOf("var a = 1\n"), [refusing])).toEqual(leftAsIs("var a = 1\n"))
  })

  it("gives back a text that does not parse as it was, and says why", () => {
    const pass = fixedOnce(subjectOf("let = = 1\n"), [lets])
    expect(pass.text).toBe("let = = 1\n")
    expect(pass.applied).toEqual([])
    expect(pass.passes).toBe(0)
    expect(pass.end._tag).toBe("Unreadable")
  })

  it("parses the text its one pass wrote, and gives back the text it read when that does not parse", () => {
    const pass = fixedOnce(subjectOf("let a = 1\n"), [breaking])
    expect(pass.text).toBe("let a = 1\n")
    expect(pass.applied).toEqual([])
    expect(pass.passes).toBe(1)
    expect(pass.end).toMatchObject({ _tag: "Broken", law: "breaking:check" })
  })
})

describe("fixedPoint", () => {
  it("settles a file in two passes when one writes everything", () => {
    const outcome = fixedPoint(subjectOf("var a = 1\n"), [lets])
    expect(outcome.text).toBe("let a = 1\n")
    expect(outcome.passes).toBe(2)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
  })

  it("writes a rewrite left for meeting another in the next pass, on the new text", () => {
    const outcome = fixedPoint(subjectOf("var a = 1\n"), [lets, exportsLaw])
    expect(outcome.text).toBe("export let a = 1\n")
    expect(writtenOf(outcome)).toEqual([
      { law: "lets:check", pass: 1, line: 1 },
      { law: "exports:check", pass: 2, line: 1 }
    ])
    expect(outcome.passes).toBe(3)
    expect(outcome.deferred).toEqual([])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
  })

  it("stops a fix that never settles at the cap, keeps the last pass's text and says it did not settle", () => {
    const outcome = fixedPoint(subjectOf("let a = 1\n"), [forever])
    expect(outcome.text).toBe(`let a = 1\n${Str.repeat(maxFixPasses)(";")}`)
    expect(outcome.passes).toBe(maxFixPasses)
    expect(A.length(outcome.applied)).toBe(maxFixPasses)
    expect(outcome.end).toEqual(FixEnd.cases.Unsettled.make({}))
  })

  it("drops a pass that made a text that does not parse, keeps the text before it and names the law", () => {
    const outcome = fixedPoint(subjectOf("let a = 1\n"), [breaking])
    expect(outcome.text).toBe("let a = 1\n")
    expect(outcome.applied).toEqual([])
    expect(outcome.passes).toBe(1)
    expect(outcome.end).toMatchObject({ _tag: "Broken", law: "breaking:check" })
  })

  it("keeps the passes before the one that broke the text", () => {
    // The first pass writes `let`, which the second breaks: the second is dropped, the first kept.
    const outcome = fixedPoint(subjectOf("var a = 1\n"), [lets, breaking])
    expect(outcome.text).toBe("let a = 1\n")
    expect(writtenOf(outcome)).toEqual([{ law: "lets:check", pass: 1, line: 1 }])
    expect(outcome.passes).toBe(2)
    expect(outcome.end).toMatchObject({ _tag: "Broken", law: "breaking:check" })
  })

  it("keeps the laws of a broken pass before the first that breaks it, and names only that one", () => {
    // In one pass `lets` writes line 2, `breaking` line 1 and `forever` the end: only `lets` is kept.
    const outcome = fixedPoint(subjectOf("let a = 1\nvar b = 2\n"), [lets, breaking, forever])
    expect(outcome.text).toBe("let a = 1\nlet b = 2\n")
    expect(writtenOf(outcome)).toEqual([{ law: "lets:check", pass: 1, line: 2 }])
    expect(outcome.passes).toBe(1)
    expect(outcome.end).toMatchObject({ _tag: "Broken", law: "breaking:check" })
  })

  it("lists a fix that stops, and writes the other laws' rewrites", () => {
    const outcome = fixedPoint(subjectOf("var a = 1\n"), [stopping, lets])
    expect(outcome.text).toBe("let a = 1\n")
    expect(A.map(outcome.failed, (failure) => failure.law)).toEqual(["stopping:check"])
    expect(A.every(outcome.failed, (failure) => Str.isNonEmpty(failure.message))).toBe(true)
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
  })

  it("reports a rewrite whose own edits meet, writes none of it, and settles", () => {
    const outcome = fixedPoint(subjectOf("var a = 1\n"), [tangled])
    expect(outcome.text).toBe("var a = 1\n")
    expect(outcome.passes).toBe(1)
    expect(A.map(outcome.deferred, (deferral) => deferral._tag)).toEqual(["SelfOverlapping"])
    expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
  })

  it("leaves a file no law reads, and a text that does not parse, as they were", () => {
    expect(fixedPoint(subjectOf("var a = 1\n"), [refusing]).text).toBe("var a = 1\n")
    expect(fixedPoint(subjectOf("var a = 1\n"), []).passes).toBe(0)
    const unread = fixedPoint(subjectOf("let = = 1\n"), [lets])
    expect(unread.text).toBe("let = = 1\n")
    expect(unread.end._tag).toBe("Unreadable")
  })
})

describe("expectFixedPoint", () => {
  it("holds for a fix that leaves its own output alone", () => {
    expectFixedPoint(lets, "var a = 1\nvar b = 2\n")
    expectFixedPoint(exportsLaw, "let a = 1\n")
  })
})

describe("SafeFixes", () => {
  /** `var a = 1` fixed as `file`, a path as the command was given it. */
  const fixedAt = Effect.fnUntraced(function* (file: string): Effect.fn.Return<FixOutcome, never, SafeFixes> {
    const fixes = yield* SafeFixes
    return yield* fixes.fixFile({ file, source: "var a = 1\n" })
  })

  /** `var a = 1` fixed as the file at `fromRoot`, given as an absolute path. */
  const fixedAbsolute = Effect.fnUntraced(function* (
    fromRoot: string
  ): Effect.fn.Return<FixOutcome, never, SafeFixes | Repo> {
    const repo = yield* Repo
    return yield* fixedAt(repo.join(repo.root, fromRoot))
  })

  it.effect(
    "fixes one file to its fixed point through the laws its layer is given, and formats nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const outcome = yield* inTree({}, fixedAt("src/a.ts").pipe(Effect.provide(SafeFixes.layerOf([lets, exportsLaw]))))
      expect(outcome.text).toBe("export let a = 1\n")
      expect(outcome.end).toEqual(FixEnd.cases.Settled.make({}))
    })
  )

  it.effect(
    "reads a path from the folder the command was started in, or an absolute one, from the repository's root",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // `lets` leaves out `generated/`: a path read from the wrong folder would miss that.
      const fromGenerated = yield* inTree(
        { "generated/.keep": "" },
        fixedAt("a.ts").pipe(Effect.provide(SafeFixes.layerOf([lets]))),
        "generated"
      )
      expect(fromGenerated).toEqual(leftAsIs("var a = 1\n"))
      const absolute = yield* inTree({}, fixedAbsolute("src/a.ts").pipe(Effect.provide(SafeFixes.layerOf([lets]))))
      expect(absolute.text).toBe("let a = 1\n")
    })
  )

  it.effect(
    "leaves a file outside the repository as it was, with no pass",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const outcome = yield* inTree({}, fixedAt("../elsewhere/a.ts").pipe(Effect.provide(SafeFixes.layerOf([lets]))))
      expect(outcome).toEqual(leftAsIs("var a = 1\n"))
    })
  )

  it.effect(
    "guarded, leaves a file a law's ledger holds to that law and still fixes it by another; bypassed, fixes it by both",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const ledgered: ListedSpec = { ...lets, ledger: O.some("ledgers/lets.json") }
      const tree = { "ledgers/lets.json": '{\n  "src/held.ts": 2\n}\n' }
      const fixedWith = (guard: LedgerGuard) =>
        Effect.all([fixedAt("src/held.ts"), fixedAt("src/free.ts")], { concurrency: 1 }).pipe(
          Effect.provide(SafeFixes.layerWith({ specs: [ledgered, exportsLaw], uiRoots: Effect.succeed([]), guard }))
        )
      const [held, free] = yield* inTree(tree, fixedWith("Guarded"))
      expect(held.text).toBe("export var a = 1\n")
      expect(A.map(held.applied, (written) => written.rewrite.law)).toEqual(["exports:check"])
      expect(free.text).toBe("export let a = 1\n")
      const [swept] = yield* inTree(tree, fixedWith("Bypassed"))
      expect(swept.text).toBe("export let a = 1\n")
    })
  )

  it.effect(
    "fixes a file by a law whose ledger is missing or cannot be read, which holds nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const missing: ListedSpec = { ...lets, ledger: O.some("ledgers/missing.json") }
      const broken: ListedSpec = { ...exportsLaw, ledger: O.some("ledgers/broken.json") }
      const outcome = yield* inTree(
        { "ledgers/broken.json": "not json" },
        fixedAt("src/held.ts").pipe(Effect.provide(SafeFixes.layerOf([missing, broken])))
      )
      expect(outcome.text).toBe("export let a = 1\n")
    })
  )

  it.effect(
    "leaves every file as it was with no law given",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const outcome = yield* inTree({}, fixedAt("src/a.ts").pipe(Effect.provide(SafeFixes.layerOf([]))))
      expect(outcome).toEqual(leftAsIs("var a = 1\n"))
    })
  )
})

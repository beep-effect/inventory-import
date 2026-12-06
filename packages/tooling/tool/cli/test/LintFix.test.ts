import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import { dual } from "effect/Function"
import * as Layer from "effect/Layer"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import {
  AppliedRewrite,
  Deferral,
  FixEnd,
  FixFailure,
  FixOutcome,
  Rewrite,
  RewriteDraft,
  SpanEdit
} from "../src/commands/Fix/Fix.schema.ts"
import { SafeFixes } from "../src/commands/Fix/SafeFixes.service.ts"
import { hazardsSpec } from "../src/commands/Laws/Comments.check.ts"
import { testAssertsSpec } from "../src/commands/Laws/LoopLaws.check.ts"
import { Unread } from "../src/commands/Laws/internal/budget.ts"
import type { Ledger } from "../src/commands/Laws/internal/ledger.ts"
import type { ListedSource, ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import type { Node } from "../src/commands/Laws/internal/tryCode.ts"
import {
  safeFixFileOf,
  safeFixesLeftProblems,
  safeFixesLines,
  safeFixesRun
} from "../src/commands/Lint/LintFix.rules.ts"
import { LintFixInput, SafeFixFile, lintFixPlan } from "../src/commands/Lint/LintFix.schema.ts"
import { ledgerHolds, ledgerNames, lintFix, lintFixStaged } from "../src/commands/Lint/LintFix.task.ts"
import { fixedFile, fixedTestFile } from "./support/fixes.ts"
import { inTree, json, ledgerOf, onMain } from "./support/tree.ts"

const plan = (input: { readonly files: ReadonlyArray<string>; readonly full?: boolean }) =>
  lintFixPlan(LintFixInput.make({ files: input.files, scope: input.full === true ? "every" : "changed" }))

/** A stand-in for a tool under node_modules/.bin: it appends its arguments to calls.txt and exits with `code`. */
const fakeTool = ({ name, code }: { readonly name: string; readonly code: number }) =>
  A.join(["#!/bin/sh", `printf '${name} %s\\n' "$*" >> calls.txt`, `exit ${code}`], "\n")

describe("lint:fix plan", () => {
  it("lints only code files, formats every file, and runs oxfmt last", () => {
    const { steps } = plan({ files: ["src/a.ts", "README.md", "src/b.tsx", "src/a.ts"] })
    expect(A.map(steps, (step) => step.label)).toEqual([
      "Effect pipe suggestions",
      "oxlint --fix (each package's lint)",
      "oxlint --fix (type-imports)",
      "oxlint --fix (sort-imports)",
      "oxfmt"
    ])
    expect(A.map(A.take(steps, 3), (step) => A.takeRight(step.args, 2))).toEqual([
      ["src/a.ts", "src/b.tsx"],
      ["src/a.ts", "src/b.tsx"],
      ["src/a.ts", "src/b.tsx"]
    ])
    const [, , typeImports, sortImports, oxfmt] = steps
    expect(A.takeRight(oxfmt?.args ?? [], 3)).toEqual(["src/a.ts", "README.md", "src/b.tsx"])
    expect(typeImports?.args).toContain(".oxlintrc.type-imports.jsonc")
    expect(sortImports?.args).toContain(".oxlintrc.sort-imports.jsonc")
  })

  it("runs no oxlint step when no changed file is code", () => {
    const { steps, sentence } = plan({ files: ["README.md"] })
    expect(A.map(steps, (step) => step.tool)).toEqual(["oxfmt"])
    expect(sentence).toBe("lint:fix: the files changed since HEAD, untracked ones included: 1 file, 0 of them linted.")
  })

  it("splits a long list into batches of at most 400 files", () => {
    const files = A.makeBy(1000, (n) => `src/f${n}.ts`)
    const { steps, sentence } = plan({ files, full: true })
    expect(steps.length).toBe(15)
    expect(A.every(steps, (step) => A.filter(step.args, Str.endsWith(".ts")).length <= 400)).toBe(true)
    expect(sentence).toBe("lint:fix: every file git knows: 1000 files, 1000 of them linted.")
  })
})

/** A rewrite of `law`'s fix at the start of the text. */
const rewriteOf = (law: string): Rewrite =>
  Rewrite.make({ law, at: 0, what: "a fix", edits: [SpanEdit.make({ start: 0, end: 0, text: "" })] })

/** An outcome of the safe fixes over `text`, ending as `end`, with `applied`, `deferred` and `failed` as given. */
const outcomeOf = (at: {
  readonly text: string
  readonly end: FixEnd
  readonly laws?: ReadonlyArray<string>
  readonly failed?: ReadonlyArray<FixFailure>
  readonly deferred?: ReadonlyArray<Deferral>
}): FixOutcome =>
  FixOutcome.make({
    text: at.text,
    applied: A.map(at.laws ?? [], (law) => AppliedRewrite.make({ rewrite: rewriteOf(law), pass: 1, line: 1 })),
    deferred: at.deferred ?? [],
    failed: at.failed ?? [],
    passes: 1,
    end: at.end
  })

describe("lint:fix's reading of the safe fixes", () => {
  const settled = FixEnd.cases.Settled.make({})

  it("writes a settled file whose text changed, with each place's law", () => {
    const outcome = outcomeOf({ text: "b", end: settled, laws: ["hazards:check", "hazards:check"] })
    expect(safeFixFileOf({ file: "src/a.ts", before: "a", outcome })).toEqual(
      SafeFixFile.cases.Fixed.make({ file: "src/a.ts", laws: ["hazards:check", "hazards:check"] })
    )
  })

  it("calls a file no fix wrote unchanged", () => {
    const outcome = outcomeOf({ text: "a", end: settled })
    assertTrue(SafeFixFile.guards.Unchanged(safeFixFileOf({ file: "src/a.ts", before: "a", outcome })))
  })

  it("leaves a file whose fix stopped, even when another law wrote, naming the law and what it said", () => {
    const outcome = outcomeOf({
      text: "b",
      end: settled,
      laws: ["hazards:check"],
      failed: [FixFailure.make({ law: "reporting:check", message: "no tree" })]
    })
    expect(safeFixFileOf({ file: "src/a.ts", before: "a", outcome })).toEqual(
      SafeFixFile.cases.Left.make({ file: "src/a.ts", laws: ["reporting:check"], why: "a fix stopped: no tree" })
    )
  })

  it("leaves a file whose fix gave a rewrite with its own edits meeting, though another law wrote", () => {
    const outcome = outcomeOf({
      text: "b",
      end: settled,
      laws: ["hazards:check"],
      deferred: [
        Deferral.cases.Overlapped.make({ rewrite: rewriteOf("hazards:check") }),
        Deferral.cases.SelfOverlapping.make({ rewrite: rewriteOf("dual:check") })
      ]
    })
    expect(safeFixFileOf({ file: "src/a.ts", before: "a", outcome })).toEqual(
      SafeFixFile.cases.Left.make({
        file: "src/a.ts",
        laws: ["dual:check"],
        why: "a fix stopped: a fix: two of its own edits meet"
      })
    )
  })

  it("writes a file whose only rewrite left over was overlapped, for a later pass", () => {
    const outcome = outcomeOf({
      text: "b",
      end: settled,
      laws: ["hazards:check"],
      deferred: [Deferral.cases.Overlapped.make({ rewrite: rewriteOf("hazards:check") })]
    })
    assertTrue(SafeFixFile.guards.Fixed(safeFixFileOf({ file: "src/a.ts", before: "a", outcome })))
  })

  it("leaves a file that did not settle, that could not be read or that a law's rewrites broke", () => {
    const unread = Unread.cases.Unparsed.make({ message: "Unexpected token" })
    const ends = [
      FixEnd.cases.Unsettled.make({}),
      FixEnd.cases.Unreadable.make({ unread }),
      FixEnd.cases.Broken.make({ law: "hazards:check", unread })
    ]
    const left = A.map(ends, (end) =>
      safeFixFileOf({ file: "src/a.ts", before: "a", outcome: outcomeOf({ text: "b", end, laws: ["hazards:check"] }) })
    )
    assertTrue(A.every(left, SafeFixFile.guards.Left))
    expect(A.flatMap(A.filter(left, SafeFixFile.guards.Left), (file) => file.laws)).toEqual([
      "hazards:check",
      "hazards:check"
    ])
  })

  it("counts each law's files and places, prints them, and counts a left file as a problem", () => {
    const run = safeFixesRun({
      files: [
        SafeFixFile.cases.Fixed.make({ file: "src/a.ts", laws: ["test-asserts:check", "hazards:check"] }),
        SafeFixFile.cases.Fixed.make({ file: "src/b.ts", laws: ["hazards:check", "hazards:check"] }),
        SafeFixFile.cases.Unchanged.make({ file: "src/c.ts" }),
        SafeFixFile.cases.Left.make({ file: "src/d.ts", laws: [], why: "it could not be read" })
      ],
      ledgered: ["src/e.ts"],
      unreadLedgers: []
    })
    expect(A.map(safeFixesLines(run), (line) => [line.to, line.text])).toEqual([
      ["Out", "lint:fix: safe fixes: hazards:check: 3 places in 2 files"],
      ["Out", "lint:fix: safe fixes: test-asserts:check: 1 place in 1 file"],
      ["Err", "lint:fix: safe fixes: src/d.ts left as it was: it could not be read"],
      ["Out", "lint:fix: safe fixes: 1 file a law's ledger names left as they are, for a person or a sweep: src/e.ts"]
    ])
    expect(safeFixesLeftProblems(run)).toBe(true)
  })
})

describe("lint:fix", () => {
  const tools = {
    "node_modules/.bin/oxlint": fakeTool({ name: "oxlint", code: 0 }),
    "node_modules/.bin/oxfmt": fakeTool({ name: "oxfmt", code: 0 }),
    ".gitignore": "node_modules/\ncalls.txt\n"
  }
  const executable = Effect.fn("executable")(function* (): Effect.fn.Return<void, RepoError, Repo> {
    const repo = yield* Repo
    yield* repo.run("chmod", ["+x", "node_modules/.bin/oxlint", "node_modules/.bin/oxfmt"])
  })

  it.effect("says so and runs nothing when no file changed", () =>
    inTree(
      { ...tools, "src/a.ts": "export const a = 1\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const called = yield* repo.exists(repo.join(repo.root, "calls.txt"))
        expect(called).toBe(false)
      })
    )
  )

  it.effect("fixes the edited and untracked files, never a deleted one, and fails when a step failed", () =>
    inTree(
      { ...tools, "src/edited.ts": "export const a = 1\n", "src/gone.ts": "export const g = 1\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, "src/edited.ts"), "export const a = 2\n")
        yield* repo.write(repo.join(repo.root, "src/new.ts"), "export const n = 1\n")
        yield* repo.remove(repo.join(repo.root, "src/gone.ts"))
        yield* repo.write(repo.join(repo.root, "node_modules/.bin/oxlint"), fakeTool({ name: "oxlint", code: 1 }))
        const exit = yield* Effect.exit(lintFix({ full: false, safeFixes: SafeFixes.layer }))
        expect(Exit.isFailure(exit)).toBe(true)
        const written = yield* repo.text(repo.join(repo.root, "calls.txt"))
        const calls = A.filter(Str.split("\n")(written), Str.isNonEmpty)
        expect(calls.length).toBe(5)
        expect(A.every(calls, (call) => Str.endsWith("src/edited.ts src/new.ts")(call))).toBe(true)
        expect(calls[4]).toBe("oxfmt --no-error-on-unmatched-pattern src/edited.ts src/new.ts")
      })
    )
  )

  /** A stand-in oxfmt that records its call and appends a line to each file it is given, as a fix would. */
  const editingOxfmt = A.join(
    [
      "#!/bin/sh",
      `printf 'oxfmt %s\\n' "$*" >> calls.txt`,
      'for f in "$@"; do case "$f" in -*) ;; *) printf \'// formatted\\n\' >> "$f" ;; esac; done',
      "exit 0"
    ],
    "\n"
  )

  it.effect(
    "--staged fixes the wholly staged files, adds the fixes, leaves a partially staged one and never fails",
    () =>
      inTree(
        { ...tools, "src/whole.ts": "export const w = 1\n", "src/partial.ts": "export const p = 1\n" },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.write(repo.join(repo.root, "node_modules/.bin/oxfmt"), editingOxfmt)
          yield* repo.write(repo.join(repo.root, "node_modules/.bin/oxlint"), fakeTool({ name: "oxlint", code: 1 }))
          yield* executable()
          yield* onMain()
          yield* repo.write(repo.join(repo.root, "src/whole.ts"), "export const w = 2\n")
          yield* repo.write(repo.join(repo.root, "src/partial.ts"), "export const p = 2\n")
          yield* repo.run("git", ["add", "src/whole.ts", "src/partial.ts"])
          yield* repo.write(repo.join(repo.root, "src/partial.ts"), "export const p = 3\n")
          // It never fails, so any failure here fails the test.
          yield* lintFixStaged(SafeFixes.layer)
          const written = yield* repo.text(repo.join(repo.root, "calls.txt"))
          const calls = A.filter(Str.split("\n")(written), Str.isNonEmpty)
          expect(A.every(calls, (call) => Str.endsWith(" src/whole.ts")(call))).toBe(true)
          const staged = yield* repo.run("git", ["diff", "--cached", "--", "src/whole.ts"])
          expect(staged.stdout).toContain("// formatted")
          const unstaged = yield* repo.run("git", ["diff", "--name-only"])
          expect(Str.trim(unstaged.stdout)).toBe("src/partial.ts")
          const partial = yield* repo.run("git", ["show", ":src/partial.ts"])
          expect(partial.stdout).toBe("export const p = 2\n")
        })
      )
  )
})

describe("lint:fix's safe fixes", () => {
  const tools = {
    "node_modules/.bin/oxlint": fakeTool({ name: "oxlint", code: 0 }),
    "node_modules/.bin/oxfmt": fakeTool({ name: "oxfmt", code: 0 }),
    ".gitignore": "node_modules/\ncalls.txt\n"
  }
  const executable = Effect.fn("executable")(function* (): Effect.fn.Return<void, RepoError, Repo> {
    const repo = yield* Repo
    yield* repo.run("chmod", ["+x", "node_modules/.bin/oxlint", "node_modules/.bin/oxfmt"])
  })

  /** `lines` as the body of a function, each line given as it stands in it. */
  const inBody = (lines: string): string => `export const f = () => {\n${lines}\n  return 1\n}\n`
  const marked = inBody("  // HAZARD - the cache is shared")
  const fixedMark = inBody("  // hazard: the cache is shared")

  /** The text of `file`, from the root. */
  const textOf = Effect.fn("textOf")(function* (file: string): Effect.fn.Return<string, RepoError, Repo> {
    const repo = yield* Repo
    return yield* repo.text(repo.join(repo.root, file))
  })

  /** A law whose fix stops on every file it reads: its one edit runs backwards, which its schema refuses. */
  const stopping: ListedSpec = {
    ...hazardsSpec,
    check: "stopping:check",
    fix: dual(2, (_program: Node, _read: ListedSource): ReadonlyArray<RewriteDraft> =>
      A.of(
        RewriteDraft.make({
          at: 0,
          what: "an edit that runs backwards",
          edits: [SpanEdit.make({ start: 3, end: 1, text: "" })]
        })
      )
    )
  }

  it.effect("fixes a hazard's mark in a changed file, and a second run changes nothing", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedFile), marked)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const fixed = yield* textOf(fixedFile)
        expect(fixed).toBe(fixedMark)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const again = yield* textOf(fixedFile)
        expect(again).toBe(fixedMark)
      })
    )
  )

  it.effect("fixes a hazard's mark in every file with --full, and a second run changes nothing", () =>
    inTree(
      { ...tools, [fixedFile]: marked },
      Effect.gen(function* () {
        yield* executable()
        yield* onMain()
        yield* lintFix({ full: true, safeFixes: SafeFixes.layer })
        const fixed = yield* textOf(fixedFile)
        expect(fixed).toBe(fixedMark)
        yield* lintFix({ full: true, safeFixes: SafeFixes.layer })
        const again = yield* textOf(fixedFile)
        expect(again).toBe(fixedMark)
      })
    )
  )

  it.effect("--staged fixes a wholly staged file and adds the fix to the commit", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedFile), marked)
        yield* repo.run("git", ["add", fixedFile])
        yield* lintFixStaged(SafeFixes.layer)
        const fixed = yield* textOf(fixedFile)
        expect(fixed).toBe(fixedMark)
        const staged = yield* repo.run("git", ["show", `:${fixedFile}`])
        expect(staged.stdout).toBe(fixedMark)
        const unstaged = yield* repo.run("git", ["diff", "--name-only"])
        expect(Str.trim(unstaged.stdout)).toBe("")
      })
    )
  )

  it.effect("leaves a file a ledger of a law with a safe fix names, and does not fail", () =>
    inTree(
      { ...tools, [ledgerOf(testAssertsSpec)]: json({ [fixedTestFile]: 1 }) },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedTestFile), marked)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const left = yield* textOf(fixedTestFile)
        expect(left).toBe(marked)
      })
    )
  )

  it.effect("leaves a file whose fix stopped as it was, and fails", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedFile), marked)
        const exit = yield* Effect.exit(lintFix({ full: false, safeFixes: SafeFixes.layerOf([stopping, hazardsSpec]) }))
        expect(Exit.isFailure(exit)).toBe(true)
        const left = yield* textOf(fixedFile)
        expect(left).toBe(marked)
      })
    )
  )

  it.effect("runs every other fixer when the safe fixes cannot be made, and fails", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedFile), marked)
        const unmade = Layer.effect(
          SafeFixes,
          Effect.fail(RepoError.make({ path: "laws", message: "the laws could not be listed" }))
        )
        const exit = yield* Effect.exit(lintFix({ full: false, safeFixes: unmade }))
        expect(Exit.isFailure(exit)).toBe(true)
        const left = yield* textOf(fixedFile)
        expect(left).toBe(marked)
        const written = yield* textOf("calls.txt")
        const calls = A.filter(Str.split("\n")(written), Str.isNonEmpty)
        expect(calls[calls.length - 1]).toBe(`oxfmt --no-error-on-unmatched-pattern ${fixedFile}`)
      })
    )
  )

  it.effect("--staged runs every other fixer when the safe fixes cannot be made, and never fails", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, fixedFile), marked)
        yield* repo.run("git", ["add", fixedFile])
        const unmade = Layer.effect(
          SafeFixes,
          Effect.fail(RepoError.make({ path: "laws", message: "the laws could not be listed" }))
        )
        // It never fails, so any failure here fails the test.
        yield* lintFixStaged(unmade)
        const written = yield* textOf("calls.txt")
        expect(written).toContain("oxfmt")
      })
    )
  )

  it.effect("hands an untracked symbolic link to no fixer, so its target is left as it is", () =>
    inTree(
      { ...tools, "kept/marked.ts": marked, "packages/fixed/src/README.md": "fixed\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.run("ln", ["-s", "../../../kept/marked.ts", fixedFile])
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const target = yield* textOf("kept/marked.ts")
        expect(target).toBe(marked)
        const called = yield* repo.exists(repo.join(repo.root, "calls.txt"))
        expect(called).toBe(false)
      })
    )
  )

  it.effect("leaves a file outside every law's reach as it is", () =>
    inTree(
      tools,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* executable()
        yield* onMain()
        yield* repo.write(repo.join(repo.root, "vendor/fixed/a.ts"), marked)
        yield* lintFix({ full: false, safeFixes: SafeFixes.layer })
        const left = yield* textOf("vendor/fixed/a.ts")
        expect(left).toBe(marked)
      })
    )
  )

  it("holds a file a ledger names, and every file when a ledger could not be read", () => {
    const held = ledgerHolds([Result.succeed({ [fixedTestFile]: 2 })])
    expect(held(fixedTestFile)).toBe(true)
    expect(held(fixedFile)).toBe(false)
    expect(ledgerHolds([Result.fail("not JSON")])(fixedFile)).toBe(true)
    expect(ledgerHolds([])(fixedFile)).toBe(false)
  })

  it("names only the files a ledger that could be read names, none from one that could not", () => {
    const ledgers: ReadonlyArray<Result.Result<Ledger, string>> = [
      Result.succeed({ [fixedTestFile]: 2 }),
      Result.fail("not JSON")
    ]
    expect(ledgerNames(ledgers)(fixedTestFile)).toBe(true)
    expect(ledgerNames(ledgers)(fixedFile)).toBe(false)
    expect(ledgerHolds(ledgers)(fixedFile)).toBe(true)
  })
})

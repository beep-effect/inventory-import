import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { LintFixInput, lintFixPlan } from "../src/commands/Lint/LintFix.schema.ts"
import { lintFix, lintFixStaged } from "../src/commands/Lint/LintFix.task.ts"
import { inTree, onMain } from "./support/tree.ts"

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
        yield* lintFix(false)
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
        const exit = yield* Effect.exit(lintFix(false))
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
          const exit = yield* Effect.exit(lintFixStaged())
          expect(Exit.isSuccess(exit)).toBe(true)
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

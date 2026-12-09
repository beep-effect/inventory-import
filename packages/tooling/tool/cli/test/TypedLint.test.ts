/**
 * The law run on small repositories with this repository's own profile, installed packages and tools, so a test here
 * fails when a rule is turned off in the profile, when the engine stops seeing a site, or when a tool is missing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { TypedLintFinding, typedLint } from "../src/commands/Laws/TypedLint.check.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"
import { committedRepository, off, project } from "./support/typedLaw.ts"

const clean = "out: typed-lint:check OK  typescript/no-base-to-string found nothing (.agents/ is not read)"
const refused =
  "err: typed-lint:check FAIL  a typed lint rule found a site. Fix the code, never turn the rule off: a value is written by its own text, a field of it or JSON.stringify, never as [object Object]:"
const profile = ".oxlintrc.typed-lint.jsonc"
const rule = "typescript/no-base-to-string"
const objectText = "'point' will use Object's default stringification format ('[object Object]') when stringified."

const packages: Tree = {
  ".gitignore": "node_modules\ndist\n",
  "packages/use/package.json": json({ name: "@x/use", type: "module" }),
  "packages/use/tsconfig.json": project(["src"], {})
}

const inRepository = Effect.fn("inRepository")(function* (): Effect.fn.Return<Report, RepoError, Repo> {
  yield* committedRepository({ profile, links: {}, untracked: {} })
  const found = yield* typedLint()
  return render(TypedLintFinding.typedLintSentence)(found)
})

/** What the law prints on the package, with these files beside it. */
const said = (files: Tree): Effect.Effect<ReadonlyArray<string>, RepoError, never> =>
  Effect.map(inTree({ ...packages, ...files }, inRepository()), printed)

/** What the law prints on one file of the package. */
const saidOf = (source: string) => said({ "packages/use/src/Use.ts": source })

/** A class with one field and no text of its own, and one made of it: the value every test writes out. */
const point = `class Point {
  constructor(readonly x: number) {}
}
const point = new Point(1)
`

// A run starts git, oxlint and a type-aware engine: well under a second each, on an idle machine.
const patience = 60_000

describe("laws typed-lint", () => {
  it.effect(
    "refuses an object written as its default string, by String and in a template, and names the rule, file and line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}export const called = String(point)
export const templated = \`at \${point}\`
`)
      expect(lines).toEqual([
        refused,
        `err: packages/use/src/Use.ts:5:30  ${rule}  ${objectText}`,
        `err: packages/use/src/Use.ts:6:32  ${rule}  ${objectText}`
      ])
    }),
    patience
  )

  it.effect(
    "passes a repository that writes the value's own field",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}export const called = String(point.x)
export const templated = \`at \${point.x}\`
`)
      expect(lines).toEqual([clean])
    }),
    patience
  )

  it.effect(
    "reads the scratchpad and passes over .agents",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* said({
        "packages/use/src/Use.ts": "export const none = 1\n",
        "scratchpad/tsconfig.json": project(["experiments"], {}),
        "scratchpad/experiments/try/Try.ts": `${point}export const called = String(point)\n`,
        ".agents/skills/try/tsconfig.json": project(["."], {}),
        ".agents/skills/try/Try.ts": `${point}export const called = String(point)\n`
      })
      expect(lines).toEqual([refused, `err: scratchpad/experiments/try/Try.ts:5:30  ${rule}  ${objectText}`])
    }),
    patience
  )

  const loosened: {
    (options: {
      readonly rules?: Readonly<Record<string, unknown>>
    }): (extra: Readonly<Record<string, unknown>>) => Effect.Effect<ReadonlyArray<string>, RepoError>
    (
      extra: Readonly<Record<string, unknown>>,
      options: { readonly rules?: Readonly<Record<string, unknown>> }
    ): Effect.Effect<ReadonlyArray<string>, RepoError>
  } = dual(
    2,
    (
      extra: Readonly<Record<string, unknown>>,
      { rules = { [rule]: "error" } }: { readonly rules?: Readonly<Record<string, unknown>> }
    ) =>
      said({
        "packages/use/src/Use.ts": `${point}export const called = String(point)\n`,
        [profile]: json({
          plugins: ["typescript"],
          options: { typeAware: true },
          categories: { correctness: "off" },
          rules,
          ...extra
        })
      })
  )
  const unchecked =
    "err: typed-lint:check FAIL  .oxlintrc.typed-lint.jsonc must be its rules as errors and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: "

  it.effect(
    "refuses a profile that turns a rule off or down, drops it, adds another, leaves files out or takes another's settings",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answers = yield* Effect.forEach(
        [
          loosened({}, { rules: { [rule]: "off" } }),
          loosened({}, { rules: { [rule]: "warn" } }),
          loosened({}, { rules: {} }),
          loosened({}, { rules: { [rule]: "error", "typescript/no-misused-spread": "error" } }),
          loosened({ ignorePatterns: ["packages/use/**"] }, {}),
          loosened({ overrides: [{ files: ["packages/use/**"], rules: { [rule]: "off" } }] }, {}),
          loosened({ extends: ["./other.json"] }, {})
        ],
        (answer) => answer,
        { concurrency: 1 }
      )
      expect(A.map(answers, A.map(Str.takeLeft(unchecked.length)))).toEqual(A.makeBy(7, () => [unchecked]))
      // The profile as it must be still finds the site: the seven above differ from it in one thing each.
      const exact = yield* loosened({}, {})
      expect(exact).toEqual([refused, `err: packages/use/src/Use.ts:5:30  ${rule}  ${objectText}`])
    }),
    patience * 2
  )

  it.effect(
    "refuses a comment that turns the rule off, by its name or by naming none, and passes one that names another rule",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}// ${off("eslint", "-next-line", {})}
export const bare = String(point)
// ${off("oxlint", "-next-line", { rules: `${rule} -- for now` })}
export const named = String(point)
/* ${off("eslint", "", { rules: "@typescript-eslint/no-base-to-string" })} */
// ${off("oxlint", "-next-line", { rules: "no-console" })}
export const other = String(point.x)
`)
      const silenced: {
        (written: string): (line: number) => string
        (line: number, written: string): string
      } = dual(
        2,
        (line: number, written: string) =>
          `err: typed-lint:check FAIL  packages/use/src/Use.ts:${line} turns a typed lint rule off (${written}): no comment does. Fix the code instead`
      )
      expect(lines).toEqual([
        silenced(5, off("eslint", "-next-line", {})),
        silenced(7, off("oxlint", "-next-line", {})),
        silenced(9, off("eslint", "", {}))
      ])
    }),
    patience
  )
})

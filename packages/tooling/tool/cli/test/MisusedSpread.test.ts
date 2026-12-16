/**
 * The law run on small repositories with this repository's own profile, installed packages and tools, so a test here
 * fails when the rule is turned off in the profile, when the engine stops seeing a spread, or when a tool is missing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import type * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { MisusedSpreadFinding, misusedSpread } from "../src/commands/Laws/MisusedSpread.check.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, printed } from "./support/tree.ts"
import { committedRepository, off, project } from "./support/typedLaw.ts"

const clean = "out: misused-spread:check OK  no spread loses what it copies (.agents/ is not read)"
const refused =
  "err: misused-spread:check FAIL  a spread loses what it copies. Copy a class instance with Struct.assign from effect/Struct, never a spread (docs/standards/misused-spread.md):"
const profile = ".oxlintrc.misused-spread.jsonc"
const lostClass = "Using the spread operator on class instances will lose their class prototype."

const packages: Tree = {
  ".gitignore": "node_modules\ndist\n",
  "packages/use/package.json": json({ name: "@x/use", type: "module" }),
  "packages/use/tsconfig.json": project(["src"], {})
}

const inRepository = Effect.fn("inRepository")(function* (): Effect.fn.Return<Report, RepoError, Repo> {
  yield* committedRepository({ profile, links: {}, untracked: {} })
  const found = yield* misusedSpread()
  return render(MisusedSpreadFinding.misusedSpreadSentence)(found)
})

/** What the law prints on the package, with these files beside it. */
const said = (files: Tree): Effect.Effect<ReadonlyArray<string>, RepoError, never> =>
  Effect.map(inTree({ ...packages, ...files }, inRepository()), printed)

/** What the law prints on one file of the package. */
const saidOf = (source: string) => said({ "packages/use/src/Use.ts": source })

/** A class with one field, and one made of it: the instance every test spreads or copies. */
const point = `import * as Struct from "effect/Struct"
class Point {
  constructor(readonly x: number) {}
}
const point = new Point(1)
`

// A run starts git, oxlint and a type-aware engine: well under a second each, on an idle machine.
const patience = 60_000

describe("laws misused-spread", () => {
  it.effect(
    "refuses a class instance, an iterable and a string spread, and passes the same copies made without one",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}export const spread = { ...point, x: 2 }
export const assigned = Struct.assign(point, { x: 2 })
const seen = new Set([1, 2])
export const items = { ...seen }
export const listed = [...seen]
export const letters = [..."ab"]
export const split = Str.split("ab", "")
export const plain = { ...{ x: 1 }, y: 2 }
import * as Str from "effect/String"
`)
      expect(A.map(lines, Str.takeLeft(80))).toEqual(
        A.map(
          [
            refused,
            `err: packages/use/src/Use.ts:6:25  ${lostClass}`,
            "err: packages/use/src/Use.ts:9:24  Using the spread operator on an Iterable in an object can ca",
            "err: packages/use/src/Use.ts:11:25  Using the spread operator on a string can mishandle special "
          ],
          Str.takeLeft(80)
        )
      )
    }),
    patience
  )

  it.effect(
    "passes a repository whose instances are copied with Struct.assign",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}export const moved = Struct.assign(point, { x: 2 })\n`)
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
        "scratchpad/experiments/try/Try.ts": `${point}export const spread = { ...point }\n`,
        ".agents/skills/try/tsconfig.json": project(["."], {}),
        ".agents/skills/try/Try.ts": `${point}export const spread = { ...point }\n`
      })
      expect(lines).toEqual([refused, `err: scratchpad/experiments/try/Try.ts:6:25  ${lostClass}`])
    }),
    patience
  )

  const loosened: {
    (options: {
      readonly rule?: unknown
    }): (extra: R.ReadonlyRecord<string, unknown>) => Effect.Effect<ReadonlyArray<string>, RepoError>
    (
      extra: R.ReadonlyRecord<string, unknown>,
      options: { readonly rule?: unknown }
    ): Effect.Effect<ReadonlyArray<string>, RepoError>
  } = dual(2, (extra: R.ReadonlyRecord<string, unknown>, { rule = "error" }: { readonly rule?: unknown }) =>
    said({
      "packages/use/src/Use.ts": `${point}export const spread = { ...point }\n`,
      [profile]: json({
        plugins: ["typescript"],
        options: { typeAware: true },
        categories: { correctness: "off" },
        rules: { "typescript/no-misused-spread": rule },
        ...extra
      })
    })
  )
  const unchecked = Str.takeLeft(180)(
    "err: misused-spread:check FAIL  .oxlintrc.misused-spread.jsonc must be the one rule as an error and nothing else (no allow list, overrides, ignorePatterns or extends), so nothing was checked: "
  )

  it.effect(
    "refuses a profile that allows a class, leaves files out, turns the rule off for some, takes another's settings or warns",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const answers = yield* Effect.forEach(
        [
          loosened({}, { rule: ["error", { allow: [{ from: "file", name: "Point" }] }] }),
          loosened({ ignorePatterns: ["packages/use/**"] }, {}),
          loosened(
            { overrides: [{ files: ["packages/use/**"], rules: { "typescript/no-misused-spread": "off" } }] },
            {}
          ),
          loosened({ extends: ["./other.json"] }, {}),
          loosened({}, { rule: "warn" })
        ],
        (answer) => answer,
        { concurrency: 1 }
      )
      expect(A.map(answers, A.map(Str.takeLeft(180)))).toEqual(A.makeBy(5, () => [unchecked]))
      // The profile as it must be still finds the spread: the five above differ from it in one thing each.
      const exact = yield* loosened({}, {})
      expect(exact).toEqual([refused, `err: packages/use/src/Use.ts:6:25  ${lostClass}`])
    }),
    patience * 2
  )

  it.effect(
    "refuses a comment that turns the rule off, by its name or by naming none, and passes one that names another rule",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const lines = yield* saidOf(`${point}// ${off("eslint", "-next-line", {})}
export const bare = { ...point }
// ${off("oxlint", "-next-line", { rules: "typescript/no-misused-spread -- for now" })}
export const named = { ...point }
// ${off("oxlint", "-next-line", { rules: "no-console" })}
export const other = Struct.assign(point, {})
`)
      const silenced: {
        (written: string): (line: number) => string
        (line: number, written: string): string
      } = dual(
        2,
        (line: number, written: string) =>
          `err: misused-spread:check FAIL  packages/use/src/Use.ts:${line} turns the rule off (${written}): no comment does. Copy with Struct.assign instead`
      )
      expect(lines).toEqual([
        silenced(6, off("eslint", "-next-line", {})),
        silenced(8, off("oxlint", "-next-line", {}))
      ])
    }),
    patience
  )
})

/**
 * `laws unrun-examples`: a fence of a doc block opened `ts check` or `ts broken` is a place, one that runs is none. A
 * `ts check` place is held to its ledger, which only falls; a `ts broken` one has no ledger and is always refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import type * as R from "effect/Record"

import type { RepoError } from "../src/Cli.errors.ts"
import type { Repo } from "../src/Repo.service.ts"
import { unrunExamples, unrunExamplesSpec } from "../src/commands/Laws/UnrunExamples.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import { readListed } from "../src/commands/Laws/internal/listed.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** A doc block over an export whose one example is opened with `info`. */
const fenced = (info: string) =>
  A.join(
    [
      "/**",
      " * Adds one.",
      " *",
      " * **Example** (Add one)",
      " *",
      ` * \`\`\`${info}`,
      " * addOne(1) // => 2",
      " * ```",
      " */",
      "export const addOne = (n: number): number => n + 1",
      ""
    ],
    "\n"
  )

const places = (source: string): ReadonlyArray<number> =>
  foundIn(readListed({ file: "packages/x/src/a.ts", source }, unrunExamplesSpec("Check").offsets))

describe("laws unrun-examples", () => {
  it("counts only ts check fences at their opening lines in the service ledger", () => {
    expect(places(fenced("ts"))).toEqual([])
    expect(places(fenced("ts check"))).toEqual([6])
    expect(places(fenced("ts broken"))).toEqual([])
    // Another language is no example the runner reads, and a fence outside a doc block is code.
    expect(places(fenced("sh check"))).toEqual([])
    expect(places("// ```ts check\nexport const a = 1\n")).toEqual([])
  })

  /** The law's lines, once main holds what the tree wrote. */
  const onMainThen = Effect.fn("onMainThen")(function* (): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    yield* onMain()
    const found = yield* unrunExamples
    return printed({ lines: found })
  })

  /** The law's lines in a repository whose main holds the ledger as given. */
  const run = (input: { readonly source: string; readonly ledger: R.ReadonlyRecord<string, number> }) =>
    inTree(
      {
        "packages/x/package.json": json({ name: "x" }),
        "packages/x/ledgers/unrun-examples-check.json": json(input.ledger),
        "packages/x/src/a.ts": input.source
      },
      onMainThen()
    )

  it.effect(
    "passes a fence that runs, refuses a ts check one outside its ledger, and holds a listed file at its number",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const clean = yield* run({ source: fenced("ts"), ledger: {} })
      expect(clean).toEqual([
        expect.stringContaining("out: unrun-examples:check OK"),
        expect.stringContaining("out: unrun-examples:check OK")
      ])
      const refused = yield* run({ source: fenced("ts check"), ledger: {} })
      expect(refused).toEqual([
        expect.stringContaining("err: unrun-examples:check FAIL"),
        `err: packages/x/src/a.ts:6  ${unrunExamplesSpec("Check").instead}`,
        expect.stringContaining("out: unrun-examples:check OK")
      ])
      const listed = yield* run({ source: fenced("ts check"), ledger: { "packages/x/src/a.ts": 1 } })
      expect(listed).toEqual(clean)
      const fixed = yield* run({ source: fenced("ts"), ledger: { "packages/x/src/a.ts": 1 } })
      expect(fixed).toContain(
        "err: packages/x/src/a.ts  is listed in ledgers/unrun-examples-check.json but breaks the rule no more: take its line off"
      )
    })
  )

  it.effect(
    "refuses a ts broken fence everywhere, in place of a ts check one its file holds too",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const broken = yield* run({ source: fenced("ts broken"), ledger: {} })
      expect(broken).toEqual([
        expect.stringContaining("out: unrun-examples:check OK"),
        expect.stringContaining("err: unrun-examples:check FAIL"),
        `err: packages/x/src/a.ts:6  ${unrunExamplesSpec("Broken").instead}`
      ])
      const swapped = yield* run({ source: fenced("ts broken"), ledger: { "packages/x/src/a.ts": 1 } })
      expect(swapped).toContain(`err: packages/x/src/a.ts:6  ${unrunExamplesSpec("Broken").instead}`)
    })
  )
})

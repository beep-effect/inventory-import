/**
 * The package quality loop's four laws: a test that narrows a Result, an Exit or an Option by hand, an `O.match` with
 * an identity `onSome`, a type alias that is a union of string literals, and an arrow test body that gives back
 * `Effect.gen`, each refused with its fix, and each list only falling.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import {
  literalAliasesSpec,
  optionIdentitySpec,
  testAssertsSpec,
  testBodiesSpec
} from "../src/commands/Laws/LoopLaws.check.ts"
import { foundIn } from "../src/commands/Laws/internal/budget.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import { listedLaw, listedSentence, readListed, readsFileOf } from "../src/commands/Laws/internal/listed.ts"
import { inTree, json, ledgerOf, onMain, printed } from "./support/tree.ts"

/** The lines of `source`, read as the file `file`, that `spec`'s law refuses. */
const lines: {
  (spec: ListedSpec, file: string): (source: string) => ReadonlyArray<number>
  (source: string, spec: ListedSpec, file: string): ReadonlyArray<number>
} = dual(3, (source: string, spec: ListedSpec, file: string): ReadonlyArray<number> =>
  foundIn(readListed({ file, source }, spec.offsets))
)

const narrowings = `assertTrue(Result.isSuccess(x))
assertFalse(O.isNone(y), "a message")
expect(O.isSome(x)).toBe(true)
expect(S.is(Row)(v)).toBe(false)
assertSuccess(x, 1)
assertTrue(isReady(x))
expect(Exit.isSuccess(e)).toEqual(true)
expect(Str.isEmpty(s)).toBe(true)
assertTrue(Result.isSuccess(x).valueOf())
`

const matches = `O.match(x, { onNone: () => 0, onSome: identity })
O.match(x, { onNone: () => 0, onSome: (a) => a })
pipe(x, O.match({ onNone: () => 0, onSome: F.identity }))
O.match(x, { onNone: () => 0, onSome: (a) => a + 1 })
O.match(x, { onNone: () => 0, onSome: (a, b) => a })
Result.match(x, { onFailure: () => 0, onSuccess: identity })
O.match(x, { onNone: () => 0, onSome: (a) => (a) })
`

const aliases = `type A = "a" | "b"
export type B =
  | "c"
  | "d"
type C = "only"
type D = "a" | number
declare namespace X { export type Encoded = "a" | "b" }
function f() { type Local = "x" | "y"; return 1 }
`

const bodies = `it.effect("a", () => Effect.gen(function* () {}))
it.scoped("b", () => Effect.scoped(Effect.gen(function* () {})))
it.effect("c", Effect.fnUntraced(function* () {}))
it.effect.each([1])("d", () => Effect.gen(function* () {}))
const helper = () => Effect.gen(function* () {})
describe("e", () => { it.live("f", () => Effect.gen(function* () {})) })
it.effect("g", () => Effect.succeed(1))
`

// The law, in a repository whose main holds what `inTree` wrote, each law with an empty ledger unless the tree has one.
const inRepository: {
  (spec: ListedSpec): (law: ReturnType<typeof listedLaw>) => Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
  (law: ReturnType<typeof listedLaw>, spec: ListedSpec): Effect.Effect<ReadonlyArray<string>, RepoError, Repo>
} = dual(
  2,
  Effect.fn("inRepository")(function* (
    law: ReturnType<typeof listedLaw>,
    spec: ListedSpec
  ): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
    const repo = yield* Repo
    const ledger = ledgerOf(spec)
    if (!(yield* repo.exists(repo.join(repo.root, ledger)))) yield* repo.write(repo.join(repo.root, ledger), json({}))
    yield* onMain()
    const found = yield* law
    return printed(render(listedSentence(spec))(found))
  })
)

describe("the package quality loop's four laws", () => {
  it("test-asserts refuses a Result, an Exit or an Option narrowed by hand, in a test only", () => {
    expect(lines(narrowings, testAssertsSpec, "packages/x/test/a.test.ts")).toEqual([1, 2, 3, 4])
    expect(lines(narrowings, testAssertsSpec, "packages/x/src/a.ts")).toEqual([])
  })

  it("option-identity refuses O.match whose onSome gives its value back, only where the defaults law does not read", () => {
    expect(lines(matches, optionIdentitySpec, "packages/tooling/x/src/a.ts")).toEqual([1, 2, 3, 7])
    expect(lines(matches, optionIdentitySpec, "packages/x/src/a.ts")).toEqual([])
  })

  it("option-identity reads none of the kit's vendored components or hooks", () => {
    const components = "packages/foundation/ui-system/ui/src/components/a.tsx"
    const hooks = "packages/foundation/ui-system/ui/src/hooks/a.ts"
    expect(readsFileOf(optionIdentitySpec, { file: components, hashedKit: [] })).toBe(false)
    expect(readsFileOf(optionIdentitySpec, { file: hooks, hashedKit: [] })).toBe(false)
    expect(readsFileOf(optionIdentitySpec, { file: "packages/foundation/ui-system/ui/src/a.ts", hashedKit: [] })).toBe(
      true
    )
  })

  it.effect(
    "passes a vendored component that holds an identity O.match, which its run does not read",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const spec = { ...optionIdentitySpec, ledger: O.some("packages/tooling/x/ledgers/option-identity.json") }
      const found = yield* inTree(
        { "packages/foundation/ui-system/ui/src/components/a.tsx": matches },
        inRepository(listedLaw(spec), spec)
      )
      expect(found).toEqual([expect.stringContaining("out: option-identity:check OK")])
    })
  )

  it("literal-aliases refuses a type alias that is a union of string literals, outside a declared namespace", () => {
    expect(lines(aliases, literalAliasesSpec, "packages/x/src/a.ts")).toEqual([1, 2, 8])
  })

  it("test-bodies refuses an arrow test body that gives back Effect.gen, in a test only", () => {
    expect(lines(bodies, testBodiesSpec, "packages/x/test/a.test.ts")).toEqual([1, 2, 4, 6])
    expect(lines(bodies, testBodiesSpec, "packages/x/src/a.ts")).toEqual([])
  })

  it.effect(
    "refuses each place in a file no list names, and holds a listed file at its number of places",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const spec = { ...optionIdentitySpec, ledger: O.some("packages/tooling/x/ledgers/option-identity.json") }
      const law = listedLaw(spec)
      const listed = "packages/tooling/x/src/listed.ts"
      const matched = (count: number) =>
        A.join(
          A.makeBy(count, (i) => `export const a${i} = O.match(x, { onNone: () => 0, onSome: identity })\n`),
          ""
        )
      const fresh = yield* inTree({ "packages/tooling/x/src/a.ts": matched(1) }, inRepository(law, spec))
      expect(fresh).toContain(`err: packages/tooling/x/src/a.ts:1  ${optionIdentitySpec.instead}`)
      const held = yield* inTree(
        { "packages/tooling/x/ledgers/option-identity.json": json(R.singleton(listed, 2)), [listed]: matched(2) },
        inRepository(law, spec)
      )
      expect(held).toEqual([expect.stringContaining("out: option-identity:check OK")])
      const grew = yield* inTree(
        { "packages/tooling/x/ledgers/option-identity.json": json(R.singleton(listed, 2)), [listed]: matched(3) },
        inRepository(law, spec)
      )
      expect(grew).toContain(
        `err: ${listed}  breaks the rule in 3 places, more than the 2 packages/tooling/x/ledgers/option-identity.json holds it to: a listed file may only lose places. Fix the new ones`
      )
      const fell = yield* inTree(
        { "packages/tooling/x/ledgers/option-identity.json": json(R.singleton(listed, 2)), [listed]: matched(1) },
        inRepository(law, spec)
      )
      expect(fell).toContain(
        `err: ${listed}  breaks the rule in 1 places, fewer than the 2 packages/tooling/x/ledgers/option-identity.json holds it to: lower its number to 1`
      )
    })
  )
})

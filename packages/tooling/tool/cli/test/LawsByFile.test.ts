/**
 * The ledger laws run by file: the list is held to the both-ways comparison recorded over merged history, a change the
 * law cannot hold to one file runs it whole, and a listed law run by file over the changed files gives the verdict the
 * whole run gives, while main passed it.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { describe, expect, it, layer } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { touchedSince } from "../src/commands/Check/CheckChange.task.ts"
import { wholeReason } from "../src/commands/Check/LawsByFile.rules.ts"
import { ByFileLaw, FileLaw, LawComparisons, lawComparisonsFile } from "../src/commands/Check/LawsByFile.schema.ts"
import { commentPathsSpec } from "../src/commands/Laws/Comments.check.ts"
import { optionIdentitySpec, testAssertsSpec } from "../src/commands/Laws/LoopLaws.check.ts"
import type { ListedSpec } from "../src/commands/Laws/internal/listed.ts"
import {
  ListedFinding,
  listedLaw,
  listedLawByFile,
  listedLawOf,
  listedSentence
} from "../src/commands/Laws/internal/listed.ts"
import { committed, inGitTree, inTree, json, onMain, printed } from "./support/tree.ts"

/** How many merges a law's comparison covers before it may join the list. */
const mergesOfProof = 50

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** A file breaking the identity-match rule `count` times. */
const matched = (count: number): string =>
  count < 1
    ? "export const clean = 1\n"
    : A.join(
        A.makeBy(count, (i) => `export const a${i} = O.match(x, { onNone: () => 0, onSome: identity })\n`),
        ""
      )

/** Whether a law's findings are a pass. */
const passed = (findings: ReadonlyArray<ListedFinding>): boolean => A.every(findings, ListedFinding.guards.Clean)

/** Main holds `main`; the change writes `change` (a path to text, or none to delete it) and is committed. */
const bothWays = Effect.fn("bothWays")(function* (
  change: R.ReadonlyRecord<string, O.Option<string>>
): Effect.fn.Return<{ readonly whole: boolean; readonly byFile: boolean }, RepoError, Repo> {
  const repo = yield* Repo
  yield* onMain()
  yield* Effect.forEach(
    R.toEntries(change),
    ([path, text]) =>
      O.match(text, {
        onNone: () => repo.remove(repo.join(repo.root, path)),
        onSome: (written) => repo.write(repo.join(repo.root, path), written)
      }),
    { concurrency: 1, discard: true }
  )
  yield* committed("the change")
  const changed = yield* touchedSince("main")
  const whole = yield* listedLaw(optionIdentitySpec)
  const byFile = yield* listedLawByFile({ spec: optionIdentitySpec, changed })
  return { whole: passed(whole), byFile: passed(byFile) }
})

const ledger = "ledgers/option-identity.json"
const listed = "packages/tooling/x/src/listed.ts"
const other = "packages/tooling/x/src/other.ts"

describe("a listed law run by file", () => {
  it.effect(
    "gives the whole run's verdict on a change whose main passed it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { [ledger]: json(R.singleton(listed, 2)), [listed]: matched(2), [other]: matched(0) }
      const cases: ReadonlyArray<readonly [string, R.ReadonlyRecord<string, O.Option<string>>, boolean]> = [
        ["a clean file added", { "packages/tooling/x/src/new.ts": O.some(matched(0)) }, true],
        ["a place added to a file no ledger names", R.singleton(other, O.some(matched(1))), false],
        ["a listed file that gained a place", R.singleton(listed, O.some(matched(3))), false],
        ["a listed file whose number fell", R.singleton(listed, O.some(matched(1))), false],
        ["a listed file deleted, its line kept", R.singleton(listed, O.none()), false],
        [
          "a listed file moved, its line kept",
          { [listed]: O.none(), "packages/tooling/x/src/moved.ts": O.some(matched(2)) },
          false
        ]
      ]
      yield* Effect.forEach(
        cases,
        ([name, change, expected]) =>
          Effect.map(inTree(main, bothWays(change)), (verdicts) => {
            expect({ name, ...verdicts }).toEqual({ name, whole: expected, byFile: expected })
          }),
        { concurrency: 1, discard: true }
      )
    })
  )

  it.effect(
    "passes a change that adds nothing wrong where main already failed the law, which the whole run refuses",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const verdicts = yield* inTree(
        { [ledger]: json({}), [other]: matched(1) },
        bothWays({ "packages/tooling/x/src/new.ts": O.some(matched(0)) })
      )
      expect(verdicts).toEqual({ whole: false, byFile: true })
    })
  )
})

const replayRefusal = Effect.fn("replayRefusal")(function* (input: {
  readonly spec: ListedSpec
  readonly file: string
  readonly broken: string
  readonly repaired: string
  readonly lines: ReadonlyArray<number>
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const { file, spec } = input
  const target = repo.join(repo.root, file)
  const edit = listedLawOf({ spec, only: [file] })
  yield* repo.write(target, input.broken)
  const early = yield* edit
  const whole = yield* listedLaw(spec)
  expect(early).toEqual(whole)
  const replies = printed(render(listedSentence(spec))(early))
  for (const line of input.lines) {
    expect(replies).toContain(`err: ${file}:${line}  ${spec.instead}`)
  }
  yield* repo.write(target, input.repaired)
  const corrected = yield* edit
  const checked = yield* listedLaw(spec)
  expect(corrected).toEqual([ListedFinding.cases.Clean.make({})])
  expect(checked).toEqual(corrected)
})

describe("a correction before the next push", () => {
  it.effect(
    "names both offending comments with the same remedy as the full check",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/tooling/tool/cli/src/commands/Check/Verification.schema.ts"
      yield* inGitTree(
        { "ledgers/comment-paths.json": json({}), [file]: "" },
        replayRefusal({
          file,
          spec: commentPathsSpec,
          broken:
            "/** The package's test/verification.json. */\n/** The folders as listed in verification/domains.json. */",
          repaired: "/** The package's verification declaration. */\n/** The enrolled workspace folders. */",
          lines: [1, 2]
        })
      )
    })
  )

  it.effect(
    "refuses the same new assertion as the full check and accepts its repair with one old assertion left",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const file = "packages/tooling/tool/cli/test/CreatePackage.test.ts"
      const held =
        'expect(Result.isFailure(targetOf(requestOf({ name: "apps", family: "drivers", module: "X" })))).toBe(true)\n'
      yield* inGitTree(
        { "ledgers/test-asserts.json": json(R.singleton(file, 1)), [file]: held },
        replayRefusal({
          file,
          spec: testAssertsSpec,
          broken: held + "expect(Result.isFailure(missed)).toBe(true)",
          repaired: held + 'expect(missed.message).toContain("mutant drop-price")',
          lines: [2]
        })
      )
    })
  )
})

describe("a change a law cannot hold to one file", () => {
  const own = ["packages/tooling/tool/cli", "packages/common/schema"]
  const ledgers = ["ledgers/readonly.json"]
  const why = (changed: ReadonlyArray<string>) => wholeReason({ changed, ledgers, own })

  it("runs a law by file when every changed path is a file it judges alone or does not read", () => {
    assertNone(why(["apps/inventory/src/a.ts", "docs/laws.md", "goals/x/PLAN.md"]))
  })

  it("runs it whole when its ledger, its code, a manifest, an ignore file, a kit's manifest or bun.lock changed", () => {
    assertSome(
      why(["packages/access/ledgers/readonly.json"]),
      "its ledger changed (packages/access/ledgers/readonly.json)"
    )
    assertSome(why(["ledgers/readonly.reads.json"]), "its ledger changed (ledgers/readonly.reads.json)")
    assertSome(
      why(["packages/common/schema/src/LiteralKit.ts"]),
      "its own code, or code it runs, changed (packages/common/schema/src/LiteralKit.ts)"
    )
    assertSome(
      why(["packages/access/package.json"]),
      "a manifest changed (packages/access/package.json): which part of a ledger lists a file is read from where they are"
    )
    assertSome(
      why(["apps/inventory/.gitignore"]),
      "an ignore file changed (apps/inventory/.gitignore): it decides what is read"
    )
    assertSome(
      why(["packages/foundation/ui/vendor.json"]),
      "a kit's manifest changed (packages/foundation/ui/vendor.json): it decides what is read"
    )
    assertSome(why(["bun.lock"]), "bun.lock changed: what is installed parses the code")
  })

  it("does not take another law's ledger for its own", () => {
    assertNone(why(["ledgers/readonly-other.json", "packages/x/ledgers/test-asserts.json"]))
  })
})

layer(here)("the list of laws run by file", (it) => {
  it.effect(
    "names exactly the laws whose comparison over 50 merges ran them by file on a passing main, with no differing verdict there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const repo = yield* Repo
      const text = yield* repo.text(repo.join(repo.root, lawComparisonsFile))
      const recorded = yield* S.decodeEffect(LawComparisons)(text)
      // Every law with a by-file mode has been compared, once.
      expect(
        A.sort(
          A.map(recorded, (comparison) => comparison.law),
          Order.String
        )
      ).toEqual(A.sort(FileLaw.literals, Order.String))
      // A law joins on a comparison over the latest 50 merges that ran it by file while main passed it, with no
      // verdict that differs there; a difference where main already failed the law does not count.
      const earned = pipe(
        recorded,
        A.filter(
          (comparison) =>
            comparison.changes >= mergesOfProof &&
            comparison.byFileOnGreen > 0 &&
            A.isReadonlyArrayEmpty(comparison.differed)
        ),
        A.map((comparison) => comparison.law),
        A.sort(Order.String)
      )
      expect(A.sort(ByFileLaw.literals, Order.String)).toEqual(earned)
    })
  )
})

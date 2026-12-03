/**
 * A ledger line follows a split, or a move git does not see, by naming the files on main its places came from
 * (`internal/ledger.ts`, `carriedAgainst`; Benjamin, 2026-11-29: a moved or split file's entries follow it, and the
 * count never grows). Each rule runs through a law that keeps a plain ledger (`laws diagnostics`), in a repository
 * whose main holds the file before the split, as `Diagnostics.test.ts` builds one.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as TestSchema from "effect/testing/TestSchema"

import { vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { diagnostics, diagnosticsLedger, diagnosticsSentence } from "../src/commands/Laws/Diagnostics.check.ts"
import { LedgerLine, writeLedger } from "../src/commands/Laws/internal/ledger.ts"
import { diagnosticDirective } from "../src/commands/Scratch/ScratchTemplates.data.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain, printed } from "./support/tree.ts"

/** `count` directives, one a line: the law counts each. */
const directives = (count: number) =>
  A.join(
    A.makeBy(count, (i) => `/* ${diagnosticDirective} floatingEffect:off */ export const a${i} = ${i}\n`),
    ""
  )

const big = "packages/x/src/big.ts"
const left = "packages/x/src/left.ts"
const right = "packages/x/src/right.ts"
const ledger = (entries: Readonly<Record<string, unknown>>) => ({ [diagnosticsLedger]: json(entries) })
const ok = [expect.stringContaining("out: diagnostics:check OK")]

/** Writes `tree` into the repository, a file given as "" removed. */
const write = Effect.fn("write")(function* (tree: Tree): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    R.toEntries(tree),
    ([file, text]) =>
      Str.isEmpty(text) ? repo.remove(repo.join(repo.root, file)) : repo.write(repo.join(repo.root, file), text),
    { concurrency: 1, discard: true }
  )
})

/** Commits everything written so far on the branch checked out. */
const commit = Effect.fn("commit")(function* (message: string): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.run("git", ["add", "--all"])
  yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-q",
    "-m",
    message
  ])
})

const run = Effect.map(diagnostics(), (found) => printed(render(diagnosticsSentence)(found)))

/** The law, in a repository whose main holds `at.main`, with `at.after` written on the branch. */
const split = (at: { readonly main: Tree; readonly after: Tree }) =>
  inTree(
    at.main,
    Effect.gen(function* () {
      yield* onMain()
      yield* write(at.after)
      return yield* run
    })
  )

/** Main holds big.ts at 6 places. */
const onMainBig = { ...ledger({ [big]: 6 }), [big]: directives(6) }

describe("a ledger line follows a split", () => {
  it("a line is a number, or its places with the files on main they came from, never an empty from", () => {
    const asserts = new TestSchema.Asserts(LedgerLine)
    asserts.arbitrary().verifyGeneration()
    expect(Result.isSuccess(S.decodeResult(LedgerLine)({ places: 3, from: [big] }))).toBe(true)
    expect(Result.isFailure(S.decodeUnknownResult(LedgerLine)({ places: 3, from: [] }))).toBe(true)
    expect(Result.isFailure(S.decodeResult(LedgerLine)({ places: 0, from: [big] }))).toBe(true)
    expect(Result.isFailure(S.decodeResult(LedgerLine)({ places: 3, from: [""] }))).toBe(true)
    // A number alone reads as a plain line, and each line writes as it was read.
    expect(S.decodeResult(LedgerLine)(3)).toEqual(Result.succeed(expect.objectContaining({ kind: "Plain", places: 3 })))
    expect(Result.flatMap(S.decodeResult(LedgerLine)(3), S.encodeResult(LedgerLine))).toEqual(Result.succeed(3))
    expect(Result.flatMap(S.decodeResult(LedgerLine)({ places: 3, from: [big] }), S.encodeResult(LedgerLine))).toEqual(
      Result.succeed({ places: 3, from: [big] })
    )
  })

  it.effect(
    "a carried line with a key it does not have is no ledger",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* split({
        main: onMainBig,
        after: {
          ...ledger({ [big]: 1, [left]: { places: 2, from: [big], note: "split" } }),
          [big]: directives(1),
          [left]: directives(2)
        }
      })
      expect(said).toContainEqual(expect.stringContaining(`err: ${diagnosticsLedger} is not a ledger`))
    })
  )

  it.effect(
    "a split's new files name the file on main they came from, in their own package's part, and hold its places",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const packages = {
        "packages/x/package.json": json({ name: "x" }),
        "packages/y/package.json": json({ name: "y" })
      }
      const moved = "packages/y/src/moved.ts"
      const main = { ...packages, "packages/x/ledgers/diagnostics.json": json({ [big]: 6 }), [big]: directives(6) }
      // big.ts keeps 1; left.ts takes 3; 2 go to another package, listed in that package's part.
      const carried = yield* split({
        main,
        after: {
          "packages/x/ledgers/diagnostics.json": json({
            [big]: 1,
            [left]: { places: 3, from: [big] }
          }),
          "packages/y/ledgers/diagnostics.json": json({ [moved]: { places: 2, from: [big] } }),
          [big]: directives(1),
          [left]: directives(3),
          [moved]: directives(2)
        }
      })
      expect(carried).toEqual(ok)
      // Without its from, the new file is one main does not list, and the law says what to write.
      const bare = yield* split({
        main,
        after: {
          "packages/x/ledgers/diagnostics.json": json({ [big]: 1, [left]: 3 }),
          "packages/y/ledgers/diagnostics.json": json({ [moved]: { places: 2, from: [big] } }),
          [big]: directives(1),
          [left]: directives(3),
          [moved]: directives(2)
        }
      })
      expect(bare).toContain(
        `err: ${left}  is in packages/x/ledgers/diagnostics.json but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 3, "from": [those files] }`
      )
    })
  )

  it.effect(
    "the lines that name a source, with what it still holds, come to no more than main held it at",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const after = (kept: number) => ({
        ...ledger({ [big]: kept, [left]: { places: 3, from: [big] }, [right]: { places: 2, from: [big] } }),
        [big]: directives(kept),
        [left]: directives(3),
        [right]: directives(2)
      })
      const held = yield* split({ main: onMainBig, after: after(1) })
      expect(held).toEqual(ok)
      const grew = yield* split({ main: onMainBig, after: after(2) })
      expect(grew).toContain(
        `err: ${left}  is carried from ${big}, which main's ${diagnosticsLedger} holds at 6, but the lines that hold them now come to 7 (${left} 3 in ${diagnosticsLedger}, ${right} 2 in ${diagnosticsLedger}, ${big} 2 in ${diagnosticsLedger}): a split only moves places. Lower those lines to 6 in all, or fix the new places`
      )
      // Two lines that name the same source and alone come to more than it held: refused just the same.
      const twice = yield* split({
        main: onMainBig,
        after: {
          ...ledger({ [left]: { places: 4, from: [big] }, [right]: { places: 4, from: [big] } }),
          [big]: "",
          [left]: directives(4),
          [right]: directives(4)
        }
      })
      expect(twice).toContainEqual(expect.stringContaining(`err: ${left}  is carried from ${big}`))
    })
  )

  it.effect(
    "a source git sees moved still counts what it holds at its new path",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const moved = "packages/x/src/big2.ts"
      const moveAndSplit = (kept: number) =>
        inTree(
          onMainBig,
          Effect.gen(function* () {
            const repo = yield* Repo
            yield* onMain()
            yield* repo.run("git", ["mv", big, moved])
            yield* write({
              ...ledger({ [moved]: kept, [left]: { places: 2, from: [big] } }),
              [moved]: directives(kept),
              [left]: directives(2)
            })
            return yield* run
          })
        )
      const within = yield* moveAndSplit(4)
      expect(within).toEqual(ok)
      const above = yield* moveAndSplit(5)
      expect(above).toContain(
        `err: ${left}  is carried from ${big}, which main's ${diagnosticsLedger} holds at 6, but the lines that hold them now come to 7 (${left} 2 in ${diagnosticsLedger}, ${moved} 5 in ${diagnosticsLedger}): a split only moves places. Lower those lines to 6 in all, or fix the new places`
      )
    })
  )

  it.effect(
    "a from that names a file main's ledger does not list is refused",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const nowhere = "packages/x/src/nowhere.ts"
      const said = yield* split({
        main: onMainBig,
        after: {
          ...ledger({ [big]: 6, [left]: { places: 1, from: [nowhere] } }),
          [left]: directives(1)
        }
      })
      expect(said).toContain(
        `err: ${left}  is in ${diagnosticsLedger} with ${nowhere} in its from, but main's ${diagnosticsLedger} does not list ${nowhere}: from names the files main lists that its places came from (the first file of a chain, if ${nowhere} is new in this change too), or fix the file instead`
      )
    })
  )

  it.effect(
    "a line that names two files on main holds at most what the two held",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { ...ledger({ [left]: 3, [right]: 2 }), [left]: directives(3), [right]: directives(2) }
      const joined = (places: number) => ({
        ...ledger({ [big]: { places, from: [left, right] } }),
        [left]: "",
        [right]: "",
        [big]: directives(places)
      })
      const within = yield* split({ main, after: joined(5) })
      expect(within).toEqual(ok)
      const above = yield* split({ main, after: joined(6) })
      expect(above).toContainEqual(
        expect.stringContaining(
          `err: ${big}  is carried from ${left} and ${right}, which main's ${diagnosticsLedger} holds at 5, but the lines that hold them now come to 6`
        )
      )
    })
  )

  it.effect(
    "a chain: a carried file main holds is a source like any other",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      // Main already holds left.ts as carried from big.ts, by an earlier change.
      const main = { ...ledger({ [left]: { places: 3, from: [big] } }), [left]: directives(3) }
      const again = yield* split({
        main,
        after: {
          ...ledger({ [right]: { places: 2, from: [left] }, [big]: { places: 1, from: [left] } }),
          [left]: "",
          [right]: directives(2),
          [big]: directives(1)
        }
      })
      expect(again).toEqual(ok)
    })
  )

  it.effect(
    "a from main holds stays while its line is as main has it, and goes in the change that changes the line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { ...ledger({ [left]: { places: 3, from: [big] } }), [left]: directives(3) }
      // Unchanged on a later branch (or on main after an unrelated merge): nothing is said.
      const unchanged = yield* split({ main, after: { "README.md": "# later\n" } })
      expect(unchanged).toEqual(ok)
      const lowered = yield* split({
        main,
        after: { ...ledger({ [left]: { places: 2, from: [big] } }), [left]: directives(2) }
      })
      expect(lowered).toContain(
        `err: ${left}  has a from in ${diagnosticsLedger}, but main's ${diagnosticsLedger} lists ${left} already, so its from has done its work: write its number alone ("${left}": 2)`
      )
      const alone = yield* split({ main, after: { ...ledger({ [left]: 2 }), [left]: directives(2) } })
      expect(alone).toEqual(ok)
      // A from written on a line main lists without one is refused too.
      const plain = { ...ledger({ [left]: 3 }), [left]: directives(3) }
      const added = yield* split({ main: plain, after: ledger({ [left]: { places: 3, from: [big] } }) })
      expect(added).toContainEqual(expect.stringContaining(`err: ${left}  has a from in ${diagnosticsLedger}`))
      // A from main holds that loses a source, at the same number, is a changed line too.
      const two = { ...ledger({ [left]: { places: 3, from: [big, right] } }), [left]: directives(3) }
      const fewer = yield* split({ main: two, after: ledger({ [left]: { places: 3, from: [big] } }) })
      expect(fewer).toContainEqual(expect.stringContaining(`err: ${left}  has a from in ${diagnosticsLedger}`))
    })
  )

  it.effect(
    "on a push, a line carried earlier on the branch keeps its from as its number falls, until it merges",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const said = yield* inTree(
        onMainBig,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({
            ...ledger({ [big]: 2, [left]: { places: 4, from: [big] } }),
            [big]: directives(2),
            [left]: directives(4)
          })
          yield* commit("splits big.ts")
          const pushed = Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
          yield* write({ ...ledger({ [big]: 2, [left]: { places: 3, from: [big] } }), [left]: directives(3) })
          // CI names the branch's last passing push, which lists left.ts: main's merge base still does not.
          vi.stubEnv("LEDGER_BASE", pushed)
          return yield* run
        })
      )
      vi.unstubAllEnvs()
      expect(said).toEqual(ok)
    })
  )

  it.effect(
    "lowering a ledger keeps a from main does not list yet, in the formatter's layout, and the law then holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        onMainBig,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({
            ...ledger({ [big]: 3, [left]: { places: 3, from: [big] } }),
            [big]: directives(3),
            [left]: directives(2)
          })
          yield* writeLedger({ shard: diagnosticsLedger, ledger: { [big]: 3, [left]: 2 } })
          return { text: yield* repo.text(repo.join(repo.root, diagnosticsLedger)), said: yield* run }
        })
      )
      expect(found.text).toEqual(
        `{\n  "${big}": 3,\n  "${left}": {\n    "places": 2,\n    "from": ["${big}"]\n  }\n}\n`
      )
      expect(found.said).toEqual(ok)
    })
  )

  it.effect(
    "lowering a ledger takes off a from main lists already, and the law then holds",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        {
          ...ledger({ [left]: { places: 3, from: [big] }, [right]: 2 }),
          [left]: directives(3),
          [right]: directives(2)
        },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({ [left]: directives(2), [right]: directives(1) })
          yield* writeLedger({ shard: diagnosticsLedger, ledger: { [left]: 2, [right]: 1 } })
          return { text: yield* repo.text(repo.join(repo.root, diagnosticsLedger)), said: yield* run }
        })
      )
      expect(found.text).toEqual(`{\n  "${left}": 2,\n  "${right}": 1\n}\n`)
      expect(found.said).toEqual(ok)
    })
  )
})

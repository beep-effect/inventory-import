/**
 * A ledger may rise once, in the change that adds a rule to its law (`internal/ledger.ts`, `readsAgainst`;
 * explorations/ideal-architecture, decision of 2026-11-30, "a ledger may rise once"). The law hands its rules to
 * `ledgerAgainst`, the ledger says in `ledgers/<law>.reads.json` which it was written for, and it rises only while a
 * base it is compared with was written for fewer. Each rule runs through `ledgerAgainst` itself, for a ledger kept in
 * one package's part, in a repository whose main holds the ledger before the change.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import {
  LedgerReads,
  ReadsStanding,
  ledgerAgainst,
  ledgerReadsFile,
  ledgerShard,
  readLedger,
  readsAgainst
} from "../src/commands/Laws/internal/ledger.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const shard = ledgerShard("demo")
const marker = ledgerReadsFile(shard)
const part = `packages/x/${shard}`
const a = "packages/x/src/a.ts"
const b = "packages/x/src/b.ts"
const rules = ["one", "two"] as const
const files = {
  "packages/x/package.json": json({ name: "@x/x" }),
  [a]: "export const a = 1\n",
  [b]: "export const b = 1\n"
}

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

/** HEAD's commit. */
const head = Effect.fn("head")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  return Str.trim((yield* repo.run("git", ["rev-parse", "HEAD"])).stdout)
})

/** What `ledgerAgainst` says of the ledger as the tree holds it, for a law that hands `given` (none: no rules). */
const said = Effect.fn("said")(function* (
  given: O.Option<typeof rules>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const ledger = yield* readLedger(shard)
  const now = Result.getOrElse(ledger, () => ({}))
  return yield* O.match(given, {
    onNone: () => ledgerAgainst({ path: shard, now, files: [a, b] }),
    onSome: (handed) => ledgerAgainst({ path: shard, now, files: [a, b], rules: handed })
  })
})

/** The law, in a repository whose main holds `at.main`, with `at.after` written on the branch. */
const onBranch = (at: { readonly main: Tree; readonly after: Tree; readonly rules: O.Option<typeof rules> }) =>
  inTree(
    { ...files, ...at.main },
    Effect.gen(function* () {
      yield* onMain()
      yield* write(at.after)
      return yield* said(at.rules)
    })
  )

const both = json({ reads: rules })
const risen = { [part]: json({ [a]: 2, [b]: 1 }) }
const aboveMain = `${a}  is held at 2 in ${part}, above the 1 main holds it to: a number only falls`
const notOnMain = `${b}  is in ${part} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`

describe("a ledger may rise once, for a rule its law newly reads", () => {
  it("a marker is one rule at least, each named, and no other key", () => {
    const decode = S.decodeUnknownResult(S.fromJsonString(LedgerReads), { onExcessProperty: "error" })
    expect(Result.isSuccess(decode(both))).toBe(true)
    expect(Result.isFailure(decode(json({ reads: [] })))).toBe(true)
    expect(Result.isFailure(decode(json({ reads: [""] })))).toBe(true)
    expect(Result.isFailure(decode(json({ reads: rules, note: "x" })))).toBe(true)
    expect(marker).toBe("ledgers/demo.reads.json")
  })

  it("says each sentence of a marker that is not the law's list", () => {
    const wanted = '{ "reads": ["one", "two"] }'
    const at = (now: O.Option<string>) => readsAgainst({ path: shard, rules, now, bases: [] })
    expect(at(O.none())).toEqual(
      ReadsStanding.cases.Refused.make({
        said: [
          `${marker}  is not there, so ${shard} reads as written for one alone, but demo reads one and two: write ${marker} as ${wanted}, the rules the law's code hands its ledger`
        ]
      })
    )
    expect(at(O.some(json({ reads: ["two", "one"] })))).toEqual(
      ReadsStanding.cases.Refused.make({
        said: [
          `${marker}  says ${shard} was written for two and one, but demo reads one and two: write it as ${wanted}. The rules are named in the law's own code, so a ledger rises only with a change to its law`
        ]
      })
    )
    expect(at(O.some("[1]"))).toEqual(
      ReadsStanding.cases.Refused.make({
        said: [
          `${marker}  is not a list of the rules demo reads: write it as ${wanted}, the rules the law's code hands its ledger, in their order`
        ]
      })
    )
  })

  it("rises while a base was written for fewer rules, no marker reading as the first alone, and holds once none was", () => {
    const now = O.some(both)
    expect(readsAgainst({ path: shard, rules, now, bases: [O.none()] })).toEqual(
      ReadsStanding.cases.Rises.make({ rules: ["two"] })
    )
    expect(readsAgainst({ path: shard, rules, now, bases: [O.some(both), O.none()] })).toEqual(
      ReadsStanding.cases.Rises.make({ rules: ["two"] })
    )
    expect(readsAgainst({ path: shard, rules, now, bases: [O.some(both), O.some(both)] })).toEqual(
      ReadsStanding.cases.Holds.make({})
    )
    // A base whose marker is no list lets nothing rise.
    expect(readsAgainst({ path: shard, rules, now, bases: [O.some("[1]")] })).toEqual(
      ReadsStanding.cases.Holds.make({})
    )
    // A law of one rule needs no marker.
    expect(readsAgainst({ path: shard, rules: ["one"], now: O.none(), bases: [O.none()] })).toEqual(
      ReadsStanding.cases.Holds.make({})
    )
  })

  it.effect(
    "rises once against a main that has no marker, and is refused against one that has it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { [part]: json({ [a]: 1 }) }
      const once = yield* onBranch({ main, after: { ...risen, [marker]: both }, rules: O.some(rules) })
      expect(once).toEqual([])
      const after = yield* onBranch({
        main: { ...main, [marker]: both },
        after: risen,
        rules: O.some(rules)
      })
      expect(after).toEqual([aboveMain, notOnMain])
    })
  )

  it.effect(
    "refuses a marker that is not the law's list, and lets nothing rise then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { [part]: json({ [a]: 1 }) }
      const none = yield* onBranch({ main, after: risen, rules: O.some(rules) })
      expect(none).toEqual([
        aboveMain,
        notOnMain,
        `${marker}  is not there, so ${shard} reads as written for one alone, but demo reads one and two: write ${marker} as { "reads": ["one", "two"] }, the rules the law's code hands its ledger`
      ])
      const turned = yield* onBranch({
        main,
        after: { ...risen, [marker]: json({ reads: ["two", "one"] }) },
        rules: O.some(rules)
      })
      expect(turned).toContainEqual(aboveMain)
      expect(turned).toContainEqual(expect.stringContaining(`${marker}  says ${shard} was written for two and one`))
    })
  )

  it.effect(
    "compares a law that hands no rules as before, whatever marker is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = { [part]: json({ [a]: 1 }) }
      const plain = yield* onBranch({ main, after: risen, rules: O.none() })
      const marked = yield* onBranch({ main, after: { ...risen, [marker]: both }, rules: O.none() })
      expect(plain).toEqual([aboveMain, notOnMain])
      expect(marked).toEqual(plain)
    })
  )

  it.effect(
    "while it rises, still refuses a line for a file that is not there and a from main does not list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const gone = "packages/x/src/gone.ts"
      const nowhere = "packages/x/src/nowhere.ts"
      const main = { [part]: json({ [a]: 1 }) }
      const rising = yield* onBranch({
        main,
        after: { [part]: json({ [a]: 2, [gone]: 1, [b]: { places: 3, from: [nowhere] } }), [marker]: both },
        rules: O.some(rules)
      })
      expect(rising).toEqual([
        `${gone}  is in ${part} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`,
        `${b}  is in ${part} with ${nowhere} in its from, but main's ${shard} does not list ${nowhere}: from names the files main lists that its places came from (the first file of a chain, if ${nowhere} is new in this change too), or fix the file instead`
      ])
      // A carried line may hold more than its sources did while the ledger rises, and not after.
      const split = { [part]: json({ [b]: { places: 3, from: [a] } }) }
      const lifted = yield* onBranch({ main, after: { ...split, [marker]: both }, rules: O.some(rules) })
      expect(lifted).toEqual([])
      const capped = yield* onBranch({ main: { ...main, [marker]: both }, after: split, rules: O.some(rules) })
      expect(capped).toContainEqual(expect.stringContaining(`${b}  is carried from ${a}`))
    })
  )

  it.effect(
    "rises on every push of the change, and on the push that merges it into main, and on no push after",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        { ...files, [part]: json({ [a]: 1 }) },
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({ [part]: json({ [a]: 2 }), [marker]: both })
          yield* commit("reads rule two")
          const firstPush = yield* head()
          // The second push lists a file more: its base, the first push, has the marker, but main does not.
          yield* write(risen)
          vi.stubEnv("LEDGER_BASE", firstPush)
          const second = yield* said(O.some(rules))
          yield* commit("lists b.ts")
          // Merged into main: main's push compares with its before, which has no marker.
          yield* repo.run("git", ["checkout", "-q", "main"])
          const before = yield* head()
          yield* repo.run("git", ["merge", "-q", "--ff-only", "work"])
          vi.stubEnv("LEDGER_BASE", before)
          const merged = yield* said(O.some(rules))
          // The next push to main compares with the merge, which has it: the ledger only falls again.
          const merge = yield* head()
          yield* write({ [part]: json({ [a]: 3, [b]: 1 }) })
          vi.stubEnv("LEDGER_BASE", merge)
          const next = yield* said(O.some(rules))
          return { second, merged, next }
        }).pipe(Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs())))
      )
      expect(found.second).toEqual([])
      expect(found.merged).toEqual([])
      expect(found.next).toEqual([`${a}  is held at 3 in ${part}, above the 2 main holds it to: a number only falls`])
    })
  )
})

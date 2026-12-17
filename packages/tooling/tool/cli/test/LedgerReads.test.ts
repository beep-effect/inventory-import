/**
 * A ledger may rise once, in the change that adds a rule to its law (`ledger.ts`, `readsAgainst`). The law hands its rules to
 * `ledgerAgainst`, with the places each finds in each file, the ledger says in its `<law>.reads.json` which it was
 * written for, and it rises only while the one base it is compared with was written for fewer, and only by the new
 * rule's places. Each rule runs through `ledgerAgainst` itself, for a ledger kept in one package's part, in a
 * repository whose main holds the ledger before the change.
 *
 * **Details**
 *
 * decision: 2026-11-30-a-ledger-may-rise-once-when-its-law-reads-a-new-rule
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { vi } from "vitest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import {
  LedgerReads,
  ReadsStanding,
  editLedger,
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

/** What a law of the two rules hands its ledger: their names, and the places rule `two` finds in each file now. */
interface Handed {
  readonly names: typeof rules
  readonly places: R.ReadonlyRecord<string, R.ReadonlyRecord<string, number>>
}

/** The two rules, rule `two` finding `two` places in each file. */
const handing = (two: R.ReadonlyRecord<string, number>): O.Option<Handed> => O.some({ names: rules, places: { two } })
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
  given: O.Option<Handed>
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const ledger = yield* readLedger(shard)
  const now = Result.getOrElse(ledger, () => ({}))
  return yield* O.match(given, {
    onNone: () => ledgerAgainst({ path: shard, now, files: [a, b] }),
    onSome: (handed) => ledgerAgainst({ path: shard, now, files: [a, b], rules: handed })
  })
})

/** The law, in a repository whose main holds `at.main`, with `at.after` written on the branch. */
const onBranch = (at: { readonly main: Tree; readonly after: Tree; readonly rules: O.Option<Handed> }) =>
  inTree(
    { ...files, ...at.main },
    Effect.gen(function* () {
      yield* onMain()
      yield* write(at.after)
      return yield* said(at.rules)
    })
  )

const both = json({ reads: rules })
const risen = R.singleton(part, json({ [a]: 2, [b]: 1 }))
const aboveMain = `${a}  is held at 2 in ${part}, above the 1 main holds it to: a number only falls`
const notOnMain = `${b}  is in ${part} but not on main: a ledger only loses files. Fix the file instead, or, if its places came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
/** a.ts above main's 1 while the ledger rises, rule two finding `extra` places in it. */
const risingAbove = (extra: number) =>
  `${a}  is held at 2 in ${part}, above the 1 main holds it to and the ${extra} places the rule two of demo, which its ledger rises once for, finds in it: only that rule's places join the ledger, and the rest only fall`
/** b.ts new to the ledger while it rises, rule two finding `extra` of its place. */
const risingNew = (extra: number) =>
  `${b}  is in ${part} but not on main, at 1, and the rule two of demo, which its ledger rises once for, finds ${extra} of those places: only that rule's places join the ledger. Fix the file's other places instead, or, if they came from files main lists (a split, or a move git does not see), write its line as { "places": 1, "from": [those files] }`
/** Rule `two` finding the places `risen` adds: one more in a.ts, and b.ts's one. */
const twoFinds = handing({ [a]: 1, [b]: 1 })

it.effect("reads the deepest package on main for each edited folder in a batch", () =>
  inTree(
    {
      ...files,
      [part]: json({ [a]: 1 }),
      "packages/x/nested/package.json": json({ name: "@x/nested" }),
      [`packages/x/nested/${shard}`]: json({ "packages/x/nested/new.ts": 2 }),
      [shard]: json({ "scripts/root.ts": 3 })
    },
    Effect.gen(function* () {
      yield* onMain()
      const read = editLedger()
      const parent = yield* read({ file: a, shard })
      const nested = yield* read({ file: "packages/x/nested/new.ts", shard })
      const root = yield* read({ file: "scripts/root.ts", shard })
      expect(parent).toEqual({ [a]: 1 })
      expect(nested).toEqual({ "packages/x/nested/new.ts": 2 })
      expect(root).toEqual({ "scripts/root.ts": 3 })
    })
  )
)

describe("a ledger may rise once, for a rule its law newly reads", () => {
  it("a marker is one rule at least, each named, and no other key", () => {
    expect(Result.isSuccess(LedgerReads.FromJson.decodeUnknownResult(both, { onExcessProperty: "error" }))).toBe(true)
    expect(
      Result.isFailure(LedgerReads.FromJson.decodeUnknownResult(json({ reads: [] }), { onExcessProperty: "error" }))
    ).toBe(true)
    expect(
      Result.isFailure(LedgerReads.FromJson.decodeUnknownResult(json({ reads: [""] }), { onExcessProperty: "error" }))
    ).toBe(true)
    expect(
      Result.isFailure(
        LedgerReads.FromJson.decodeUnknownResult(json({ reads: rules, note: "x" }), { onExcessProperty: "error" })
      )
    ).toBe(true)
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
      const main = R.singleton(part, json(R.singleton(a, 1)))
      const once = yield* onBranch({ main, after: R.set(risen, marker, both), rules: twoFinds })
      expect(once).toEqual([])
      const after = yield* onBranch({
        main: R.set(main, marker, both),
        after: risen,
        rules: twoFinds
      })
      expect(after).toEqual([aboveMain, notOnMain])
    })
  )

  it.effect(
    "refuses a marker that is not the law's list, and lets nothing rise then",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = R.singleton(part, json(R.singleton(a, 1)))
      const none = yield* onBranch({ main, after: risen, rules: twoFinds })
      expect(none).toEqual([
        aboveMain,
        notOnMain,
        `${marker}  is not there, so ${shard} reads as written for one alone, but demo reads one and two: write ${marker} as { "reads": ["one", "two"] }, the rules the law's code hands its ledger`
      ])
      const turned = yield* onBranch({
        main,
        after: R.set(risen, marker, json({ reads: ["two", "one"] })),
        rules: twoFinds
      })
      expect(turned).toContainEqual(aboveMain)
      expect(turned).toContainEqual(expect.stringContaining(`${marker}  says ${shard} was written for two and one`))
    })
  )

  it.effect(
    "compares a law that hands no rules as before, whatever marker is there",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = R.singleton(part, json(R.singleton(a, 1)))
      const plain = yield* onBranch({ main, after: risen, rules: O.none() })
      const marked = yield* onBranch({ main, after: R.set(risen, marker, both), rules: O.none() })
      expect(plain).toEqual([aboveMain, notOnMain])
      expect(marked).toEqual(plain)
    })
  )

  it.effect(
    "while it rises, still refuses a line for a file that is not there and a from main does not list",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const gone = "packages/x/src/gone.ts"
      const nowhere = "packages/x/src/nowhere.ts"
      const main = R.singleton(part, json(R.singleton(a, 1)))
      const rising = yield* onBranch({
        main,
        after: { [part]: json({ [a]: 2, [gone]: 1, [b]: { places: 3, from: [nowhere] } }), [marker]: both },
        rules: handing({ [a]: 1, [b]: 3 })
      })
      expect(rising).toEqual([
        // A file that is not there is refused once, as missing: the rise's sentence, to fix its places, would mislead.
        `${gone}  is in ${part} but the law reads no file at that path (deleted, ignored or out of its reach): take its line off, so a new file at its path inherits nothing`,
        `${b}  is in ${part} with ${nowhere} in its from, but main's ${shard} does not list ${nowhere}: from names the files main lists that its places came from (the first file of a chain, if ${nowhere} is new in this change too), or fix the file instead`
      ])
      // A carried line may hold its sources and the new rule's places in it while the ledger rises, no more, and only
      // its sources after.
      const split = R.singleton(part, json(R.singleton(b, { places: 3, from: [a] })))
      const lifted = yield* onBranch({ main, after: R.set(split, marker, both), rules: handing(R.singleton(b, 2)) })
      expect(lifted).toEqual([])
      const over = yield* onBranch({ main, after: R.set(split, marker, both), rules: handing(R.singleton(b, 1)) })
      expect(over).toEqual([
        `${b}  is carried from ${a}, which main's ${shard} holds at 1, and the rule its ledger rises once for finds 1 place in them, but the lines that hold them now come to 3 (${b} 3 in ${part}): a split only moves places. Lower those lines to 2 in all, or fix the new places`
      ])
      const capped = yield* onBranch({
        main: R.set(main, marker, both),
        after: split,
        rules: handing(R.singleton(b, 2))
      })
      expect(capped).toEqual([
        `${b}  is carried from ${a}, which main's ${shard} holds at 1, but the lines that hold them now come to 3 (${b} 3 in ${part}): a split only moves places. Lower those lines to 1 in all, or fix the new places`
      ])
    })
  )

  it.effect(
    "rises by the new rule's places alone: the rules main reads stay capped while it rises",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const main = R.singleton(part, json(R.singleton(a, 1)))
      const after = R.set(risen, marker, both)
      // a.ts's new place is not rule two's: its number is held to main's.
      const oldInA = yield* onBranch({ main, after, rules: handing(R.singleton(b, 1)) })
      expect(oldInA).toEqual([risingAbove(0)])
      // b.ts's place is not rule two's: it may not come in.
      const oldInB = yield* onBranch({ main, after, rules: handing(R.singleton(a, 1)) })
      expect(oldInB).toEqual([risingNew(0)])
    })
  )

  it.effect(
    "rises against main with no LEDGER_BASE, rises no further against a LEDGER_BASE that holds the marker, and rises on main's push of it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        R.set(files, part, json(R.singleton(a, 1))),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({ [part]: json(R.singleton(a, 2)), [marker]: both })
          yield* commit("reads rule two")
          // A pull request's check: CI names no LEDGER_BASE for one, so it is compared with main.
          const first = yield* said(twoFinds)
          const firstPush = yield* head()
          // The second push lists a file more, in rule two's places.
          yield* write(risen)
          yield* commit("lists b.ts")
          // Its next check, against main, still rises, by the new rule's places: main has no marker.
          const againstMain = yield* said(twoFinds)
          // Against a LEDGER_BASE that holds the marker (the first commit here), it rises no further, whatever main holds.
          vi.stubEnv("LEDGER_BASE", firstPush)
          const second = yield* said(twoFinds)
          // A commit that keeps the rise the first one made is the ordinary hold against that base, which holds a.ts at 2:
          // it proves no rise code, only that a rise already made is not refused again.
          yield* write({ [part]: json(R.singleton(a, 2)), [b]: "export const b = 2\n" })
          yield* commit("keeps the rise")
          const kept = yield* said(twoFinds)
          // Merged into main: main's push compares with its before, which has no marker, and so does its check with no
          // LEDGER_BASE, which takes the commit before HEAD on main.
          yield* repo.run("git", ["checkout", "-q", "main"])
          const before = yield* head()
          yield* repo.run("git", [
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "-c",
            "commit.gpgsign=false",
            "merge",
            "-q",
            "--no-ff",
            "-m",
            "merge work",
            "work"
          ])
          vi.stubEnv("LEDGER_BASE", before)
          const merged = yield* said(twoFinds)
          vi.unstubAllEnvs()
          const mergedOwn = yield* said(twoFinds)
          // The next push to main compares with the merge, which has it: the ledger only falls again.
          const merge = yield* head()
          yield* write(R.singleton(part, json(R.singleton(a, 3))))
          vi.stubEnv("LEDGER_BASE", merge)
          const next = yield* said(twoFinds)
          return { first, againstMain, second, kept, merged, mergedOwn, next }
        }).pipe(Effect.ensuring(Effect.sync(() => vi.unstubAllEnvs())))
      )
      expect(found.first).toEqual([])
      expect(found.againstMain).toEqual([])
      expect(found.second).toEqual([notOnMain])
      expect(found.kept).toEqual([])
      expect(found.merged).toEqual([])
      expect(found.mergedOwn).toEqual([])
      expect(found.next).toEqual([`${a}  is held at 3 in ${part}, above the 2 main holds it to: a number only falls`])
    })
  )

  it.effect(
    "rises on a branch cut from the change before it merges, which git cannot tell from the change: held by review",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const found = yield* inTree(
        R.set(files, part, json(R.singleton(a, 1))),
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* onMain()
          yield* write({ [part]: json(R.singleton(a, 2)), [marker]: both })
          yield* commit("reads rule two")
          yield* repo.run("git", ["checkout", "-q", "-b", "stacked"])
          yield* write(risen)
          // Its rise is held to the new rule's places, as the change's own is.
          const newRule = yield* said(twoFinds)
          const oldRule = yield* said(handing(R.singleton(a, 1)))
          return { newRule, oldRule }
        })
      )
      expect(found.newRule).toEqual([])
      expect(found.oldRule).toEqual([risingNew(0)])
    })
  )
})

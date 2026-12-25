/**
 * The documentation queue in a Git fixture with two packages. The task is called in this process. One review runs
 * through the repository CLI, and so do the two that write one ledger at the same time.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { docsStale } from "../src/commands/Docs/DocStale.task.ts"
import { inTree, json, onMain } from "./support/tree.ts"

const bin = new URL("../src/bin.main.ts", import.meta.url).pathname
const first = "packages/first/src/read.ts"
const second = "packages/second/src/read.ts"
const barrel = "packages/second/src/index.ts"
const firstLedger = "packages/first/ledgers/docs-reviewed.json"
const secondLedger = "packages/second/ledgers/docs-reviewed.json"
const oneId = "RootDeclaration:Value:@fixture/first/read.one"
const twoId = "RootDeclaration:Value:@fixture/first/read.two"
const newId = "RootDeclaration:Value:@fixture/first/read.newReading"
const secondId = "RootDeclaration:Value:@fixture/second/read.other"
const emptyQueue = "docs stale  no changed code with unchanged documentation"

const original = `/** Reads one. */
export function one(value: number) {
  return value + 1
}

/** Reads grouped values. */
export const two = 2, three = 3
export const missing = 4
`

const fixture = {
  "package.json": json({ name: "root", workspaces: ["packages/*"], scripts: { beep: `bun ${bin}` } }),
  "packages/first/package.json": json({ name: "@fixture/first" }),
  "packages/first/tsconfig.json": json({ include: ["src"] }),
  "packages/second/package.json": json({ name: "@fixture/second" }),
  "packages/second/tsconfig.json": json({ include: ["src"] }),
  [first]: original,
  [second]: "/** Reads another value. */\nexport const other = 5\n",
  [barrel]: '/** Passes on the readings. */\nexport { one, two } from "../../first/src/read.ts"\n'
}

const throughCli = Effect.fn("DocStaleTest.throughCli")(function* (
  flags: ReadonlyArray<string>
): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const result = yield* repo.run("bun", ["run", "beep", "docs", "stale", ...flags])
  expect(result.code, result.stderr).toBe(0)
  return Str.trim(result.stdout)
})

type QueueOptions = Parameters<typeof docsStale>[0]
const readQueues = { asked: O.none<string>(), seed: false, write: false, reviewed: A.empty<string>() }
const queueLines = (options: QueueOptions) =>
  DocExtractorLive.pipe(
    Layer.build,
    Effect.flatMap((extractor) => docsStale(options).pipe(Effect.provideContext(extractor))),
    Effect.map((lines) => A.map(lines, (line) => line.text)),
    Effect.scoped
  )

const seedLedgers = queueLines({ ...readQueues, seed: true })
const review = (input: { readonly name: string; readonly reviewed: ReadonlyArray<string> }) =>
  queueLines({ asked: O.some(input.name), seed: false, write: true, reviewed: input.reviewed })

const assertQueue = (input: { readonly expected: ReadonlyArray<string>; readonly options?: Partial<QueueOptions> }) =>
  Effect.map(queueLines({ ...readQueues, ...input.options }), (lines) => {
    expect(lines).toEqual(input.expected)
  })

it.effect(
  "queues just the changed export and preserves acknowledgments for other packages and pending IDs",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* seedLedgers
        const seedA = yield* repo.text(repo.join(repo.root, firstLedger))
        const seedB = yield* repo.text(repo.join(repo.root, secondLedger))
        expect(seedA).toMatch(/read\.missing": "[0-9a-f]{64}:-"/)
        yield* assertQueue({ expected: [emptyQueue] })

        const spacing = Str.replace("return value + 1", "return  value /* unchanged */ + 1")(original)
        yield* repo.write(repo.join(repo.root, first), spacing)
        yield* assertQueue({ expected: [emptyQueue] })

        const bodyOnly = Str.replace("return value + 1", "return value + 10")(original)
        yield* repo.write(repo.join(repo.root, first), bodyOnly)
        const single = `${first}:2  ${oneId}`
        yield* assertQueue({ expected: [single] })
        yield* assertQueue({ expected: [single] })
        const afterRead = yield* repo.text(repo.join(repo.root, firstLedger))
        expect(afterRead).toBe(seedA)

        yield* repo.write(repo.join(repo.root, second), "/** Reads another value. */\nexport const other = 50\n")
        yield* repo.write(repo.join(repo.root, first), Str.replace("two = 2", "two = 20")(bodyOnly))
        yield* assertQueue({ expected: [single, `${first}:7  ${twoId}`, `${second}:2  ${secondId}`] })
        yield* review({ name: "@fixture/first", reviewed: [oneId] })
        yield* assertQueue({ expected: [`${first}:7  ${twoId}`, `${second}:2  ${secondId}`] })
        const otherLedger = yield* repo.text(repo.join(repo.root, secondLedger))
        expect(otherLedger).toBe(seedB)
        const reviewed = yield* repo.text(repo.join(repo.root, firstLedger))
        expect(reviewed).not.toBe(seedA)
        yield* assertQueue({
          options: { asked: O.some("@fixture/first"), write: true },
          expected: [`${first}:7  ${twoId}`]
        })
        const repeated = yield* repo.text(repo.join(repo.root, firstLedger))
        expect(repeated).toBe(reviewed)

        yield* repo.write(repo.join(repo.root, first), Str.replace("return value + 10", "return value + 11")(bodyOnly))
        yield* assertQueue({ options: { asked: O.some("@fixture/first") }, expected: [single] })
      })
    ),
  60_000
)

it.effect(
  "compares later body edits with a committed block revision and new export without a ledger refresh",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        const seeded = yield* throughCli(["--seed"])
        expect(seeded).toBe(`docs stale  wrote ${firstLedger}\ndocs stale  wrote ${secondLedger}`)
        const paired =
          Str.replace(
            "Reads one.",
            "Reads the adjusted value."
          )(Str.replace("return value + 1", "return value + 10")(original)) +
          "\n/** Reads a new value. */\nexport const newReading = 30\n"
        yield* repo.write(repo.join(repo.root, first), paired)
        yield* assertQueue({ expected: [emptyQueue] })
        const committed = yield* repo.run("git", [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-qm",
          "paired and new blocks",
          "--",
          first
        ])
        expect(committed.code, committed.stderr).toBe(0)
        const later = Str.replace(
          "return value + 10",
          "return value + 11"
        )(Str.replace("newReading = 30", "newReading = 31")(paired))
        yield* repo.write(repo.join(repo.root, first), later)
        const queued = yield* throughCli([])
        expect(queued).toBe(`${first}:2  ${oneId}\n${first}:11  ${newId}`)
        yield* throughCli(["--package", "@fixture/first", "--write", "--reviewed", oneId, "--reviewed", newId])
        yield* assertQueue({ expected: [emptyQueue] })
      })
    ),
  60_000
)

const commitAll = Effect.fn("DocStaleTest.commitAll")(function* (
  message: string
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const staged = yield* repo.run("git", ["add", "--all"])
  expect(staged.code, staged.stderr).toBe(0)
  const committed = yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    message
  ])
  expect(committed.code, committed.stderr).toBe(0)
})

it.effect(
  "distinguishes a restored block from its earlier identical text",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = repo.join(repo.root, first)
        yield* onMain()
        yield* seedLedgers
        yield* commitAll("Review ledger")
        const body = Str.replace("return value + 1", "return value + 2")(original)
        yield* repo.write(file, Str.replace("Reads one.", "Reads two.")(body))
        yield* commitAll("Revise body and block")
        yield* repo.write(file, body)
        yield* commitAll("Restore the first block's words")
        yield* assertQueue({ expected: [emptyQueue] })
        yield* repo.write(file, original)
        yield* assertQueue({ expected: [`${first}:2  ${oneId}`] })
        yield* review({ name: "@fixture/first", reviewed: [oneId] })
        yield* assertQueue({ expected: [emptyQueue] })
      })
    ),
  60_000
)

it.effect(
  "finds the block's origin on the second parent of a merge",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = repo.join(repo.root, first)
        yield* onMain()
        yield* seedLedgers
        yield* commitAll("Review ledger")
        const branch = yield* repo.run("git", ["checkout", "-qb", "feature"])
        expect(branch.code, branch.stderr).toBe(0)
        const body = Str.replace(
          "return value + 1",
          "return value + 2"
        )(Str.replace("Reads one.", "Reads two.")(original))
        yield* repo.write(file, body)
        yield* commitAll("Revise body and block")
        yield* repo.write(file, Str.replace("return value + 2", "return value + 3")(body))
        yield* commitAll("Revise body only")
        yield* assertQueue({ expected: [`${first}:2  ${oneId}`] })
        const checkout = yield* repo.run("git", ["checkout", "-q", "work"])
        expect(checkout.code, checkout.stderr).toBe(0)
        const merged = yield* repo.run("git", [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "merge",
          "--no-ff",
          "--no-edit",
          "feature"
        ])
        expect(merged.code, merged.stderr).toBe(0)
        yield* assertQueue({ expected: [`${first}:2  ${oneId}`] })
      })
    ),
  60_000
)

it.effect(
  "keeps simplified merge history accurate across unrelated and two-sided merges",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        const file = repo.join(repo.root, first)
        const otherFile = repo.join(repo.root, second)
        const runGit = Effect.fnUntraced(function* (args: ReadonlyArray<string>): Effect.fn.Return<void, RepoError> {
          const result = yield* repo.run("git", args)
          expect(result.code, result.stderr).toBe(0)
        })
        const mergeNoFf = (branchName: string) =>
          runGit([
            "-c",
            "user.name=Test",
            "-c",
            "user.email=test@example.test",
            "-c",
            "commit.gpgsign=false",
            "merge",
            "--no-ff",
            "--no-edit",
            branchName
          ])

        yield* onMain()
        yield* seedLedgers
        yield* commitAll("Review ledger")

        yield* runGit(["checkout", "-qb", "unrelated"])
        yield* repo.write(otherFile, "/** Reads another value. */\nexport const other = 50\n")
        yield* commitAll("Change another file cleanly")
        yield* runGit(["checkout", "-q", "work"])
        yield* mergeNoFf("unrelated")

        yield* runGit(["checkout", "-qb", "side"])
        const revised = Str.replace(
          "return value + 1",
          "return value + 2"
        )(Str.replace("Reads one.", "Reads two.")(original))
        yield* repo.write(file, revised)
        yield* commitAll("Revise export one and its block")
        yield* repo.write(file, Str.replace("return value + 2", "return value + 3")(revised))
        yield* commitAll("Edit export one body only")

        yield* runGit(["checkout", "-q", "work"])
        yield* repo.write(
          file,
          Str.replace(
            "two = 2",
            "two = 20"
          )(Str.replace("Reads grouped values.", "Reads paired grouped values.")(original))
        )
        yield* commitAll("Revise export two and its block on mainline")
        yield* mergeNoFf("side")

        const expected = [`${first}:2  ${oneId}`, `${second}:2  ${secondId}`]
        const beforeReview = yield* queueLines(readQueues)
        expect(beforeReview).toEqual(expected)

        yield* review({ name: "@fixture/first", reviewed: [oneId] })
        yield* review({ name: "@fixture/second", reviewed: [secondId] })
        const afterReview = yield* queueLines(readQueues)
        expect(afterReview).toEqual([emptyQueue])
      })
    ),
  60_000
)

it.effect(
  "matches an inferred type re-export by its written alias across historical snapshots",
  () =>
    inTree(
      {
        ...fixture,
        [first]: "export type A = string\n",
        [second]: "export type B = number\n",
        [barrel]: '/** An alias. */\nexport { A as Public } from "../../first/src/read.ts"\n'
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* seedLedgers
        yield* commitAll("Review ledger")
        const file = repo.join(repo.root, barrel)
        yield* repo.write(file, '/** A revised alias. */\nexport { A as Public } from "../../first/src/read.ts"\n')
        yield* commitAll("Revise the alias block")
        yield* repo.write(file, '/** A revised alias. */\nexport { B as Public } from "./read.ts"\n')
        yield* assertQueue({ expected: [`${barrel}:2  RootDeclaration:Type:@fixture/second.Public`] })
      })
    ),
  60_000
)

it.effect(
  "preserves simultaneous acknowledgments in one ledger",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* seedLedgers
        const changed = Str.replace(
          "two = 2",
          "two = 20"
        )(Str.replace("return value + 1", "return value + 10")(original))
        yield* repo.write(repo.join(repo.root, first), changed)
        yield* Effect.all(
          [
            throughCli(["--package", "@fixture/first", "--write", "--reviewed", oneId]),
            throughCli(["--package", repo.join(repo.root, "packages/first"), "--write", "--reviewed", twoId])
          ],
          { concurrency: 2 }
        )
        yield* assertQueue({ expected: [emptyQueue] })
      })
    ),
  60_000
)

it.effect(
  "follows a rename recognized by Git from the index and committed history",
  () =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const repo = yield* Repo
        yield* onMain()
        yield* seedLedgers
        yield* commitAll("Review ledger")
        const dest = "packages/first/src/renamed.ts"
        const moved = yield* repo.run("git", ["mv", first, dest])
        expect(moved.code, moved.stderr).toBe(0)
        const body = Str.replace("return value + 1", "return value + 10")(original)
        yield* repo.write(repo.join(repo.root, dest), body)
        const expected = [`${dest}:2  RootDeclaration:Value:@fixture/first/renamed.one`]
        yield* assertQueue({ expected })
        yield* commitAll("Rename and change body")
        yield* assertQueue({ expected })
        yield* review({ name: "@fixture/first", reviewed: ["RootDeclaration:Value:@fixture/first/renamed.one"] })
        yield* assertQueue({ expected: [emptyQueue] })
        const renamedAgain = yield* repo.run("git", ["mv", dest, "packages/first/src/final.ts"])
        expect(renamedAgain.code, renamedAgain.stderr).toBe(0)
        yield* assertQueue({ expected: [emptyQueue] })
        yield* commitAll("Rename a reviewed export without changes")
        yield* assertQueue({ expected: [emptyQueue] })
      })
    ),
  60_000
)

describe("the documentation queue task", () => {
  it.effect(
    "reports every missing ledger and updates only the selected package's review",
    () =>
      inTree(
        fixture,
        Effect.gen(function* () {
          yield* onMain()
          const repo = yield* Repo
          const selected = { ...readQueues, asked: O.some("@fixture/first") }
          const unseeded = yield* queueLines(readQueues)
          expect(unseeded).toEqual([
            `docs stale  missing ${firstLedger}. Run with --seed to initialize it.`,
            `docs stale  missing ${secondLedger}. Run with --seed to initialize it.`
          ])
          const seeded = yield* queueLines({ ...selected, seed: true })
          expect(seeded).toEqual([`docs stale  wrote ${firstLedger}`])
          yield* repo.write(repo.join(repo.root, first), Str.replace("return value + 1", "return value + 2")(original))
          const byFolder = yield* queueLines({ ...readQueues, asked: O.some("packages/first") })
          expect(byFolder).toEqual([`${first}:2  ${oneId}`])
          const written = yield* queueLines({
            ...selected,
            asked: O.some(repo.join(repo.root, "packages/first")),
            write: true,
            reviewed: [oneId]
          })
          expect(written).toEqual([`docs stale  wrote ${firstLedger}`])
          const afterWrite = yield* queueLines(selected)
          expect(afterWrite).toEqual([emptyQueue])
          const secondSeeded = yield* repo.exists(repo.join(repo.root, secondLedger))
          expect(secondSeeded).toBe(false)
        })
      ),
    60_000
  )

  it.effect.each([
    { scope: "an unscoped write", options: { ...readQueues, write: true } },
    {
      scope: "a seed combined with a write",
      options: { ...readQueues, asked: O.some("@fixture/first"), seed: true, write: true }
    },
    { scope: "a read carrying acknowledgments", options: { ...readQueues, reviewed: [oneId] } }
  ])("refuses $scope", ({ options }) =>
    inTree(
      fixture,
      Effect.gen(function* () {
        const failure = yield* Effect.flip(queueLines(options))
        expect(failure).toMatchObject({
          path: "docs stale",
          message: "--write needs --package and cannot be combined with --seed. --reviewed needs --write."
        })
      })
    )
  )

  it.effect.each(["@fixture/missing", "@fixture/first"])("requires exactly one match for %s", (name) =>
    inTree(
      { ...fixture, "packages/second/package.json": json({ name: "@fixture/first" }) },
      Effect.gen(function* () {
        yield* onMain()
        const failure = yield* Effect.flip(queueLines({ ...readQueues, asked: O.some(name), seed: true }))
        expect(failure).toMatchObject({
          path: name,
          message: "give the folder or name of one package under apps/ or packages/"
        })
        const repo = yield* Repo
        const firstSeeded = yield* repo.exists(repo.join(repo.root, firstLedger))
        const secondSeeded = yield* repo.exists(repo.join(repo.root, secondLedger))
        expect(firstSeeded).toBe(false)
        expect(secondSeeded).toBe(false)
      })
    )
  )
})

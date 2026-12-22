/**
 * Two blind readers and durable link-review evidence in a real Git checkout, without model calls.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Num from "effect/Number"
import * as Ref from "effect/Ref"
import * as Result from "effect/Result"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
import { fixCompanions } from "../src/commands/Docs/DocFix.rules.ts"
import { sweepLinks } from "../src/commands/Docs/DocSweep.task.ts"
import { inGitTree, json } from "./support/tree.ts"

const asked = "@fixture/review"
const file = "packages/review/test/Read.test.ts"
const target = "packages/review/test/Target.ts"
const source = "/** A private reader. */\nconst read = 1\nexport const example = read"
const tree = {
  ".gitignore": ".data/\n",
  "packages/review/package.json": json({ name: asked, type: "module" }),
  "packages/review/tsconfig.json": json({ compilerOptions: { noLib: true, types: [] } }),
  [file]: source
}

type Reader = NonNullable<Parameters<typeof sweepLinks>[0]["review"]>
type Batch = Parameters<Reader>[0]

const answer = (decision: string) => (batch: Batch) => ({
  model: "fixture",
  payload: {
    verdicts: A.map(batch.items, (item) => ({
      id: item.id,
      decision,
      evidence: "The source explains the private reader.",
      remedy: "Check the destination of the example."
    }))
  }
})

const commit = Effect.fn("DocSweepTest.commit")(function* (change: {
  readonly path: string
  readonly text: string
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* repo.write(repo.join(repo.root, change.path), change.text)
  const added = yield* repo.run("git", ["add", "--", change.path])
  expect(added.code).toBe(0)
  const committed = yield* repo.run("git", [
    "-c",
    "user.name=Test",
    "-c",
    "user.email=test@example.test",
    "-c",
    "commit.gpgsign=false",
    "commit",
    "-qm",
    "update"
  ])
  expect(committed.code, committed.stderr).toBe(0)
})

it.effect("resumes after one reader, refuses missing verdicts and reuses two complete no-change decisions", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const services = yield* Layer.build(DocExtractorLive)
      const calls = yield* Ref.make(0)
      const review: Reader = Effect.fnUntraced(function* (
        batch: Batch
      ): Effect.fn.Return<ReturnType<ReturnType<typeof answer>>, RepoError> {
        const call = yield* Ref.updateAndGet(calls, Num.increment)
        expect(batch).not.toHaveProperty("verdicts")
        expect(batch.items).toHaveLength(2)
        if (call === 2) return yield* RepoError.make({ path: file, message: "interrupted" })
        const response = answer("Keep")(batch)
        if (call === 3) return { ...response, payload: { verdicts: A.take(response.payload.verdicts, 1) } }
        return response
      })
      const run = sweepLinks({ asked, review }).pipe(Effect.provideContext(services))
      const repo = yield* Repo
      const interrupted = yield* Effect.flip(run)
      expect(interrupted.message).toContain("interrupted")
      const pending = yield* repo.text(repo.join(repo.root, ".data/docs/link-sweep/packages/review/report.json"))
      expect(pending).toContain('"complete":false')
      const missing = yield* Effect.flip(run)
      expect(missing.message).toContain("one verdict per item")
      const resumed = yield* run
      expect(resumed[0]).toContain("2 items, reader calls 1, 0 open")
      const unchanged = yield* run
      expect(unchanged[0]).toContain("reader calls 0")
      const count = yield* Ref.get(calls)
      expect(count).toBe(4)
    })
  )
)

it.effect(
  "rechecks a reader when only its target changes and discovers new files without replaying unrelated work",
  () =>
    inGitTree(
      {
        ...tree,
        [file]: '/** Reads the remote value. */\nexport type Read = typeof import("./Target").value',
        [target]: "/** First value. */\nexport const value = 1"
      },
      Effect.gen(function* () {
        const services = yield* Layer.build(DocExtractorLive)
        const seen = yield* Ref.make(A.empty<Batch>())
        const run = sweepLinks({
          asked,
          review: (batch) => Ref.update(seen, A.append(batch)).pipe(Effect.as(answer("Standalone")(batch)))
        }).pipe(Effect.provideContext(services))
        yield* run
        yield* Ref.set(seen, [])
        yield* commit({ path: target, text: "/** Updated value. */\nexport const value = 2" })
        yield* run
        const changed = yield* Ref.get(seen)
        expect(A.map(changed, (batch) => batch.file)).toEqual([file, file, target, target])
        for (const batch of A.take(changed, 2)) {
          expect(batch.context).toMatchObject({
            targets: [{ file: target, source: "/** Updated value. */\nexport const value = 2" }]
          })
        }
        yield* Ref.set(seen, [])
        const added = "packages/review/test/More.test.ts"
        yield* commit({ path: added, text: "/** Another block. */\nconst example = 1" })
        yield* run
        const fresh = yield* Ref.get(seen)
        expect(A.map(fresh, (batch) => batch.file)).toEqual([added, added])
      })
    )
)

it.effect("keeps disagreements open and escalates three unresolved revisions", () =>
  inGitTree(
    tree,
    Effect.gen(function* () {
      const services = yield* Layer.build(DocExtractorLive)
      const calls = yield* Ref.make(0)
      const review: Reader = (batch) =>
        Ref.updateAndGet(calls, Num.increment).pipe(Effect.map((n) => answer(n % 2 === 0 ? "Edit" : "Keep")(batch)))
      const run = sweepLinks({ asked, review }).pipe(Effect.provideContext(services), Effect.flip)
      const first = yield* run
      expect(first.message).toContain("2 open, 0 escalated")
      const repeated = yield* run
      expect(repeated.message).toContain("reader calls 0")
      yield* commit({ path: file, text: source + "\n" })
      const second = yield* run
      expect(second.message).toContain("0 escalated")
      yield* commit({ path: file, text: source + "\n\n" })
      const third = yield* run
      expect(third.message).toContain("2 escalated")
    })
  )
)

it.effect("requests only the current IDs from both readers when the full source spans two batches", () => {
  const lines = A.makeBy(27, (index) => `/** Value ${index}. */\nexport const value${index} = ${index}`)
  const text = A.join(lines, "\n")
  return inGitTree(
    { ...tree, [file]: text },
    Effect.gen(function* () {
      const services = yield* Layer.build(DocExtractorLive)
      const sizes = yield* Ref.make(A.empty<number>())
      const result = yield* sweepLinks({
        asked,
        review: (batch) => {
          expect(batch.context).toMatchObject({ source: text })
          expect(batch.requestedVerdictIds).toEqual(A.map(batch.items, (item) => item.id))
          return Ref.update(sizes, A.append(batch.items.length)).pipe(Effect.as(answer("Standalone")(batch)))
        }
      }).pipe(Effect.provideContext(services))
      const calls = yield* Ref.get(sizes)
      expect(calls).toEqual([24, 24, 3, 3])
      expect(result[0]).toContain("27 items, reader calls 4, 0 open")
    })
  )
})

it.effect("reads only edited blocks, including deletion-only edits and new files, on both passes", () =>
  inGitTree(
    {
      ...tree,
      [file]: "/**\n * Start.\n * Delete this line.\n */\nconst first = 1\n" + source,
      [target]: "/** Unchanged. */ export const value = 1"
    },
    Effect.gen(function* () {
      const services = yield* Layer.build(DocExtractorLive)
      const seen = yield* Ref.make(A.empty<string>())
      const run = sweepLinks({
        asked,
        changedBlocks: true,
        review: (batch) =>
          Ref.update(seen, A.appendAll(A.map(batch.items, (item) => item.text))).pipe(Effect.as(answer("Keep")(batch)))
      }).pipe(Effect.provideContext(services))
      expect((yield* run)[0]).toContain("0 items, reader calls 0")
      yield* commit({ path: file, text: "/**\n * Start.\n */\nconst first = 1\n" + source })
      yield* commit({ path: target, text: "/** Unchanged. */ export const value = 2" })
      yield* commit({ path: "packages/review/test/More.test.ts", text: "/** Added. */\nconst more = 3" })
      expect((yield* run)[0]).toContain("2 items, reader calls 4")
      const added = yield* Ref.get(seen)
      expect(added).toEqual(["/** Added. */", "/** Added. */", "/**\n * Start.\n */", "/**\n * Start.\n */"])
      expect((yield* run)[0]).toContain("reader calls 0")
      yield* Ref.set(seen, [])
      yield* commit({ path: target, text: "/** Changed. */\nexport const value = 2" })
      expect((yield* run)[0]).toContain("3 items, reader calls 2")
      const changed = yield* Ref.get(seen)
      expect(changed).toEqual(["/** Changed. */", "/** Changed. */"])
    })
  )
)

it("writes only reciprocal links to a unique encoded declaration", () => {
  const schema = "RootDeclaration:Value:Review.Sort"
  const encoded = "NamespaceDeclaration:Type:Review.Sort.Encoded"
  const doc = "/**\n * A sort.\n *\n * @category models\n */"
  const declaration = "export const Sort = 1"
  const prefix = doc + "\n" + declaration + "\nexport declare namespace Sort {\n"
  const input = 'export type Encoded = "Asc" | "Desc"'
  const start = prefix.length + doc.length + 1
  const text = prefix + doc + "\n" + input + "\n}"
  const value = {
    id: schema,
    range: [doc.length + 1, doc.length + 1 + declaration.length] as const,
    expected: [encoded],
    missing: [encoded]
  }
  const wire = {
    id: encoded,
    range: [start, start + input.length] as const,
    expected: [schema],
    missing: [schema]
  }
  const fix = (exports: Parameters<typeof fixCompanions>[0]["exports"]) =>
    Result.getOrThrow(
      fixCompanions({
        file: "Review.ts",
        moduleName: "Review",
        source: text,
        exports,
        blocks: [
          { start: 0, end: doc.length, ids: [schema] },
          { start: prefix.length, end: prefix.length + doc.length, ids: [encoded] }
        ]
      })
    )
  const edited = fix([value, wire])
  expect(edited.places).toBe(2)
  expect(edited.text).toContain("@see {@link Sort.Encoded} for")
  expect(edited.text).toContain("@see {@link Sort} for the schema")
  expect(edited.text).toContain('"Asc"')
  expect(fix([value, wire, wire])).toEqual({ text, places: 0 })
  expect(fix([{ ...value, expected: [encoded, "other"] }, wire])).toEqual({ text, places: 0 })
  expect(
    fix([
      { ...value, missing: [] },
      { ...wire, missing: [] }
    ])
  ).toEqual({ text, places: 0 })
})

it.effect("rejects sibling exports outside the changed block's scope before either reader runs", () =>
  inGitTree(
    {
      ...tree,
      [file]: "export const CommandNeutralizer = 1",
      [target]: "export const WorkflowCommand = 2"
    },
    Effect.gen(function* () {
      const services = yield* Layer.build(DocExtractorLive)
      const calls = yield* Ref.make(0)
      const run = sweepLinks({
        asked,
        changedBlocks: true,
        review: (batch) => Ref.update(calls, Num.increment).pipe(Effect.as(answer("Keep")(batch)))
      }).pipe(Effect.provideContext(services))
      yield* commit({
        path: file,
        text: "/** See {@link WorkflowCommand}. */\nexport const CommandNeutralizer = 1"
      })
      yield* commit({
        path: target,
        text: "/** Build a message.\n * @see CommandNeutralizer\n */\nexport const WorkflowCommand = 2"
      })
      const refused = yield* Effect.flip(run)
      expect(refused.message).toContain("cannot resolve WorkflowCommand")
      expect(refused.message).toContain("cannot resolve CommandNeutralizer")
      const beforeReview = yield* Ref.get(calls)
      expect(beforeReview).toBe(0)
      yield* commit({ path: target, text: "export const WorkflowCommand = 2" })
      yield* commit({
        path: file,
        text: 'import { WorkflowCommand } from "./Target"\n/** See {@link WorkflowCommand}. */\nexport const CommandNeutralizer = WorkflowCommand'
      })
      expect((yield* run)[0]).toContain("1 items, reader calls 2")
    })
  )
)

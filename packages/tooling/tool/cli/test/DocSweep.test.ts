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

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { DocExtractorLive } from "../src/commands/Docs/DocExtract.service.ts"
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

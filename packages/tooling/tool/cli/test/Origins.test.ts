/**
 * Check the origin migration against a committed base and inspect the bytes it writes.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as HashSet from "effect/HashSet"
import * as Layer from "effect/Layer"
import * as Str from "effect/String"

import { Repo } from "../src/Repo.service.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { docsMigrateOrigins, inheritedOrigins } from "../src/commands/Docs/Origins.task.ts"
import { inTree, onMain } from "./support/tree.ts"

const exploration = "---\ntype: Exploration\n---\n"
const goal = "---\ntype: Goal\nfrom: explorations/ideal-architecture\n---\n"
const note = '---\r\ntype: Note\r\nfrom: "goals/quality" # keep\r\n---\r\nfrom: body\r\n'
const corpus = {
  "goals/documents-graph/history/2026-12-03-step-6-origin-command.md":
    "---\ntype: History\ntitle: Migrate origins\ndescription: Migrate origins.\n---\n",
  "explorations/ideal-architecture/README.md": exploration,
  "goals/quality/SPEC.md": goal,
  "goals/package-quality-loop/SPEC.md": "---\ntype: Goal\nfrom: goals/quality # reason\n---\n",
  "docs/note.md": note,
  "docs/ref.md": "---\ntype: Reference\nfrom: explorations/ideal-architecture\n---\n",
  "goals/quality/PLAN.md": "---\ntype: Plan\nfrom: goals/quality # origin\n---\n",
  "goals/quality/history/a.md": "---\ntype: History\nfrom: goals/quality\n---\n",
  "explorations/ideal-architecture/research/r.md": "---\ntype: Research\nfrom: goals/quality\n---\n",
  "explorations/ideal-architecture/CAPTURE.md": "---\ntype: Capture\nfrom: goals/quality\n---\n"
}

describe("document origins", () => {
  it.effect("previews all changes, rewrites the source exactly once, and forgets the old keys after the sweep", () =>
    inTree(
      corpus,
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const text = (path: string) => repo.text(repo.join(repo.root, path))
        const original = yield* Layer.build(CorpusLive)
        const inherited = yield* inheritedOrigins().pipe(Effect.provideContext(original))
        expect(HashSet.size(inherited)).toBe(7)
        const preview = yield* docsMigrateOrigins(false).pipe(Effect.provideContext(original))
        expect(preview).toHaveLength(9)
        const before = yield* text("docs/note.md")
        expect(before).toBe(note)
        yield* docsMigrateOrigins(true).pipe(Effect.provideContext(original))
        const after = yield* text("docs/note.md")
        expect(after).toBe(Str.replace("from:", "about:")(note))
        const plan = yield* text("goals/quality/PLAN.md")
        expect(plan).toBe("---\ntype: Plan\n# origin\n---\n")
        const spec = yield* text("goals/package-quality-loop/SPEC.md")
        expect(spec).toBe(
          "---\ntype: Goal\nfrom: explorations/ideal-architecture\ncarriedFrom: goals/quality # reason\n---\n"
        )
        const fresh = yield* Layer.build(CorpusLive)
        const second = yield* docsMigrateOrigins(true).pipe(Effect.provideContext(fresh))
        expect(A.map(second, (line) => line.text)).toEqual(["docs migrate-origins  0 documents changed"])
        yield* repo.run("git", ["add", "--all"])
        yield* repo.run("git", [
          "-c",
          "user.name=Test",
          "-c",
          "user.email=test@example.test",
          "-c",
          "commit.gpgsign=false",
          "commit",
          "-qm",
          "sweep"
        ])
        yield* repo.run("git", ["branch", "-f", "main", "HEAD"])
        yield* repo.write(repo.join(repo.root, "docs/note.md"), note)
        const restored = yield* Layer.build(CorpusLive)
        const old = yield* inheritedOrigins().pipe(Effect.provideContext(restored))
        expect(HashSet.size(old)).toBe(0)
      })
    )
  )
  it.effect("performs no writes when another source conflicts with its replacement", () =>
    inTree(
      { ...corpus, "docs/z.md": "---\ntype: Note\nfrom: goals/quality\nabout: goals/quality\n---\n" },
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const context = yield* Layer.build(CorpusLive)
        const failed = yield* Effect.isFailure(docsMigrateOrigins(true).pipe(Effect.provideContext(context)))
        expect(failed).toBe(true)
        const written = yield* repo.text(repo.join(repo.root, "docs/note.md"))
        expect(written).toBe(note)
      })
    )
  )
  it.effect("preflights unread files and broken YAML before writing a valid sibling", () =>
    inTree(
      corpus,
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const broken = repo.join(repo.root, "docs/z.md")
        yield* fs.symlink(broken + ".missing", broken)
        for (const malformed of [false, true]) {
          if (malformed) {
            yield* fs.remove(broken)
            yield* repo.write(broken, "---\ntype: Note\nfrom: [\n---\n")
          }
          const context = yield* Layer.build(CorpusLive)
          const failed = yield* Effect.isFailure(docsMigrateOrigins(true).pipe(Effect.provideContext(context)))
          expect(failed).toBe(true)
          const sibling = yield* repo.text(repo.join(repo.root, "docs/note.md"))
          expect(sibling).toBe(note)
        }
      })
    )
  )
})

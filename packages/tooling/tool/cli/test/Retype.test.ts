/**
 * `docs retype` on a fixture tree: the `type:` line of each document whose type is one of the names given is rewritten
 * and nothing else of the file, a carriage return is kept, a document of another type or a file outside the corpus is
 * left alone, and a second run changes nothing and says so.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as PlatformError from "effect/PlatformError"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { RetypeFinding, docsRetype, retyped } from "../src/commands/Docs/Retype.task.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const tree = {
  "docs/a.md": "---\ntitle: A\ntype: Tooling Guide\ndescription: An a.\n---\n\ntype: Tooling Guide in the body\n",
  "docs/b.md": '---\ntype: "Playbook"\ntitle: B\n---\n',
  "docs/c.md": "---\r\ntype: Playbook\r\ntitle: C\r\n---\r\n",
  "docs/e.md": "---\ntype: >- # reason\n  Playbook\ntitle: E\n---\n",
  "docs/f.md": '---\n"type": Playbook\n---\n',
  "docs/g.md": "---\n{type: Playbook, title: G}\n---\n",
  "docs/h.md": "---\ntype: Playbook # keep\n---\n",
  "docs/d.md": "---\ntype: Note\n---\n",
  "packages/p/README.md": "---\ntype: Playbook\n---\n"
}

/** `docs retype` run twice on `tree`, the files read after the first run. */
const runTwice = inTree(
  tree,
  Effect.gen(function* () {
    yield* onMain()
    const repo = yield* Repo
    const once = yield* Layer.build(CorpusLive)
    const first = yield* Effect.provideContext(
      Effect.map(
        docsRetype({ from: ["Tooling Guide", "Playbook"], to: "Guide" }),
        render(RetypeFinding.retypeSentence)
      ),
      once
    )
    const files = yield* Effect.forEach(
      [
        "docs/a.md",
        "docs/b.md",
        "docs/c.md",
        "docs/d.md",
        "docs/e.md",
        "docs/f.md",
        "docs/g.md",
        "docs/h.md",
        "packages/p/README.md"
      ],
      (file) => repo.text(repo.join(repo.root, file)),
      { concurrency: 1 }
    )
    const again = yield* Layer.build(CorpusLive)
    const second = yield* Effect.provideContext(
      Effect.map(
        docsRetype({ from: ["Tooling Guide", "Playbook"], to: "Guide" }),
        render(RetypeFinding.retypeSentence)
      ),
      again
    )
    return { first, files, second }
  })
)

describe("docs retype", () => {
  it.effect(
    "rewrites the type: line of each document of the types given and nothing else, then finds nothing to change",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError> {
      const { first, files, second } = yield* runTwice
      expect(first.failed).toBe(false)
      expect(printed(first)).toEqual([
        "out: docs retype  docs/a.md:3  Tooling Guide -> Guide",
        "out: docs retype  docs/b.md:2  Playbook -> Guide",
        "out: docs retype  docs/c.md:2  Playbook -> Guide",
        "out: docs retype  docs/e.md:2  Playbook -> Guide",
        "out: docs retype  docs/f.md:2  Playbook -> Guide",
        "out: docs retype  docs/g.md:2  Playbook -> Guide",
        "out: docs retype  docs/h.md:2  Playbook -> Guide"
      ])
      expect(files).toEqual([
        "---\ntitle: A\ntype: Guide\ndescription: An a.\n---\n\ntype: Tooling Guide in the body\n",
        "---\ntype: Guide\ntitle: B\n---\n",
        "---\r\ntype: Guide\r\ntitle: C\r\n---\r\n",
        "---\ntype: Note\n---\n",
        "---\ntype: Guide # reason\ntitle: E\n---\n",
        '---\n"type": Guide\n---\n',
        "---\n{type: Guide, title: G}\n---\n",
        "---\ntype: Guide # keep\n---\n",
        "---\ntype: Playbook\n---\n"
      ])
      expect(printed(second)).toEqual([
        "out: docs retype  no document needs retyping from Tooling Guide, Playbook to Guide; nothing changed"
      ])
    })
  )

  it.effect("preserves a UTF-8 BOM and CRLF and reports an equal destination truthfully", () =>
    inTree(
      { "docs/a.md": "\ufeff---\r\ntype: Old\r\n---\r\n" },
      Effect.gen(function* () {
        yield* onMain()
        const fs = yield* FileSystem.FileSystem
        const repo = yield* Repo
        const corpus = yield* Layer.build(CorpusLive)
        yield* docsRetype({ from: ["Old"], to: "Guide" }).pipe(Effect.provideContext(corpus))
        const rewritten = yield* fs.readFile(repo.join(repo.root, "docs/a.md")).pipe(Effect.orDie)
        expect(new Uint8Array(rewritten)).toEqual(new TextEncoder().encode("\ufeff---\r\ntype: Guide\r\n---\r\n"))
        const again = yield* Layer.build(CorpusLive)
        const result = yield* docsRetype({ from: ["Guide"], to: "Guide" }).pipe(
          Effect.provideContext(again),
          Effect.map(render(RetypeFinding.retypeSentence))
        )
        expect(printed(result)).toEqual([
          "out: docs retype  no document needs retyping from Guide to Guide; nothing changed"
        ])
      })
    )
  )

  for (const obstacle of ["read-only", "invalid UTF-8"]) {
    it.effect(`checks every target before writing when the last one is ${obstacle}`, () =>
      inTree(
        { "docs/a.md": tree["docs/b.md"], "docs/z.md": tree["docs/b.md"] },
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem
          const repo = yield* Repo
          const a = repo.join(repo.root, "docs/a.md")
          const z = repo.join(repo.root, "docs/z.md")
          const before = yield* fs.readFile(a).pipe(Effect.orDie)
          const last = obstacle === "read-only" ? before : new Uint8Array([...before, 0xe9])
          yield* fs.writeFile(z, last).pipe(Effect.orDie)
          if (obstacle === "read-only") yield* fs.chmod(z, 0o444).pipe(Effect.orDie)
          yield* onMain()
          const corpus = yield* Layer.build(CorpusLive)
          const failure = yield* docsRetype({ from: ["Playbook"], to: "Guide" }).pipe(
            Effect.provideContext(corpus),
            Effect.flip
          )
          expect(failure.message).toContain("docs/z.md")
          expect(failure.message).toContain("no files written")
          const firstBytes = yield* fs.readFile(a).pipe(Effect.orDie)
          expect(firstBytes).toEqual(before)
          const lastBytes = yield* fs.readFile(z).pipe(Effect.orDie)
          expect([...lastBytes]).toEqual([...last])
        })
      )
    )
  }

  it.effect("names every completed edit when a later write fails after preflight", () =>
    inTree(
      { "docs/a.md": tree["docs/b.md"], "docs/z.md": tree["docs/b.md"] },
      Effect.gen(function* () {
        yield* onMain()
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        const last = repo.join(repo.root, "docs/z.md")
        const corpus = yield* Layer.build(CorpusLive)
        const failure = yield* docsRetype({ from: ["Playbook"], to: "Guide" }).pipe(
          Effect.provideContext(corpus),
          Effect.provideService(FileSystem.FileSystem, {
            ...fs,
            open: (path, options) =>
              fs.open(path, options).pipe(
                Effect.map((file) =>
                  path === last
                    ? {
                        ...file,
                        truncate: (length) => file.truncate(length),
                        writeAll: () =>
                          Effect.fail(
                            PlatformError.badArgument({
                              module: "FileSystem",
                              method: "write",
                              description: "fixture write failure"
                            })
                          )
                      }
                    : file
                )
              )
          }),
          Effect.flip
        )
        expect(failure.message).toContain("docs/z.md: write failed")
        expect(failure.message).toContain("Completed edits:\ndocs retype  docs/a.md:2  Playbook -> Guide")
        const first = yield* repo.text(repo.join(repo.root, "docs/a.md"))
        const second = yield* repo.text(last)
        expect(first).toContain("type: Guide")
        expect(second).toBe(tree["docs/b.md"])
      })
    )
  )

  it.effect("refuses an alias before writing either path", () =>
    inTree(
      { "docs/a.md": "---\ntype: Note\n---\n" },
      Effect.gen(function* () {
        const repo = yield* Repo
        const fs = yield* FileSystem.FileSystem
        yield* fs.symlink(repo.join(repo.root, "docs/a.md"), repo.join(repo.root, "docs/z.md")).pipe(Effect.orDie)
        yield* onMain()
        const corpus = yield* Layer.build(CorpusLive)
        const result = yield* docsRetype({ from: ["Note"], to: "Guide" }).pipe(
          Effect.provideContext(corpus),
          Effect.flip
        )
        expect(result.message).toContain("docs/z.md: cannot retype through a symbolic link")
        const preserved = yield* repo.text(repo.join(repo.root, "docs/a.md"))
        expect(preserved).toBe("---\ntype: Note\n---\n")
      })
    )
  )

  it.effect("reports an alias-valued match that cannot be rewritten", () =>
    inTree(
      { "docs/a.md": "---\ntitle: &name Legacy\ntype: *name\n---\n" },
      Effect.gen(function* () {
        yield* onMain()
        const corpus = yield* Layer.build(CorpusLive)
        const result = yield* docsRetype({ from: ["Legacy"], to: "Guide" }).pipe(
          Effect.provideContext(corpus),
          Effect.flip
        )
        expect(result.message).toContain("docs/a.md: could not replace")
      })
    )
  )

  it("rewrites a line only when it is the type key", () => {
    expect(retyped({ text: "---\ntitle: T\n---\n", line: 2, from: "X", to: "Note" })).toEqual(O.none())
    expect(retyped({ text: "---\ntype: X\n---\n", line: 9, from: "X", to: "Note" })).toEqual(O.none())
    expect(retyped({ text: "---\ntype: X\n---\n", line: 2, from: "X", to: "Note" })).toEqual(
      O.some("---\ntype: Note\n---\n")
    )
  })
})

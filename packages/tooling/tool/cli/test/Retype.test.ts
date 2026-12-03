/**
 * `docs retype` on a fixture tree: the `type:` line of each document whose type is one of the names given is rewritten
 * and nothing else of the file, a carriage return is kept, a document of another type or a file outside the corpus is
 * left alone, and a second run changes nothing and says so.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { render } from "../src/Report.schema.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { docsRetype, retypeSentence, retyped } from "../src/commands/Docs/Retype.task.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

const tree = {
  "docs/a.md": "---\ntitle: A\ntype: Tooling Guide\ndescription: An a.\n---\n\ntype: Tooling Guide in the body\n",
  "docs/b.md": '---\ntype: "Playbook"\ntitle: B\n---\n',
  "docs/c.md": "---\r\ntype: Playbook\r\ntitle: C\r\n---\r\n",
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
      Effect.map(docsRetype({ from: ["Tooling Guide", "Playbook"], to: "Guide" }), render(retypeSentence)),
      once
    )
    const files = yield* Effect.forEach(
      ["docs/a.md", "docs/b.md", "docs/c.md", "docs/d.md", "packages/p/README.md"],
      (file) => repo.text(repo.join(repo.root, file)),
      { concurrency: 1 }
    )
    const again = yield* Layer.build(CorpusLive)
    const second = yield* Effect.provideContext(
      Effect.map(docsRetype({ from: ["Tooling Guide", "Playbook"], to: "Guide" }), render(retypeSentence)),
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
        "out: docs retype  docs/c.md:2  Playbook -> Guide"
      ])
      expect(files).toEqual([
        "---\ntitle: A\ntype: Guide\ndescription: An a.\n---\n\ntype: Tooling Guide in the body\n",
        "---\ntype: Guide\ntitle: B\n---\n",
        "---\r\ntype: Guide\r\ntitle: C\r\n---\r\n",
        "---\ntype: Note\n---\n",
        "---\ntype: Playbook\n---\n"
      ])
      expect(printed(second)).toEqual([
        "out: docs retype  no document names Tooling Guide, Playbook; nothing changed (Guide stays as it is)"
      ])
    })
  )

  it("rewrites a line only when it is the type key", () => {
    expect(retyped({ text: "---\ntitle: T\n---\n", line: 2, to: "Note" })).toEqual(O.none())
    expect(retyped({ text: "---\ntype: X\n---\n", line: 9, to: "Note" })).toEqual(O.none())
    expect(retyped({ text: "---\ntype: X\n---\n", line: 2, to: "Note" })).toEqual(O.some("---\ntype: Note\n---\n"))
  })
})

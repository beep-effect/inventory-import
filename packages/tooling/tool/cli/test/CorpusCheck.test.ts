/**
 * The corpus held by `docs check`: a fixture tree for each refusal (frontmatter YAML
 * cannot read, one that is one value, a list or empty, and a body link to a path where nothing is), each built so the
 * check would pass it if the refusal were missing, and one for what must still pass (no frontmatter block, a link in a
 * code span and in a fence, a link to a folder, an anchor, an external link). The corpus is what git would commit: a
 * new document is held before it is added, an ignored one is not read, and a link to an ignored file is refused.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Layer from "effect/Layer"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import type { Report } from "../src/Report.schema.ts"
import { render } from "../src/Report.schema.ts"
import { CorpusFinding, corpusCheck } from "../src/commands/Docs/Corpus.check.ts"
import { CorpusLive } from "../src/commands/Docs/Corpus.service.ts"
import { GraphFinding, docsGraph } from "../src/commands/Docs/Graph.task.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, onMain, printed } from "./support/tree.ts"

/** A document that holds: a mapping, and a link to a document that is there. */
const whole: Tree = {
  "docs/a.md": "---\ntype: Note\ntitle: A\n---\n\nSee [b](b.md).\n",
  "docs/b.md": "---\ntype: Note\ntitle: B\n---\n"
}

/** `docs check`'s corpus part, run on a repository whose `main` holds `tree`, after `then` changed it. */
const checked = (input: {
  readonly tree: Tree
  readonly then: Effect.Effect<void, RepoError | PlatformError, Repo | FileSystem.FileSystem>
}) =>
  inTree(
    input.tree,
    Effect.gen(function* () {
      yield* onMain()
      yield* input.then
      const corpus = yield* Layer.build(CorpusLive)
      return yield* corpusCheck().pipe(Effect.map(render(CorpusFinding.corpusSentence)), Effect.provideContext(corpus))
    })
  )

/** The lines a report prints, each to its stream, with the YAML parser's own reason replaced: its words are not ours. */
const said = (report: Report): ReadonlyArray<string> =>
  A.map(printed(report), (line) =>
    Str.replace(
      /^(err: docs:check FAIL {2}\S+, frontmatter refused: )(?!not a mapping: |the key on|the block opened)[^\n]+\./,
      "$1<the parser's reason>."
    )(line)
  )

/** The refusal of a frontmatter block, as printed. */
const noMapping = ({ at, reason }: { readonly at: string; readonly reason: string }): string =>
  `err: docs:check FAIL  ${at}, frontmatter refused: ${reason}.\n` +
  "    A document's frontmatter opens with --- on its first line and closes at the next line that is ---;\n" +
  "    between them it is one YAML mapping, one `key: value` a line, each key text and once. A value that holds\n" +
  '    ": " or opens with [, { or # goes in quotes (goals/documents-graph, step 2).'

/** The refusal of a link, as printed. */
const missing = ({ at, written }: { readonly at: string; readonly written: string }): string =>
  `err: docs:check FAIL  ${at} links to ${written}, where git holds nothing (a file it ignores is nothing, as on CI). Point\n` +
  "    the link at the file where it is now, from the document's own folder (from the repository's root for a\n" +
  "    link that starts with /), or take it out (goals/documents-graph, step 2)."

describe("docs check, the corpus", () => {
  it.effect(
    "passes a document with no frontmatter block, and a link in a code span or a fence, to a folder, an anchor or outside",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: {
          ...whole,
          "docs/plain.md": "# No frontmatter\n\nNothing [here](a.md) is wrong.\n",
          "docs/code.md":
            "---\ntype: Note\n---\n\nA `[span](gone.md)` span.\n\n```md\n[fence](gone.md)\n```\n\n    [indented](gone.md)\n",
          "docs/kinds.md":
            "---\ntype: Note\n---\n\n[folder](sub/), [folder](sub), [part](b.md#part), [own](#top), [root](../),\n" +
            "[web](https://example.com/x), <https://example.com/y> and [mail](mailto:a@example.com).\n",
          "docs/sub/c.md": "---\ntype: Note\n---\n"
        },
        then: Effect.void
      })
      expect(report.failed).toBe(false)
      // Links into the repository: a.md's b.md, plain.md's a.md, and kinds.md's two folders, its anchor in b.md, its own
      // anchor and the root.
      expect(said(report)).toEqual([
        "out: docs:check OK  the frontmatter of 6 documents is a YAML mapping or absent, and their 7 links into the repository each name a path that is there"
      ])
    })
  )

  it.effect(
    "refuses frontmatter YAML cannot read, with the file and the line",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: { ...whole, "docs/bad.md": "---\ntype: Note\ndescription: one: two\n---\n" },
        then: Effect.void
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([noMapping({ at: "docs/bad.md:3", reason: "<the parser's reason>" })])
    })
  )

  it.effect(
    "refuses a block that is one value, a list or empty, each at the line its value is on",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const one = ({ file, text }: { readonly file: string; readonly text: string }) =>
        checked({ tree: R.set(whole, file, text), then: Effect.void })
      const scalar = yield* one({ file: "docs/scalar.md", text: "---\njust words\n---\n" })
      const list = yield* one({ file: "goals/g/list.md", text: "---\n\n- a\n- b\n---\n" })
      const empty = yield* one({ file: "decisions/2026-12-03-empty.md", text: "---\n---\n\nText.\n" })
      expect(A.map([scalar, list, empty], (report) => report.failed)).toEqual([true, true, true])
      expect(said(scalar)).toEqual([
        noMapping({ at: "docs/scalar.md:2", reason: "not a mapping: YAML reads it as one value" })
      ])
      expect(said(list)).toEqual([
        noMapping({ at: "goals/g/list.md:3", reason: "not a mapping: YAML reads it as a list" })
      ])
      expect(said(empty)).toEqual([
        noMapping({ at: "decisions/2026-12-03-empty.md:2", reason: "not a mapping: it is empty" })
      ])
    })
  )

  it.effect(
    "refuses a body link to a path where nothing is, at the line it is on, and every refusal of the tree",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: {
          ...whole,
          "explorations/e/README.md": "---\ntype: Exploration\n---\n\nText,\nthen [gone](../gone.md#part).\n",
          "docs/scalar.md": "---\njust words\n---\n\n[also gone](nowhere/)\n"
        },
        then: Effect.void
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([
        noMapping({ at: "docs/scalar.md:2", reason: "not a mapping: YAML reads it as one value" }),
        missing({ at: "docs/scalar.md:5", written: "nowhere/" }),
        missing({ at: "explorations/e/README.md:6", written: "../gone.md#part" })
      ])
    })
  )

  it.effect(
    "holds a document written and not yet added, and reads none git ignores",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: { ...whole, ".gitignore": "docs/ignored.md\n" },
        then: Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.write(repo.join(repo.root, "docs/new.md"), "---\ntype: Note\n---\n\n[gone](gone.md)\n")
          yield* repo.write(repo.join(repo.root, "docs/ignored.md"), "---\njust words\n---\n\n[gone](gone.md)\n")
        })
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([missing({ at: "docs/new.md:5", written: "gone.md" })])
    })
  )

  it.effect(
    "refuses a link to a file git ignores though it is on disk, as CI would, in words true on both machines",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: {
          ...whole,
          ".gitignore": "ignored.md\n",
          "docs/link.md": "---\ntype: Note\n---\n\n[ign](../ignored.md)\n"
        },
        then: Effect.gen(function* () {
          const repo = yield* Repo
          yield* repo.write(repo.join(repo.root, "ignored.md"), "Here on this machine only.\n")
        })
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([missing({ at: "docs/link.md:5", written: "../ignored.md" })])
    })
  )

  it.effect(
    "refuses a mapping with a key that is not text, saying so, and a Markdown link inside an HTML block, as the law says",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: {
          ...whole,
          "docs/key.md": "---\n? [a, b]\n: c\n---\n",
          "docs/html.md": '---\ntype: Note\n---\n\n<div>\n[inside](gone.md)\n</div>\n\n<a href="gone.md">tag</a>\n'
        },
        then: Effect.void
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([
        noMapping({ at: "docs/key.md:2", reason: "the key on this line is a list, not text" }),
        missing({ at: "docs/html.md:6", written: "gone.md" })
      ])
    })
  )

  it.effect(
    "refuses a block never closed and one with a key twice, in advice that fits each, and a root-absolute link to nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: {
          ...whole,
          "docs/open.md": "---\ntype: Note\n\nA thematic break, not a block.\n",
          "docs/twice.md": "---\ntype: Note\ntype: Plan\n---\n",
          "docs/rooted.md": "---\ntype: Note\n---\n\n[there](/docs/b.md) and [gone](/gone.md)\n"
        },
        then: Effect.void
      })
      expect(report.failed).toBe(true)
      expect(said(report)).toEqual([
        noMapping({ at: "docs/open.md:1", reason: "the block opened on this line is never closed by ---" }),
        noMapping({ at: "docs/twice.md:3", reason: "<the parser's reason>" }),
        missing({ at: "docs/rooted.md:5", written: "/gone.md" })
      ])
    })
  )

  it.effect(
    "prints a document git lists that cannot be read, refuses nothing for it, and holds the rest",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const report = yield* checked({
        tree: whole,
        then: Effect.gen(function* () {
          const repo = yield* Repo
          const fs = yield* FileSystem.FileSystem
          yield* fs.symlink("nowhere.md", repo.join(repo.root, "docs/dangling.md"))
        })
      })
      expect(report.failed).toBe(false)
      const lines = printed(report)
      // The reason is the file system's words, not ours: that one is there is what is checked.
      expect(A.map(lines, Str.replace(/(not checked: ).+$/, "$1<the reason>"))).toEqual([
        "out: docs:check  docs/dangling.md could not be read, so its frontmatter and links were not checked: <the reason>",
        "out: docs:check OK  the frontmatter of 2 documents is a YAML mapping or absent, and their 1 links into the repository each name a path that is there"
      ])
    })
  )

  it.effect(
    "refuses what docs graph lists, while docs graph still fails nothing",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError> {
      const tree = { ...whole, "docs/bad.md": "---\n- a\n---\n\n[gone](gone.md)\n" }
      const graph = yield* inTree(
        tree,
        Effect.gen(function* () {
          yield* onMain()
          const corpus = yield* Layer.build(CorpusLive)
          return yield* docsGraph().pipe(Effect.map(render(GraphFinding.graphSentence)), Effect.provideContext(corpus))
        })
      )
      const check = yield* checked({ tree, then: Effect.void })
      expect(graph.failed).toBe(false)
      expect(check.failed).toBe(true)
      expect(A.drop(printed(graph), 1)).toEqual([
        "out:   frontmatter is no YAML mapping  docs/bad.md:2  not a mapping: YAML reads it as a list",
        "out:   link to a path where nothing is  docs/bad.md:5  gone.md"
      ])
      expect(said(check)).toEqual([
        noMapping({ at: "docs/bad.md:2", reason: "not a mapping: YAML reads it as a list" }),
        missing({ at: "docs/bad.md:5", written: "gone.md" })
      ])
    })
  )
})

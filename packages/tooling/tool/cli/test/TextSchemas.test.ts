/**
 * The CLI's text codecs of schema-and-unions step 7: a tool's lines and NUL-ended entries, one trimmed line, a quoted
 * line collapsed, a path taken apart, JSON with comments, a file's frontmatter and a row of a Markdown table, each
 * read as the hand code it replaces read it.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as TestSchema from "effect/testing/TestSchema"

import {
  CollapsedLine,
  Frontmatter,
  JsoncText,
  MarkdownTableRow,
  NulEntries,
  RepoPath,
  RepoPathParts,
  ToolLine,
  ToolLines,
  collapsedLine,
  readEntries,
  readLine,
  readLines
} from "../src/Text.schema.ts"

describe("a tool's answer", () => {
  it.effect(
    "reads NUL-ended entries and lines without the empty ones, and writes each entry ended again",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const nul = new TestSchema.Asserts(NulEntries)
      yield* nul.decoding().succeedEffect("a.ts\0b c.ts\0\0", ["a.ts", "b c.ts"])
      yield* nul.decoding().succeedEffect("", [])
      yield* nul.encoding().succeedEffect(["a.ts", "b c.ts"], "a.ts\0b c.ts\0")
      const lines = new TestSchema.Asserts(ToolLines)
      yield* lines.decoding().succeedEffect("abc1 one\n\nabc2 two\n", ["abc1 one", "abc2 two"])
      yield* lines.encoding().succeedEffect(["abc1 one", "abc2 two"], "abc1 one\nabc2 two\n")
      const line = new TestSchema.Asserts(ToolLine)
      yield* line.decoding().succeedEffect("  4ccc5d54\n", "4ccc5d54")
      yield* line.encoding().succeedEffect("4ccc5d54", "4ccc5d54")
    })
  )

  it("generates only valid values", () => {
    new TestSchema.Asserts(NulEntries).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ToolLines).arbitrary().verifyGeneration()
    new TestSchema.Asserts(ToolLine).arbitrary().verifyGeneration()
    new TestSchema.Asserts(CollapsedLine).arbitrary().verifyGeneration()
  })
})

describe("a tool's answer, read in a command", () => {
  it.effect(
    "reads the entries, the lines and one line as the hand splits and trims did",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const entries = yield* readEntries("a.ts\0b c.ts\0\0")
      const none = yield* readEntries("")
      const lines = yield* readLines("abc1 one\n\nabc2 two\n")
      const line = yield* readLine("  4ccc5d54\n")
      const blank = yield* readLine("\n")
      expect(entries).toEqual(["a.ts", "b c.ts"])
      expect(none).toEqual([])
      expect(lines).toEqual(["abc1 one", "abc2 two"])
      expect(line).toBe("4ccc5d54")
      expect(blank).toBe("")
    })
  )
})

describe("a quoted line", () => {
  it.effect(
    "is one line, each run of white space one space",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(CollapsedLine)
      yield* asserts.decoding().succeedEffect("  x.kind\n   === \t'open'  ", "x.kind === 'open'")
      yield* asserts.encoding().succeedEffect("x.kind === 'open'", "x.kind === 'open'")
    })
  )

  it.effect(
    "decodes exactly what collapsedLine returns, so the codec and the laws that call the rule cannot drift",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const texts = ["", " ", "a", "  a\n  b ", "\t(x:\r\n number)\u00a0=>\u2003y\n", "one  two\n\nthree", "\n\n"]
      for (const text of texts) {
        const decoded = yield* S.decodeEffect(CollapsedLine)(text)
        expect(decoded).toBe(collapsedLine(text))
      }
    })
  )
})

describe("a repository path", () => {
  it("generates valid path parts", () => {
    new TestSchema.Asserts(RepoPath).arbitrary().verifyGeneration()
  })

  it.effect(
    "reads its folder, name, stem, ending, extension and whether it is a test, and writes the path back",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(RepoPath)
      const decoding = asserts.decoding()
      const view = RepoPathParts.make({
        path: "packages/catalog/web/src/Thing.view.tsx",
        folder: "packages/catalog/web/src",
        name: "Thing.view.tsx",
        stem: "Thing",
        ending: O.some("view"),
        extension: O.some("tsx"),
        test: false
      })
      yield* decoding.succeedEffect("packages/catalog/web/src/Thing.view.tsx", view)
      yield* decoding.succeedEffect(
        "packages/x/test/a.test.ts",
        RepoPathParts.make({
          path: "packages/x/test/a.test.ts",
          folder: "packages/x/test",
          name: "a.test.ts",
          stem: "a",
          ending: O.some("test"),
          extension: O.some("ts"),
          test: true
        })
      )
      yield* decoding.succeedEffect(
        "src/bin.main.mjs",
        RepoPathParts.make({
          path: "src/bin.main.mjs",
          folder: "src",
          name: "bin.main.mjs",
          stem: "bin.main",
          ending: O.none(),
          extension: O.some("mjs"),
          test: false
        })
      )
      yield* decoding.succeedEffect(
        "README.md",
        RepoPathParts.make({
          path: "README.md",
          folder: "",
          name: "README.md",
          stem: "README.md",
          ending: O.none(),
          extension: O.none(),
          test: false
        })
      )
      yield* asserts.encoding().succeedEffect(view, "packages/catalog/web/src/Thing.view.tsx")
    })
  )
})

describe("JSON with comments", () => {
  it.effect(
    "reads comments and trailing commas away, and keeps a comma or a slash inside a string",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(JsoncText)
      yield* asserts
        .decoding()
        .succeedEffect('{\n  // a note\n  "a": "x,}", /* b */ "b": ["//c",],\n}\n', { a: "x,}", b: ["//c"] })
      yield* asserts.decoding().failEffect("{ a: 1 }", "Expected a valid JSON string")
    })
  )
})

describe("frontmatter", () => {
  it.effect(
    "reads each field, unquoted, the first of a name kept and an empty one dropped, and writes the block in quotes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(Frontmatter)
      const text =
        '---\ntype: Decision\ntitle: "A \\"quoted\\" title"\nstate: answered\nstate: open\nnote:\n---\n\n# Body\n'
      yield* asserts.decoding().succeedEffect(text, { type: "Decision", title: 'A "quoted" title', state: "answered" })
      yield* asserts.decoding().succeedEffect("# No frontmatter\n", {})
      // A block never closed by `---` is no frontmatter: its body is not read as fields.
      yield* asserts.decoding().succeedEffect("---\ntype: Decision\n\nBody\nstate: answered\n", {})
      yield* asserts
        .encoding()
        .succeedEffect(
          { type: "Decision", title: 'A "q" \\ t' },
          '---\ntype: "Decision"\ntitle: "A \\"q\\" \\\\ t"\n---\n'
        )
    })
  )
})

describe("a Markdown table's row", () => {
  it.effect(
    "reads its cells trimmed, a \\| kept in its cell, and refuses a line that is no row",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(MarkdownTableRow)
      yield* asserts.decoding().succeedEffect("| 8 | a \\| b |  done  |", ["8", "a \\| b", "done"])
      yield* asserts.decoding().succeedEffect("  | open", ["open"])
      yield* asserts.decoding().failEffect("not a row", "Expected a row of a Markdown table, which starts with |")
      yield* asserts.encoding().succeedEffect(["8", "done"], "| 8 | done |")
    })
  )
})

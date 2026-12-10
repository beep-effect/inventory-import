import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { GitHubHeadingDepth, GitHubListOptions, GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
import { Markdown } from "@beep/markdown/Markdown"
import { throwInTest } from "@beep/test-throw"

import { deliberatelyInvalid } from "./support/deliberatelyInvalid.ts"

class DateRow extends S.Opaque<DateRow, { readonly brand: unique symbol }>()(S.Struct({ at: S.DateTimeUtc })) {}

const assertSingleLinkText: {
  (expectedText: string): (rendered: string) => void
  (rendered: string, expectedText: string): void
} = dual(2, (rendered: string, expectedText: string): void => {
  const root = Result.getOrThrow(Markdown.parseResult(rendered))
  assert.lengthOf(root.children, 1)
  const paragraph = root.children[0]
  if (paragraph?.type !== "paragraph") return assert.fail("expected a paragraph")
  assert.lengthOf(paragraph.children, 1)
  const link = paragraph.children[0]
  if (link?.type !== "link") return assert.fail("expected one complete link")
  assert.strictEqual(link.url, "https://example.test")
  assert.lengthOf(link.children, 1)
  const text = link.children[0]
  if (text?.type !== "text") return assert.fail("expected a text label")
  assert.strictEqual(text.value, expectedText)
})

const assertOneItemList: {
  (ordered: boolean): (rendered: string) => void
  (rendered: string, ordered: boolean): void
} = dual(2, (rendered: string, ordered: boolean): void => {
  const root = Result.getOrThrow(Markdown.parseResult(rendered))
  assert.lengthOf(root.children, 1)
  const list = root.children[0]
  if (list?.type !== "list") return assert.fail("expected a list")
  assert.strictEqual(list.ordered, ordered)
  assert.lengthOf(list.children, 1)
  const item = O.getOrThrow(A.head(list.children))
  assert.lengthOf(item.children, 1)
})

describe("GitHubMarkdown", () => {
  it("heading and list schemas preserve literal depths and exact optional options", () => {
    for (const depth of [1, 2, 3, 4, 5, 6]) assertTrue(GitHubHeadingDepth.is(depth))
    for (const depth of [0, 7, 1.5, "2"]) assertFalse(GitHubHeadingDepth.is(depth))
    for (const options of [{}, { ordered: false }, { ordered: true }]) {
      const input: GitHubListOptions.Encoded = options
      const decoded = Result.getOrThrow(GitHubListOptions.decodeResult(input))
      assert.deepStrictEqual<GitHubListOptions.Encoded>(decoded, input)
      assert.deepStrictEqual(Result.getOrThrow(GitHubListOptions.encodeResult(decoded)), input)
    }
    assertFalse(GitHubListOptions.is({ ordered: "true" }))
    assertFalse(GitHubListOptions.is({ ordered: undefined }))
  })

  describe("table — escaping is the safety argument", () => {
    it("CR, CRLF and LF in headers and cells preserve one data row", () => {
      for (const ending of ["\r", "\r\n", "\n"]) {
        const rendered = GitHubMarkdown.table([`first${ending}header`, "second"], [[`left${ending}right`, "ok"]])
        assert.strictEqual(rendered, "| first<br>header | second |\n| --- | --- |\n| left<br>right | ok |")
        const table = Result.getOrThrow(Markdown.parseResult(rendered)).children[0]
        if (table?.type !== "table") return assert.fail("expected a table")
        assert.lengthOf(table.children, 2)
        for (const row of table.children) assert.lengthOf(row.children, 2)
      }
    })

    it("a cell carrying `>=1 || <2` must not shift columns", () => {
      assert.strictEqual(
        GitHubMarkdown.table(["Check", "Outcome"], [[">=1 || <2", "ok"]]),
        "| Check | Outcome |\n| --- | --- |\n| >=1 \\|\\| <2 | ok |",
        'joining cells with " | " let a semver range add two phantom columns'
      )
    })

    it("cells are pre-rendered markdown and pass through verbatim", () => {
      const out = GitHubMarkdown.table(["Check"], [["[build](https://example.dev) **bold**"]])
      assert.include(out, "[build](https://example.dev) **bold**")
    })

    it("a short row pads to the header width instead of shifting", () => {
      assert.strictEqual(
        GitHubMarkdown.table(["A", "B", "C"], [["only"]]),
        "| A | B | C |\n| --- | --- | --- |\n| only |  |  |"
      )
    })

    it("a cell carrying a newline stays one row — line breaks become <br>", () => {
      assert.strictEqual(
        GitHubMarkdown.table(["Check", "Log"], [["build", "line one\nline two"]]),
        "| Check | Log |\n| --- | --- |\n| build | line one<br>line two |",
        "like an unescaped pipe, a raw newline in a cell would end the row"
      )
    })
  })

  describe("code", () => {
    it("inline code containing a backtick widens the delimiter", () => {
      assert.strictEqual(GitHubMarkdown.code("a ` b"), "``a ` b``")
    })

    it("a code block whose content contains a fence lengthens the fence", () => {
      assert.strictEqual(GitHubMarkdown.codeBlock("a\n```\nb", { language: "ts" }), "````ts\na\n```\nb\n````")
    })

    it("a code block without a language carries a bare fence", () => {
      assert.strictEqual(GitHubMarkdown.codeBlock("plain"), "```\nplain\n```")
    })
  })

  describe("link", () => {
    it("lone, odd and even trailing backslash runs stay inside one link", () => {
      for (const [label, escaped, visible] of [
        ["\\", "\\\\", "\\"],
        ["abc\\", "abc\\\\", "abc\\"],
        ["abc\\\\\\", "abc\\\\\\\\", "abc\\\\"],
        ["abc\\\\", "abc\\\\", "abc\\"],
        ["abc\\\\\\\\", "abc\\\\\\\\", "abc\\\\"]
      ] as const) {
        const rendered = GitHubMarkdown.link(label, "https://example.test")
        assert.strictEqual(rendered, `[${escaped}](https://example.test)`)
        assertSingleLinkText(rendered, visible)
      }
    })

    it("an unmatched opening or closing bracket stays inside one complete link label", () => {
      for (const label of ["left]right", "left[right", "[left]right]", "[left[right]", "😀left]right"]) {
        assertSingleLinkText(GitHubMarkdown.link(label, "https://example.test"), label)
      }
    })

    it("bracket escaping preserves emphasis, inline code, balanced brackets and existing escapes", () => {
      const label = "**bold** *em* `left[right` [balanced] \\[escaped\\] left]right"
      const rendered = GitHubMarkdown.link(label, "https://example.test")
      assert.strictEqual(
        rendered,
        "[**bold** *em* `left[right` [balanced] \\[escaped\\] left\\]right](https://example.test)"
      )
      const paragraph = Result.getOrThrow(Markdown.parseResult(rendered)).children[0]
      if (paragraph?.type !== "paragraph") return assert.fail("expected a paragraph")
      assert.lengthOf(paragraph.children, 1)
      const link = paragraph.children[0]
      if (link?.type !== "link") return assert.fail("expected one link")
      assert.deepStrictEqual(
        A.map(link.children, (child) => child.type),
        ["strong", "text", "emphasis", "text", "inlineCode", "text"]
      )
      const code = link.children[4]
      if (code?.type !== "inlineCode") return assert.fail("expected inline code")
      assert.strictEqual(code.value, "left[right")
      const tail = link.children[5]
      if (tail?.type !== "text") return assert.fail("expected trailing text")
      assert.strictEqual(tail.value, " [balanced] [escaped] left]right")
    })

    it("a url the destination cannot carry raw is angle-bracketed", () => {
      assert.strictEqual(
        GitHubMarkdown.link("the check", "https://x.dev/a b(c)"),
        "[the check](<https://x.dev/a b(c)>)"
      )
    })

    it("an ordinary url stays bare", () => {
      assert.strictEqual(GitHubMarkdown.link("npm", "https://www.npmjs.com/"), "[npm](https://www.npmjs.com/)")
    })
  })

  describe("heading", () => {
    it("LF, bare CR and CRLF remain inline inside one heading", () => {
      for (const ending of ["\n", "\r", "\r\n"]) {
        const rendered = GitHubMarkdown.heading(`a${ending}b`)
        assert.strictEqual(rendered, "## a<br>b")
        const root = Result.getOrThrow(Markdown.parseResult(rendered))
        assert.lengthOf(root.children, 1)
        const heading = root.children[0]
        if (heading?.type !== "heading") return assert.fail("expected one heading")
        assert.strictEqual(heading.depth, 2)
        assert.deepStrictEqual(
          A.map(heading.children, (child) => child.type),
          ["text", "html", "text"]
        )
      }
    })

    it("defaults to level 2", () => {
      assert.strictEqual(GitHubMarkdown.heading("Release Validation"), "## Release Validation")
    })

    it("renders the requested depth", () => {
      assert.strictEqual(GitHubMarkdown.heading("Details", 3), "### Details")
    })
  })

  describe("list", () => {
    it.each([
      { ending: "\r", ordered: false, expected: "- a\n  b" },
      { ending: "\r", ordered: true, expected: "1. a\n   b" },
      { ending: "\r\n", ordered: false, expected: "- a\n  b" },
      { ending: "\r\n", ordered: true, expected: "1. a\n   b" }
    ])(
      "bare CR and CRLF continuations stay in one list item ($ending, ordered $ordered)",
      ({ ending, ordered, expected }) => {
        const rendered = GitHubMarkdown.list([`a${ending}b`], { ordered })
        assert.strictEqual(rendered, expected)
        assertOneItemList(rendered, ordered)
      }
    )

    it("renders bullets, and a multi-line item stays inside its bullet", () => {
      assert.strictEqual(
        GitHubMarkdown.list(["first **bold**", "second line1\nline2"]),
        "- first **bold**\n- second line1\n  line2"
      )
    })

    it("renders ordered items", () => {
      assert.strictEqual(GitHubMarkdown.list(["one", "two"], { ordered: true }), "1. one\n2. two")
    })
  })

  describe("details", () => {
    it("wraps the body in blank lines so GitHub renders the markdown inside", () => {
      assert.strictEqual(
        GitHubMarkdown.details("<strong>logs</strong>", "| A |\n| --- |\n| x |"),
        "<details>\n<summary><strong>logs</strong></summary>\n\n| A |\n| --- |\n| x |\n\n</details>"
      )
    })
  })

  describe("raw", () => {
    it("is the identity, by name", () => {
      const rendered = "already **markdown** with a [link](url)"
      assert.strictEqual(GitHubMarkdown.raw(rendered), rendered)
    })
  })

  describe("tableFor — the schema is the single authority for the table's shape", () => {
    it("bare CR in schema-derived headers and values preserves one data row", () => {
      const rendered = GitHubMarkdown.tableFor(
        S.Struct({ detail: S.String.annotate({ title: "first\rheader" }), outcome: S.String })
      ).render([{ detail: "left\rright", outcome: "ok" }])
      assert.strictEqual(rendered, "| first<br>header | outcome |\n| --- | --- |\n| left<br>right | ok |")
      const table = Result.getOrThrow(Markdown.parseResult(rendered)).children[0]
      if (table?.type !== "table") return assert.fail("expected a table")
      assert.lengthOf(table.children, 2)
      for (const row of table.children) assert.lengthOf(row.children, 2)
    })

    it("headers come from title annotations, falling back to the field name", () => {
      assert.strictEqual(
        GitHubMarkdown.tableFor(
          S.Struct({
            name: S.String.annotate({ title: "Check" }),
            detail: S.String
          })
        ).render([{ name: "build", detail: "clean" }]),
        "| Check | detail |\n| --- | --- |\n| build | clean |"
      )
    })

    it("a per-column header override beats the annotation", () => {
      assert.strictEqual(
        GitHubMarkdown.tableFor(S.Struct({ name: S.String.annotate({ title: "Check" }) }), {
          columns: { name: { header: "Step" } }
        }).render([{ name: "build" }]),
        "| Step |\n| --- |\n| build |"
      )
    })

    it("column order is field declaration order, not row-object key order", () => {
      const out = GitHubMarkdown.tableFor(
        S.Struct({
          first: S.String,
          second: S.String,
          third: S.String
        })
      ).render([{ third: "3", first: "1", second: "2" }])
      assert.strictEqual(
        out,
        "| first | second | third |\n| --- | --- | --- |\n| 1 | 2 | 3 |",
        "the row spells its keys in another order, and a typed row still cannot transpose columns"
      )
    })

    it("a typed field projects through its own codec", () => {
      assert.strictEqual(
        GitHubMarkdown.tableFor(
          S.Struct({
            name: S.String,
            at: S.DateTimeUtcFromString.annotate({ title: "When" }),
            outcome: S.Literals(["Passed", "Failed"])
          })
        ).render([{ name: "build", at: DateTime.makeUnsafe("2026-07-26T12:30:00Z"), outcome: "Passed" }]),
        "| name | When | outcome |\n| --- | --- | --- |\n| build | 2026-07-26T12:30:00.000Z | Passed |"
      )
    })

    it("a field whose encoded side is not a string renders through its required formatter", () => {
      const table = GitHubMarkdown.tableFor(DateRow, {
        columns: { at: { format: (value) => DateTime.formatIso(value) } }
      })
      assert.strictEqual(
        table.render([DateRow.make({ at: DateTime.makeUnsafe("2026-07-26T12:30:00Z") })]),
        "| at |\n| --- |\n| 2026-07-26T12:30:00.000Z |",
        "v4's Schema.DateTimeUtc encodes to DateTime.Utc itself, so there is no string projection to borrow"
      )

      // @ts-expect-error -- a non-string-encoded field makes options required.
      GitHubMarkdown.tableFor(DateRow)
      // @ts-expect-error -- and its column entry cannot omit format.
      GitHubMarkdown.tableFor(DateRow, { columns: { at: { header: "When" } } })
    })

    it("escaping is inherited from table — a cell carrying pipes cannot shift columns", () => {
      assert.strictEqual(
        GitHubMarkdown.tableFor(S.Struct({ range: S.String, outcome: S.String })).render([
          { range: ">=1 || <2", outcome: "ok" }
        ]),
        "| range | outcome |\n| --- | --- |\n| >=1 \\|\\| <2 | ok |"
      )
    })

    it("an absent optional field renders as an empty cell", () => {
      assert.strictEqual(
        GitHubMarkdown.tableFor(S.Struct({ name: S.String, note: S.optionalKey(S.String) })).render([
          { name: "build" },
          { name: "test", note: "flaky" }
        ]),
        "| name | note |\n| --- | --- |\n| build |  |\n| test | flaky |"
      )
    })

    it("re-rendering from current state is just calling render again", () => {
      const table = GitHubMarkdown.tableFor(S.Struct({ name: S.String, outcome: S.Literals(["Queued", "Passed"]) }))
      const initialRows = [{ name: "build", outcome: "Queued" as const }]
      const before = table.render(initialRows)
      assert.strictEqual(before, "| name | outcome |\n| --- | --- |\n| build | Queued |")
      const nextRows = [
        { name: "build", outcome: "Passed" as const },
        { name: "test", outcome: "Queued" as const }
      ]
      assert.strictEqual(
        table.render(nextRows),
        "| name | outcome |\n| --- | --- |\n| build | Passed |\n| test | Queued |"
      )
      assert.strictEqual(
        table.render([{ name: "build", outcome: "Queued" }]),
        before,
        "identical rows are byte-identical output: the renderer holds no state"
      )
    })
  })

  describe("a render cannot fail — the reason consumers need not Effect.try-wrap", () => {
    it("nesting the writer's own output 1000 deep does not deepen the tree", () => {
      let nested = "leaf"
      for (let index = 0; index < 1000; index += 1) {
        nested = GitHubMarkdown.list([nested])
      }
      assert.include(
        nested,
        "leaf",
        "the serializer's only failure is its 256 depth cap, and every member wraps pre-rendered markdown in one passthrough node, so this tree stays three levels deep"
      )
    })

    it("a deeply nested fragment from elsewhere is one passthrough node, not a tree", () => {
      const deep = `${Str.repeat(500)("> ")}quoted`
      const out = GitHubMarkdown.table(["Note"], [[deep]])
      assert.include(out, "quoted", "markup that would nest 500 deep if parsed passes through unparsed")
    })

    it("every serializing member survives input that is pathological for its own construct", () => {
      const hostile = `${Str.repeat(300)("`")}\n\`\`\`\n| a | b |\n`
      assert.isString(
        GitHubMarkdown.codeBlock(hostile, { language: "text" }),
        "fences, pipes, newlines, backticks and URL parens at size never reach the serializer's failure arm"
      )
      assert.isString(GitHubMarkdown.code(hostile))
      assert.isString(GitHubMarkdown.table(["A"], [[hostile]]))
      assert.isString(GitHubMarkdown.list([hostile]))
      assert.isString(GitHubMarkdown.link(hostile, "https://example.dev/a(b) c"))
    })

    it("the one reachable throw is the CODEC, and only for a value smuggled past the types", () => {
      const table = GitHubMarkdown.tableFor(S.Struct({ name: S.String }))
      assert.include(table.render([{ name: "build" }]), "| build |", "a well-typed row is total")
      const attempt = Result.try(() => table.render([deliberatelyInvalid<{ readonly name: string }>({ name: 7 })]))
      Result.match(attempt, {
        onSuccess: () => assert.fail("expected a SchemaError, not a successful render"),
        onFailure: (caught) => {
          assertTrue(
            S.isSchemaError(caught),
            "the cell goes through the schema encoder, so a value cast past the types throws SchemaError"
          )
        }
      })
    })

    it("a user-supplied format function is the other way a render can throw", () => {
      const table = GitHubMarkdown.tableFor(S.Struct({ count: S.Finite }), {
        columns: {
          count: {
            format: (value) => {
              if (value === 0) return throwInTest(new RangeError("nope"))
              return String(value)
            }
          }
        }
      })
      assert.include(table.render([{ count: 3 }]), "| 3 |")
      assert.throws(
        () => table.render([{ count: 0 }]),
        RangeError,
        undefined,
        "format bypasses the codec, so its totality is the caller's to guarantee"
      )
    })
  })
})

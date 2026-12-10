import { assert, describe, it } from "@effect/vitest"
import { assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { Markdown } from "@beep/markdown/Markdown"
import { UnknownValue } from "@beep/schema/Wire"

import { loadSpecExamples } from "./support/corpus.ts"
import { fcRuns } from "./support/fcRuns.ts"
import { renderHtml } from "./support/htmlWriter.ts"
import { normalizeHtml } from "./support/normalizeHtml.ts"
import { renderOracleHtml } from "./support/oracle.ts"

const renderOurs = (markdown: string): O.Option<string> =>
  Result.match(Markdown.parseResult(markdown, { dialect: "commonmark" }), {
    onFailure: () => O.none(),
    onSuccess: (root) => O.some(normalizeHtml(renderHtml(root)))
  })

const correctOracleDefect = (html: string): string => Str.replaceAll("<p></p>", "")(html)

const markdownish = Arbitrary.schema(
  S.Array(
    S.Union([
      // literal-case: CommonMark, GFM, and mdast specification spellings
      S.Literals([
        "# heading",
        "## heading",
        "###### heading",
        "setext",
        "=======",
        "-------",
        "***",
        "- item",
        "- item",
        "1. item",
        "7) item",
        "> quote",
        ">> deep",
        "    indented code",
        "```js",
        "```",
        "~~~",
        "<div>",
        "</div>",
        "<!-- comment -->",
        '[ref]: /url "title"',
        "[a]: /a",
        "",
        "    ",
        "\ttab"
      ]),
      // literal-case: CommonMark, GFM, and mdast specification spellings
      S.Literals([
        "*em* and **strong**",
        "_em_ and __strong__",
        "***both***",
        "a*b*c",
        "a_b_c",
        "`code span`",
        "``code ` span``",
        "[link](/url)",
        '[link](/url "title")',
        '![img](/src "alt")',
        "[ref][a]",
        "[a][]",
        "[a]",
        "<https://example.com>",
        "<user@example.com>",
        "<span>raw</span>",
        "line with two spaces  ",
        "backslash break\\",
        "&amp; &#35; &nbsp;",
        "\\*escaped\\*",
        "text with <angle> & ampersand",
        "unmatched [ bracket",
        "unmatched ] bracket",
        "*unclosed emphasis",
        "a > b < c"
      ]),
      S.String.check(S.isMaxLength(12))
    ])
  ).check(S.isMaxLength(12))
).pipe(Arbitrary.map((lines) => `${A.join(lines, "\n")}\n`))

const emphasisish = Arbitrary.schema(
  S.Array(
    // literal-case: CommonMark, GFM, and mdast specification spellings
    S.Literals([
      "*",
      "**",
      "***",
      "_",
      "__",
      "___",
      "a",
      "foo",
      " ",
      "!",
      ".",
      "[",
      "]",
      "(",
      ")",
      "`",
      "\\",
      "*a*",
      "_a_",
      "**a**",
      "[x](/u)",
      "&amp;",
      "\n"
    ])
  ).check(S.isMaxLength(24))
).pipe(Arbitrary.map((fragments) => `${A.join(fragments, "")}\n`))

const blockish = Arbitrary.schema(
  S.Array(
    S.Tuple([
      // literal-case: CommonMark, GFM, and mdast specification spellings
      S.Literals([
        "",
        "> ",
        ">",
        "- ",
        "* ",
        "1. ",
        "2) ",
        "  ",
        "   ",
        "    ",
        "\t",
        "> - ",
        "- > ",
        "  - ",
        "    - "
      ]),
      // literal-case: CommonMark, GFM, and mdast specification spellings
      S.Literals(["a", "b c", "", "*x*", "```", "~~~", "# h", "---", "<div>", "</div>", "[a]: /b", "<!-- c -->"])
    ])
  ).check(S.isMaxLength(16))
).pipe(
  Arbitrary.map(
    (lines) =>
      `${A.join(
        A.map(lines, ([prefix, leaf]) => prefix + leaf),
        "\n"
      )}\n`
  )
)

const agreesWithOracle = (markdown: string): boolean => {
  O.match(renderOurs(markdown), {
    onNone: () => undefined,
    onSome: (ours) => {
      const oracle = correctOracleDefect(normalizeHtml(renderOracleHtml(markdown)))
      assert.strictEqual(
        ours,
        oracle,
        `disagreement on input:\n${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(markdown), identity)}`
      )
    }
  })
  return true
}

describe("differential oracle: commonmark.js 0.31.2", () => {
  it("agrees with the reference implementation on every spec corpus input", () => {
    const examples = loadSpecExamples()
    assert.strictEqual(examples.length, 652, "a corpus that failed to load must fail this test, not pass it vacuously")
    const disagreements: Array<{
      readonly example: number
      readonly markdown: string
      readonly ours: string
      readonly oracle: string
    }> = []
    for (const example of examples) {
      const ours = renderOurs(example.markdown)
      const oracle = correctOracleDefect(normalizeHtml(renderOracleHtml(example.markdown)))
      O.match(ours, {
        onNone: () => {
          disagreements.push({
            example: example.example,
            markdown: example.markdown,
            ours: "<guard trip>",
            oracle
          })
        },
        onSome: (html) => {
          if (html !== oracle) {
            disagreements.push({
              example: example.example,
              markdown: example.markdown,
              ours: html,
              oracle
            })
          }
        }
      })
    }
    assert.deepStrictEqual(
      A.map(disagreements, (d) => d.example),
      [],
      `differential disagreement on ${disagreements.length} corpus example(s): ${Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(A.take(disagreements, 3)), identity)}`
    )
  })

  it.prop(
    "agrees with the reference implementation on generated markdown of up to 12 lines, multi-line constructs included",
    [markdownish],
    ([markdown]) => agreesWithOracle(markdown),
    { arbitrary: { runs: 250, size: 12 } }
  )

  it.prop(
    "agrees with the reference implementation on emphasis-dense inline text",
    [emphasisish],
    ([markdown]) => agreesWithOracle(markdown),
    { arbitrary: { ...fcRuns(2000), seed: 0x656d70, size: 24 } }
  )

  it.prop(
    "agrees with the reference implementation on container-dense block structure",
    [blockish],
    ([markdown]) => agreesWithOracle(markdown),
    { arbitrary: { ...fcRuns(2000), seed: 0x626c6b, size: 16 } }
  )

  it("oracle defect tripwire: the empty-paragraph divergence still exists and is still ours-correct", () => {
    const source = "[a]: /a\n---\n"
    assert.include(
      normalizeHtml(renderOracleHtml(source)),
      "<p></p>",
      "if commonmark.js stops emitting the spurious paragraph, delete correctOracleDefect and this tripwire"
    )

    const result = Markdown.parseResult(source)
    const root = Result.getOrThrow(result)
    assert.deepStrictEqual(
      A.map(root.children, (child) => child.type),
      ["definition", "thematicBreak"]
    )
    assertSome(renderOurs(source), "<hr>")

    assertSome(renderOurs(source), correctOracleDefect(normalizeHtml(renderOracleHtml(source))))
  })
})

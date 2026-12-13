import { assert, describe, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { GitHubMarkdown } from "@beep/github-reporting/GitHubMarkdown"
import type { MarkdownParseError, MarkdownStringifyError } from "@beep/markdown/Markdown"
import { Markdown } from "@beep/markdown/Markdown"

import { fcRuns } from "./support/fcRuns.ts"

const runs = { arbitrary: fcRuns(100) }
const Word = S.String.check(S.isPattern(/^[a-z]{1,20}$/u))

const withoutSourcePositions = (value: unknown): unknown => {
  if (A.isArray(value)) return A.map(value, withoutSourcePositions)
  if (P.isObject(value)) {
    return R.fromEntries(
      A.map(
        A.filter(R.toEntries(value), ([key]) => key !== "position"),
        ([key, child]) => [key, withoutSourcePositions(child)]
      )
    )
  }
  return value
}

const fidelity = Effect.fnUntraced(function* (
  text: string
): Effect.fn.Return<void, MarkdownParseError | MarkdownStringifyError> {
  const parsed = yield* Markdown.parse(text)
  const formatted = yield* Markdown.stringify(parsed)
  const reparsed = yield* Markdown.parse(formatted)
  assert.deepStrictEqual(withoutSourcePositions(reparsed), withoutSourcePositions(parsed))
  const second = yield* Markdown.stringify(reparsed)
  assert.strictEqual(second, formatted)
})

describe("GitHubMarkdown formatter properties", () => {
  const formatters = [
    ["heading", (text: string) => GitHubMarkdown.heading(text)],
    ["link", (text: string) => GitHubMarkdown.link(text, `https://example.test/${text}`)],
    ["code", (text: string) => GitHubMarkdown.code(text)],
    ["codeBlock", (text: string) => GitHubMarkdown.codeBlock(`${text}\n${text}`, { language: "ts" })],
    ["list", (text: string) => GitHubMarkdown.list([text, `**${text}**`])],
    ["ordered list", (text: string) => GitHubMarkdown.list([text, text], { ordered: true })],
    ["details", (text: string) => GitHubMarkdown.details(text, GitHubMarkdown.code(text))],
    ["raw", (text: string) => GitHubMarkdown.raw(`**${text}**\n`)],
    ["table", (text: string) => GitHubMarkdown.table(["value"], [[text]])],
    ["tableFor", (text: string) => GitHubMarkdown.tableFor(S.Struct({ value: S.String })).render([{ value: text }])]
  ] as const

  for (const [name, render] of formatters) {
    it.effect.prop(
      `${name}: parse/stringify/parse fidelity and canonical formatting idempotence`,
      [Arbitrary.schema(Word)],
      ([text]) => fidelity(render(text)),
      runs
    )
  }

  it.effect.prop(
    "raw formatting is itself idempotent and preserves arbitrary bytes",
    [Arbitrary.schema(S.String)],
    ([text]) =>
      Effect.sync(() => {
        const formatted = GitHubMarkdown.raw(text)
        assert.strictEqual(formatted, text)
        assert.strictEqual(GitHubMarkdown.raw(formatted), formatted)
      }),
    runs
  )

  it.effect.prop(
    "pipes and newlines in table cells preserve column count and inline content",
    [Arbitrary.schema(Word), Arbitrary.schema(Word)],
    Effect.fnUntraced(function* ([left, right]): Effect.fn.Return<void, MarkdownParseError | MarkdownStringifyError> {
      const value = `${left} || ${right}\nnext`
      const rendered = GitHubMarkdown.table(["range", "outcome"], [[value, "ok"]])
      assert.include(rendered, `${left} \\|\\| ${right}<br>next`)
      const parsed = yield* Markdown.parse(rendered)
      const table = parsed.children[0]
      assert.isDefined(table)
      if (table?.type !== "table") return assert.fail("expected a parsed table")
      assert.lengthOf(table.children, 2)
      for (const row of table.children) assert.lengthOf(row.children, 2)
      yield* fidelity(rendered)
      assert.strictEqual(
        GitHubMarkdown.tableFor(S.Struct({ range: S.String, outcome: S.String })).render([
          { range: value, outcome: "ok" }
        ]),
        rendered
      )
    }),
    runs
  )
})

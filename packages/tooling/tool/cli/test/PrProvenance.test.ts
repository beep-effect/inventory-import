import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import type { StampContext } from "../src/commands/Pr/Provenance.rules.ts"
/**
 * The footer's rules on their own: what a pull request shows (golden text), what a title becomes before it may be
 * shown, where the footer goes in a body and what is kept around it, the JSON twin read back, and how a stamp merges
 * the current session into the sessions already there.
 *
 * @packageDocumentation
 */
import { stampContext } from "../src/commands/Pr/Provenance.rules.ts"
import {
  findFooter,
  inlineText,
  merged,
  packetsOf,
  readTwin,
  renderFooter,
  spliceFooter,
  stamp,
  visibleLines,
  withoutFooter
} from "../src/commands/Pr/Provenance.rules.ts"
import { Footer, Session, SessionFacts, SessionHelper, Title, TitleText } from "../src/commands/Pr/Provenance.schema.ts"

const at = (seconds: number) => DateTime.makeUnsafe(seconds * 1000)

const facts = (fields: Partial<Parameters<typeof SessionFacts.make>[0]> = {}) =>
  SessionFacts.make({
    threadId: O.some("thread-1"),
    sessionId: O.some("session-1"),
    threadTitle: O.some("Session Title in PR Provenance Footer"),
    sessionName: O.some("Session Title in PR Provenance Footer"),
    harness: "ClaudeCode",
    entrypoint: O.some("t3-code"),
    model: O.some("claude-fable-5-2"),
    ...fields
  })

const context = (fields: Partial<StampContext> = {}): StampContext =>
  stampContext({
    pr: O.some(42),
    branch: O.some("quality/step-5-transitions"),
    workspace: O.some("inventory-import"),
    packets: O.some(packetsOf(["goals/quality/PLAN.md"])),
    facts: facts(),
    role: "Opened",
    titles: true,
    now: at(0),
    ...fields
  })

type FooterOfOptions = { readonly fields?: Partial<Parameters<typeof Footer.make>[0]> }

const footerOf: {
  (options: FooterOfOptions): (sessions: ReadonlyArray<Session>) => Footer
  (sessions: ReadonlyArray<Session>, options: FooterOfOptions): Footer
} = dual(2, (sessions: ReadonlyArray<Session>, { fields = {} }: FooterOfOptions): Footer =>
  Footer.make({
    pr: O.some(42),
    branch: O.some("quality/step-5-transitions"),
    workspace: O.some("inventory-import"),
    packets: packetsOf(["goals/quality/PLAN.md"]),
    sessions,
    ...fields
  })
)

const line: {
  (role: "Opened" | "Pushed", seconds: number): (fields: Partial<Parameters<typeof SessionFacts.make>[0]>) => Session
  (fields: Partial<Parameters<typeof SessionFacts.make>[0]>, role: "Opened" | "Pushed", seconds: number): Session
} = dual(
  3,
  (fields: Partial<Parameters<typeof SessionFacts.make>[0]>, role: "Opened" | "Pushed", seconds: number): Session =>
    Session.make(Struct.assign(facts(fields), { role, stampedAt: at(seconds) }))
)

describe("the visible footer", () => {
  it("one session whose T3 title and Claude name are the same: the name is not said twice", () => {
    expect(visibleLines(footerOf([line({}, "Pushed", 1)], {}))).toEqual([
      "## Provenance",
      "",
      "- Workspace: `inventory-import`",
      "- Branch: `quality/step-5-transitions`",
      "- Packets: `goals/quality`",
      "- Sessions (newest first):",
      "  - **Session Title in PR Provenance Footer**\\",
      "    T3 thread · `claude-code` (t3) · `claude-fable-5-2` · pushed"
    ])
  })

  it("two sessions, newest first; one whose Claude name differs from its T3 title says both", () => {
    const opener = line(
      {
        threadId: O.some("thread-0"),
        threadTitle: O.some("Quality step 5: transitions"),
        sessionName: O.some("quality-5"),
        model: O.some("claude-opus-5-5")
      },
      "Opened",
      0
    )
    expect(A.drop(visibleLines(footerOf([line({}, "Pushed", 1), opener], {})), 5)).toEqual([
      "- Sessions (newest first):",
      "  - **Session Title in PR Provenance Footer**\\",
      "    T3 thread · `claude-code` (t3) · `claude-fable-5-2` · pushed",
      "  - **Quality step 5: transitions**\\",
      '    T3 thread · Claude session "quality-5" · `claude-code` (t3) · `claude-opus-5-5` · opened'
    ])
  })

  it("no title at all reads untitled; a Codex name with no T3 thread is the title and says no thread", () => {
    const lines = visibleLines(
      footerOf(
        [
          line({ threadId: O.none(), threadTitle: O.none(), sessionName: O.none(), model: O.none() }, "Opened", 2),
          line(
            {
              threadId: O.none(),
              threadTitle: O.none(),
              sessionName: O.some("refactor"),
              harness: "Codex",
              entrypoint: O.some("codex-tui"),
              model: O.some("gpt-6.2-sol")
            },
            "Pushed",
            1
          )
        ],
        {}
      )
    )
    expect(A.drop(lines, 6)).toEqual([
      "  - **untitled**\\",
      "    `claude-code` (t3) · `unknown` · opened",
      "  - **refactor**\\",
      "    `codex` (tui) · `gpt-6.2-sol` · pushed"
    ])
  })

  it.effect(
    "shows the newest six sessions and counts the rest; the twin keeps all of them",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const sessions = A.makeBy(9, (index) =>
        line({ threadId: O.some(`thread-${index}`), threadTitle: O.some(`Session ${index}`) }, "Pushed", 9 - index)
      )
      const footer = footerOf(sessions, {})
      const items = A.filter(visibleLines(footer), Str.startsWith("  - "))
      expect(items).toEqual([...A.makeBy(6, (index) => `  - **Session ${index}**\\`), "  - and 3 more"])
      const rendered = yield* renderFooter(footer)
      assertSome(
        findFooter(rendered).pipe(
          O.flatMap(readTwin),
          O.map((read) => A.length(read.sessions))
        ),
        9
      )
    })
  )

  it("says no Packets line when the diff touches none", () => {
    const lines = visibleLines(footerOf([line({}, "Opened", 0)], { fields: { packets: [] } }))
    expect(A.some(lines, Str.startsWith("- Packets"))).toBe(false)
  })

  it.effect(
    "renders the whole footer: the rule, the markers on their own lines, the twin in a comment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const rendered = yield* renderFooter(footerOf([line({}, "Opened", 0)], {}))
      expect(Str.startsWith("---\n\n<!-- pr-provenance:start -->\n## Provenance\n")(rendered)).toBe(true)
      expect(Str.endsWith("\n  ]\n}\n-->\n<!-- pr-provenance:end -->\n")(rendered)).toBe(true)
      expect(Str.includes('\n\n<!-- pr-provenance\n{\n  "schemaVersion": 1,\n  "pr": 42,')(rendered)).toBe(true)
    })
  )
})

describe("a title, sanitised at the schema's edge", () => {
  it("is one line: a line break is a space and runs of space are one", () => {
    assertSome(Title.decodeUnknownOption("  Fix the\nimport\r\n\tstep  "), "Fix the import step")
  })

  it("drops control characters and bidirectional overrides; a title of nothing else does not decode", () => {
    assertSome(Title.decodeUnknownOption("a\u0007b‮c"), "abc")
    assertNone(Title.decodeUnknownOption("\u0000‮  \n"))
  })

  it("a title as published is what sanitising leaves: a run of spaces or another space is not one", () => {
    expect(TitleText.is("a b")).toBe(true)
    expect(TitleText.is("a  b")).toBe(false)
    expect(TitleText.is("a\u00a0b")).toBe(false)
    assertSome(Title.decodeUnknownOption("a\u00a0 b"), "a b")
  })

  it("is cut at 80 characters, the ellipsis counted, never inside an emoji", () => {
    const long = O.getOrThrow(Title.decodeUnknownOption(Str.repeat(200)("x")))
    expect(long).toBe(`${Str.repeat(79)("x")}…`)
    const family = "👨‍👩‍👧‍👦"
    const cut = O.getOrThrow(Title.decodeUnknownOption(Str.repeat(30)(family)))
    expect(Str.endsWith(`${family}…`)(cut)).toBe(true)
    expect(A.length(A.fromIterable(cut))).toBeLessThanOrEqual(80)
  })

  it("keeps an emoji whole when it fits", () => {
    assertSome(Title.decodeUnknownOption("Ship it 🚀"), "Ship it 🚀")
  })

  it("is escaped in the list: a backtick, `-->`, a script tag, a mention and a reference are inert", () => {
    expect(inlineText("Fix `x` --> <script>alert(1)</script> @bob #12 *b* [l](u)")).toBe(
      "Fix &#96;x&#96; --&gt; &lt;script&gt;alert(1)&lt;/script&gt; @<!-- -->bob #<!-- -->12 &#42;b&#42; &#91;l&#93;(u)"
    )
  })

  it.effect(
    "cannot close the twin's comment: `<`, `>` and `&` are unicode escapes inside it",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const rendered = yield* renderFooter(
        footerOf([line({ threadTitle: O.some("a --> b <!-- c & d") }, "Opened", 0)], {})
      )
      const twin = findFooter(rendered).pipe(
        O.flatMap((place) => place.twin),
        O.getOrThrow
      )
      expect(Str.includes("-->")(twin)).toBe(false)
      expect(Str.includes("a --\\u003e b \\u003c!-- c \\u0026 d")(twin)).toBe(true)
      assertSome(
        findFooter(rendered).pipe(
          O.flatMap(readTwin),
          O.flatMap((read) => O.flatMap(A.head(read.sessions), (s) => s.threadTitle))
        ),
        "a --> b <!-- c & d"
      )
    })
  )
})

const FOOTER = "---\n\n<!-- pr-provenance:start -->\nold\n<!-- pr-provenance:end -->\n"
const NEW = "---\n\n<!-- pr-provenance:start -->\nnew\n<!-- pr-provenance:end -->\n"

describe("splicing the footer into a body", () => {
  it("a body with no footer gets one after a blank line", () => {
    expect(spliceFooter("Summary\n\n", NEW)).toBe(`Summary\n\n${NEW}`)
    expect(spliceFooter("", NEW)).toBe(NEW)
  })

  it("comes after the attribution line", () => {
    const body = "Summary\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n"
    expect(spliceFooter(body, NEW)).toBe(
      `Summary\n\n🤖 Generated with [Claude Code](https://claude.com/claude-code)\n\n${NEW}`
    )
  })

  it("replaces an existing footer in place, the rule above it included", () => {
    expect(spliceFooter(`Summary\n\n${FOOTER}`, NEW)).toBe(`Summary\n\n${NEW}`)
  })

  it("keeps what another tool added after the end marker", () => {
    const tail = "\n<!-- This is an auto-generated comment: release notes by coderabbit.ai -->\nSummary by CodeRabbit\n"
    expect(spliceFooter(`Summary\n\n${FOOTER}${tail}`, NEW)).toBe(`Summary\n\n${NEW}${tail}`)
  })

  it("does not read a marker quoted inside a sentence or a code span", () => {
    const body = "The footer starts at `<!-- pr-provenance:start -->` and ends at `<!-- pr-provenance:end -->`."
    assertNone(findFooter(body))
    expect(spliceFooter(body, NEW)).toBe(`${body}\n\n${NEW}`)
  })

  it("reads a body GitHub handed back with CRLF line endings", () => {
    expect(spliceFooter(Str.replaceAll("\n", "\r\n")(`Summary\n\n${FOOTER}`), NEW)).toBe(`Summary\n\n${NEW}`)
  })

  it("takes a footer out, keeping the text after it", () => {
    expect(withoutFooter(`Summary\n\n${FOOTER}\nafter\n`)).toBe("Summary\n\nafter\n")
  })
})

describe("the JSON twin", () => {
  it.effect(
    "reads back the value it was rendered from",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const footer = footerOf(
        [line({}, "Pushed", 1), line({ threadId: O.some("t-0"), sessionId: O.none() }, "Opened", 0)],
        {}
      )
      const rendered = yield* renderFooter(footer)
      const read = findFooter(`Body\n\n${rendered}`).pipe(O.flatMap(readTwin), O.getOrThrow)
      expect(Footer.equivalence(read, footer)).toBe(true)
    })
  )

  it.effect(
    "a twin that does not decode reads as none, and the stamp starts from the current session alone",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const corrupt =
        "Body\n\n---\n\n<!-- pr-provenance:start -->\n## Provenance\n\n<!-- pr-provenance\n{ not json\n-->\n<!-- pr-provenance:end -->\n"
      findFooter(corrupt).pipe(O.flatMap(readTwin), assertNone)
      const stamped = yield* stamp({ live: corrupt, replacement: O.none(), context: context() })
      expect(stamped.twin).toBe("Unreadable")
      expect(A.length(stamped.footer.sessions)).toBe(1)
      expect(Str.startsWith("Body\n\n---\n\n<!-- pr-provenance:start -->")(stamped.body)).toBe(true)
      expect(A.length(A.fromIterable(Str.matchAll(/pr-provenance:start/g)(stamped.body)))).toBe(1)
    })
  )
})

describe("merging the current session", () => {
  it("the same thread stamped again keeps opened, refreshes its title and model, and keeps its place", () => {
    const before = footerOf([line({}, "Opened", 0)], {})
    const after = merged(
      O.some(before),
      context({
        role: "Pushed",
        now: at(9),
        facts: facts({ threadTitle: O.some("Renamed"), model: O.some("claude-opus-5-5") })
      })
    )
    expect(A.length(after.sessions)).toBe(1)
    const only = A.getUnsafe(after.sessions, 0)
    expect(only.role).toBe("Opened")
    assertSome(only.threadTitle, "Renamed")
    assertSome(only.model, "claude-opus-5-5")
    expect(DateTime.toEpochMillis(only.stampedAt)).toBe(9000)
  })

  it("a stamp that finds nothing new changes nothing, its time included", () => {
    const before = footerOf([line({}, "Pushed", 3), line({ threadId: O.some("t-0") }, "Opened", 0)], {})
    const after = merged(O.some(before), context({ role: "Pushed", now: at(99) }))
    expect(Footer.equivalence(after, before)).toBe(true)
  })

  it("a later stamp by the root keeps the helper, a new helper replaces it, and a lost title is kept", () => {
    const child = SessionHelper.make({ threadId: "t-child", title: O.some("The lane") })
    const untitled = SessionHelper.make({ threadId: "t-child", title: O.none() })
    const other = SessionHelper.make({ threadId: "t-other", title: O.none() })
    const before = O.some(footerOf([line({ helper: O.some(child) }, "Opened", 0)], {}))
    const helperOf = (footer: Footer) => O.getOrThrow(A.getUnsafe(footer.sessions, 0).helper)
    expect(helperOf(merged(before, context({ now: at(5) })))).toStrictEqual(child)
    const again = merged(before, context({ now: at(5), facts: facts({ helper: O.some(untitled) }) }))
    expect(helperOf(again)).toStrictEqual(child)
    const replaced = merged(before, context({ now: at(5), facts: facts({ helper: O.some(other) }) }))
    expect(helperOf(replaced)).toStrictEqual(other)
  })

  it("a stamp that could not look its root up and one that could are one line, in either order", () => {
    const helper = O.some(SessionHelper.make({ threadId: "t-child", title: O.some("The lane") }))
    const alone = { threadId: O.some("t-child") }
    const whole = { threadId: O.some("t-root"), helper }
    for (const [before, after] of [
      [alone, whole],
      [whole, alone]
    ] as const) {
      const footer = merged(
        O.some(footerOf([line(before, "Opened", 0)], {})),
        context({ role: "Pushed", now: at(5), facts: facts(after) })
      )
      expect(A.map(footer.sessions, (session) => [session.threadId, session.helper, session.role])).toStrictEqual([
        [O.some("t-root"), helper, "Opened"]
      ])
    }
  })

  it("titles off takes the helper's title out and keeps its thread", () => {
    const named = O.some(SessionHelper.make({ threadId: "t-child", title: O.some("The lane") }))
    const before = O.some(footerOf([line({ helper: named }, "Opened", 0)], {}))
    const helper = O.getOrThrow(A.getUnsafe(merged(before, context({ titles: false })).sessions, 0).helper)
    expect(helper).toStrictEqual(SessionHelper.make({ threadId: "t-child", title: O.none() }))
  })

  it("a second session is added newest first", () => {
    const before = footerOf([line({ threadId: O.some("t-0") }, "Opened", 0)], {})
    const after = merged(O.some(before), context({ role: "Pushed", now: at(5) }))
    expect(A.map(after.sessions, (session) => [O.getOrThrow(session.threadId), session.role])).toEqual([
      ["thread-1", "Pushed"],
      ["t-0", "Opened"]
    ])
  })

  it("a lookup that failed this time keeps the title and model the line already had", () => {
    const before = footerOf([line({}, "Opened", 0)], {})
    const after = merged(
      O.some(before),
      context({ now: at(5), facts: facts({ threadTitle: O.none(), sessionName: O.none(), model: O.none() }) })
    )
    expect(Footer.equivalence(after, before)).toBe(true)
  })

  it("a session with no thread is found by its harness's session id", () => {
    const before = footerOf([line({ threadId: O.none() }, "Opened", 0)], {})
    const after = merged(O.some(before), context({ facts: facts({ threadId: O.none() }) }))
    expect(A.length(after.sessions)).toBe(1)
  })

  it("titles off takes every title out of the footer", () => {
    const before = footerOf([line({}, "Opened", 0), line({ threadId: O.some("t-0") }, "Opened", 0)], {})
    const after = merged(O.some(before), context({ titles: false }))
    expect(A.every(after.sessions, (session) => O.isNone(session.threadTitle) && O.isNone(session.sessionName))).toBe(
      true
    )
  })

  it("the packets are the diff's; a diff that could not be read keeps the twin's", () => {
    const before = footerOf([line({}, "Opened", 0)], {})
    expect(merged(O.some(before), context({ packets: O.some(packetsOf(["explorations/x/a.md"])) })).packets).toEqual(
      packetsOf(["explorations/x/a.md"])
    )
    expect(merged(O.some(before), context({ packets: O.none() })).packets).toEqual(before.packets)
  })

  it("names each packet once, sorted, and only goals/<slug>/… and explorations/<slug>/…", () => {
    expect(
      A.map(
        packetsOf([
          "unknown/quality/PLAN.md",
          "goals/Invalid slug/PLAN.md",
          "goals/b/PLAN.md",
          "goals/README.md",
          "explorations/a/x/y.md",
          "goals/b/SPEC.md",
          "docs/goals/c/x.md"
        ]),
        (packet) => `${packet.root}/${packet.slug}`
      )
    ).toEqual(["explorations/a", "goals/b"])
  })
})

describe("a whole stamp", () => {
  it.effect(
    "a second run with nothing new leaves the body as it is",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const first = yield* stamp({ live: "Summary\n", replacement: O.none(), context: context() })
      expect(first.changed).toBe(true)
      const second = yield* stamp({
        live: first.body,
        replacement: O.none(),
        context: context({ role: "Pushed", now: at(60) })
      })
      expect(second.changed).toBe(false)
      expect(second.body).toBe(first.body)
    })
  )

  it.effect(
    "a replacement takes the body's place; a footer pasted into it is dropped; the live footer's sessions stay",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const opened = yield* stamp({
        live: "Old summary\n",
        replacement: O.none(),
        context: context({ facts: facts({ threadId: O.some("t-0") }) })
      })
      const live = `${opened.body}\nSummary by CodeRabbit\n`
      const replaced = yield* stamp({
        live,
        replacement: O.some(`New summary\n\n${FOOTER}`),
        context: context({ role: "Pushed", now: at(5) })
      })
      expect(Str.startsWith("New summary\n\n---\n\n<!-- pr-provenance:start -->")(replaced.body)).toBe(true)
      expect(Str.includes("Old summary")(replaced.body)).toBe(false)
      expect(Str.endsWith("<!-- pr-provenance:end -->\n\nSummary by CodeRabbit\n")(replaced.body)).toBe(true)
      expect(A.map(replaced.footer.sessions, (session) => session.role)).toEqual(["Pushed", "Opened"])
    })
  )
})

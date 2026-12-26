import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { findFooter, readTwin, renderFooter } from "../src/commands/Pr/Provenance.rules.ts"
import type { Footer } from "../src/commands/Pr/Provenance.schema.ts"
import { KnownPlace, KnownSlug, footerWord, knownWord } from "../src/commands/Pr/Provenance.schema.ts"

// Each footer is written out by hand, as `pr open` wrote it before `unknown` was read as none: reading its twin and
// rendering it again must give back the same bytes, visible list and twin alike.

const everyKey = A.join(
  [
    "---",
    "",
    "<!-- pr-provenance:start -->",
    "## Provenance",
    "",
    "- Workspace: `inventory-import`",
    "- Branch: `feat/demo`",
    "- Packets: `goals/demo`",
    "- Sessions (newest first):",
    "  - **Footer words**\\",
    '    T3 thread · Claude session "words-1" · `claude-code` (cli) · `claude-opus-5-5` · opened',
    "",
    "<!-- pr-provenance",
    "{",
    '  "schemaVersion": 1,',
    '  "pr": 42,',
    '  "branch": "feat/demo",',
    '  "workspace": "inventory-import",',
    '  "packets": [',
    "    {",
    '      "root": "goals",',
    '      "slug": "demo"',
    "    }",
    "  ],",
    '  "sessions": [',
    "    {",
    '      "threadId": "thread-1",',
    '      "sessionId": "session-1",',
    '      "threadTitle": "Footer words",',
    '      "sessionName": "words-1",',
    '      "harness": "ClaudeCode",',
    '      "entrypoint": "cli",',
    '      "model": "claude-opus-5-5",',
    '      "role": "Opened",',
    '      "stampedAt": "2026-12-02T00:00:00.000Z"',
    "    }",
    "  ]",
    "}",
    "-->",
    "<!-- pr-provenance:end -->",
    ""
  ],
  "\n"
)

const everyWordUnknown = A.join(
  [
    "---",
    "",
    "<!-- pr-provenance:start -->",
    "## Provenance",
    "",
    "- Workspace: `unknown`",
    "- Branch: `unknown`",
    "- Sessions (newest first):",
    "  - **untitled**\\",
    "    `unknown` (unknown) · `unknown` · pushed",
    "",
    "<!-- pr-provenance",
    "{",
    '  "schemaVersion": 1,',
    '  "branch": "unknown",',
    '  "workspace": "unknown",',
    '  "packets": [],',
    '  "sessions": [',
    "    {",
    '      "harness": "Unknown",',
    '      "entrypoint": "unknown",',
    '      "model": "unknown",',
    '      "role": "Pushed",',
    '      "stampedAt": "2026-12-02T00:00:01.000Z"',
    "    }",
    "  ]",
    "}",
    "-->",
    "<!-- pr-provenance:end -->",
    ""
  ],
  "\n"
)

const t3Code = A.join(
  [
    "---",
    "",
    "<!-- pr-provenance:start -->",
    "## Provenance",
    "",
    "- Workspace: `inventory-import`",
    "- Branch: `feat/t3`",
    "- Sessions (newest first):",
    "  - **Codex under T3**\\",
    "    T3 thread · `codex` (t3) · `gpt-6.2-sol` · opened",
    "",
    "<!-- pr-provenance",
    "{",
    '  "schemaVersion": 1,',
    '  "pr": 7,',
    '  "branch": "feat/t3",',
    '  "workspace": "inventory-import",',
    '  "packets": [],',
    '  "sessions": [',
    "    {",
    '      "threadId": "thread-3",',
    '      "threadTitle": "Codex under T3",',
    '      "harness": "Codex",',
    '      "entrypoint": "t3-code",',
    '      "model": "gpt-6.2-sol",',
    '      "role": "Opened",',
    '      "stampedAt": "2026-12-02T00:00:02.000Z"',
    "    }",
    "  ]",
    "}",
    "-->",
    "<!-- pr-provenance:end -->",
    ""
  ],
  "\n"
)

/** A footer that a delegated child wrote, by hand: the root owns it, and the helper stands beside it. */
const withHelper = Str.replace(
  '      "harness": "Codex",',
  A.join(
    [
      '      "helper": {',
      '        "threadId": "thread-4",',
      '        "title": "Red checks to the helper"',
      "      },",
      '      "harness": "Codex",'
    ],
    "\n"
  )
)(Str.replace("T3 thread · `codex`", 'T3 thread · helper "Red checks to the helper" · `codex`')(t3Code))

const read = (footer: string) => findFooter(footer).pipe(O.flatMap(readTwin))

/** The footer read from its twin and rendered again, checked to be the same bytes. */
const renderedBack = Effect.fnUntraced(function* (text: string): Effect.fn.Return<Footer, S.SchemaError> {
  const footer = O.getOrThrow(read(text))
  const rendered = yield* renderFooter(footer)
  expect(rendered).toBe(text)
  return footer
})

describe("the footer's words", () => {
  it.effect("a footer with every key reads back and renders to the same bytes", () =>
    Effect.map(renderedBack(everyKey), (footer) => {
      assertSome(footer.branch, "feat/demo")
      assertSome(footer.workspace, "inventory-import")
    })
  )

  it.effect("a footer whose every word is unknown reads them as none and renders to the same bytes", () =>
    Effect.map(renderedBack(everyWordUnknown), (footer) => {
      assertNone(footer.branch)
      assertNone(footer.workspace)
      const session = A.getUnsafe(footer.sessions, 0)
      assertNone(session.entrypoint)
      assertNone(session.model)
    })
  )

  it.effect("a footer a delegated child wrote names the root and the helper, and renders to the same bytes", () =>
    Effect.map(renderedBack(withHelper), (footer) => {
      const session = A.getUnsafe(footer.sessions, 0)
      assertSome(session.threadId, "thread-3")
      const helper = O.getOrThrow(session.helper)
      expect(helper.threadId).toBe("thread-4")
      assertSome(helper.title, "Red checks to the helper")
    })
  )

  it.effect("a footer written before helpers were named reads as having none", () =>
    Effect.map(renderedBack(t3Code), (footer) => {
      assertNone(A.getUnsafe(footer.sessions, 0).helper)
    })
  )

  it.effect("a Codex session under T3 keeps t3-code and renders to the same bytes", () =>
    Effect.map(renderedBack(t3Code), (footer) => {
      assertSome(A.getUnsafe(footer.sessions, 0).entrypoint, "t3-code")
    })
  )

  it.effect(
    "a footer written before its words were PascalCase reads its harness and part as the members",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const older = Str.replace(
        '"role": "Opened"',
        '"role": "opened"'
      )(Str.replace('"harness": "ClaudeCode"', '"harness": "claude-code"')(everyKey))
      const footer = O.getOrThrow(read(older))
      const session = A.getUnsafe(footer.sessions, 0)
      expect([session.harness, session.role]).toEqual(["ClaudeCode", "Opened"])
      const rendered = yield* renderFooter(footer)
      expect(rendered).toBe(everyKey)
    })
  )

  it("unknown is the one word read as none, and none is written as unknown", () => {
    assertNone(knownWord("unknown"))
    assertSome(knownWord("Unknown"), "Unknown")
    expect(footerWord(O.none())).toBe("unknown")
    expect(footerWord(O.some("cli"))).toBe("cli")
    assertSome(KnownPlace.decodeOption("unknown"), O.none())
    assertSome(KnownSlug.decodeOption("t3-code"), O.some("t3-code"))
    assertSome(KnownPlace.encodeOption(O.none()), "unknown")
    assertNone(O.some("unknown").pipe(KnownSlug.encodeOption))
  })
})

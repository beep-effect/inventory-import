import { expect, it, prop } from "@effect/vitest"
import { assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PrHookInput } from "../src/commands/Pr/PrHook.schema.ts"
import { findFooter, readTwin, renderFooter, spliceFooter } from "../src/commands/Pr/Provenance.rules.ts"
import {
  Footer,
  Harness,
  Packet,
  PacketRoot,
  Place,
  PrNumber,
  Role,
  Session,
  SessionFacts,
  SessionHelper,
  SessionKey,
  Slug,
  Title,
  TitleText
} from "../src/commands/Pr/Provenance.schema.ts"
import {
  ClaudeCustomTitle,
  ClaudeIndex,
  ClaudeTranscriptLine,
  CodexIndexLine,
  CodexThreadRow,
  PullRequest,
  T3Thread,
  T3ThreadShow
} from "../src/commands/Pr/Sources.schema.ts"

const generates: {
  (schema: S.Constraint): (name: string) => void
  (name: string, schema: S.Constraint): void
} = dual(2, (name: string, schema: S.Constraint): void =>
  prop(`${name} generates only valid values`, [Arbitrary.schema(schema)], ([value]) => {
    assertTrue(S.is(schema)(value))
  })
)

generates("TitleText", TitleText)
generates("Title", Title)
generates("SessionKey", SessionKey)
generates("Slug", Slug)
generates("Place", Place)
generates("PrNumber", PrNumber)
generates("Harness", Harness)
generates("Role", Role)
generates("PacketRoot", PacketRoot)
generates("Packet", Packet)
generates("SessionHelper", SessionHelper)
generates("SessionFacts", SessionFacts)
generates("Session", Session)
generates("Footer", Footer)
generates("T3Thread", T3Thread)
generates("T3ThreadShow", T3ThreadShow)
generates("ClaudeIndex", ClaudeIndex)
generates("ClaudeCustomTitle", ClaudeCustomTitle)
generates("ClaudeTranscriptLine", ClaudeTranscriptLine)
generates("CodexThreadRow", CodexThreadRow)
generates("CodexIndexLine", CodexIndexLine)
generates("PullRequest", PullRequest)
generates("PrHookInput", PrHookInput)

prop("an already valid title sanitises to itself", [Arbitrary.schema(TitleText)], ([title]) => {
  assertSome(Title.decodeUnknownOption(title), title)
})

prop("any text sanitises to a title that is one printable line, or to none", [Arbitrary.schema(S.String)], ([raw]) => {
  O.match(Title.decodeUnknownOption(raw), {
    onNone: () => undefined,
    onSome: (title) => {
      expect(TitleText.is(title)).toBe(true)
      expect(Str.includes("\n")(title)).toBe(false)
      // Sanitising twice changes nothing: a title read back from a twin is the one that was written.
      expect(Title.decodeUnknownOption(title)).toEqual(O.some(title))
    }
  })
})

it.effect.prop(
  "a footer rendered into any body reads back from its twin as the same value, and splicing it again changes nothing",
  [Arbitrary.schema(Footer), Arbitrary.schema(S.String)],
  Effect.fnUntraced(function* ([footer, body]): Effect.fn.Return<void, S.SchemaError> {
    const rendered = yield* renderFooter(footer)
    const once = spliceFooter(body, rendered)
    const read = O.flatMap(findFooter(once), readTwin)
    const encoded = yield* Footer.FromJson.encodeEffect(footer)
    const expected = yield* Footer.FromJson.decodeEffect(encoded)
    expect(Footer.equivalence(expected, footer)).toBe(true)
    assertSome(read, expected)
    expect(spliceFooter(once, rendered)).toBe(once)
  })
)

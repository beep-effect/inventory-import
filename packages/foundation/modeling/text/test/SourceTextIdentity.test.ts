import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { flow } from "effect/Function"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { PosixPath } from "@beep/schema/PosixPath"
import {
  SourceTextDigest,
  SourceTextExtractor,
  SourceTextIdentity,
  SourceTextLocator
} from "@beep/text/SourceTextIdentity"

import { fcRuns } from "./support/fcRuns.ts"

const encodeIdentity = flow(SourceTextIdentity.encodeResult, Result.getOrThrow)

const loneSurrogates = ["\ud800", "\udc00", "\ude00\ud83d"] as const

const digest = SourceTextDigest.make(`sha256:${Str.repeat(64)("a")}`)

const astral = SourceTextIdentity.make({
  extractor: SourceTextExtractor.make({ name: "utf8 😀", version: "1 𝒳" }),
  locator: PosixPath.make("documents/😀.txt"),
  normalizationVersion: "1 😀",
  scopeRef: "matter:😀",
  sourceDigest: digest,
  sourceRef: "source:𝒳",
  textDigest: digest
})

const storedAstralJsonInFieldOrderUnescaped = `{"scopeRef":"matter:😀","sourceRef":"source:𝒳","locator":"documents/😀.txt","sourceDigest":"${digest}","textDigest":"${digest}","extractor":{"name":"utf8 😀","version":"1 𝒳"},"normalizationVersion":"1 😀"}`

const eachTextLeafWithLoneSurrogate = (args: {
  readonly source: SourceTextIdentity.Encoded
  readonly surrogate: string
}): ReadonlyArray<SourceTextIdentity.Encoded> => [
  { ...args.source, scopeRef: `${args.source.scopeRef}${args.surrogate}` },
  { ...args.source, sourceRef: `${args.surrogate}${args.source.sourceRef}` },
  { ...args.source, locator: `${args.source.locator}${args.surrogate}` },
  { ...args.source, normalizationVersion: `${args.source.normalizationVersion}${args.surrogate}` },
  { ...args.source, extractor: { ...args.source.extractor, name: `${args.source.extractor.name}${args.surrogate}` } },
  {
    ...args.source,
    extractor: { ...args.source.extractor, version: `${args.surrogate}${args.source.extractor.version}` }
  }
]

describe("@beep/text SourceTextIdentity", () => {
  it.effect(
    "keeps the stored bytes of an identity with astral text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const written = yield* SourceTextIdentity.FromJson.encodeEffect(astral)
      expect(written).toBe(storedAstralJsonInFieldOrderUnescaped)

      const read = yield* SourceTextIdentity.FromJson.decodeEffect(storedAstralJsonInFieldOrderUnescaped)
      expect(read).toEqual(astral)
    })
  )

  it("refuses a lone surrogate in every text field on decode and on construction", () => {
    const rows = A.flatMap(loneSurrogates, (surrogate) =>
      eachTextLeafWithLoneSurrogate({ source: encodeIdentity(astral), surrogate })
    )
    expect(rows).toHaveLength(18)
    A.forEach(rows, (row) => {
      assertNone(SourceTextIdentity.decodeUnknownOption(row))
      expect(SourceTextIdentity.is(row)).toBe(false)
    })
    assertNone(SourceTextExtractor.makeOption({ name: "utf8\ud800", version: "1" }))
    assertNone(SourceTextExtractor.makeOption({ name: "utf8", version: "\udc00" }))
  })

  it.effect(
    "refuses a stored identity that spells a lone surrogate as a JSON escape",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SourceTextIdentity> {
      const paired = yield* SourceTextIdentity.FromJson.decodeEffect(
        Str.replace("matter:😀", "matter:\\ud83d\\ude00")(storedAstralJsonInFieldOrderUnescaped)
      )
      expect(paired).toEqual(astral)

      const failure = yield* SourceTextIdentity.FromJson.decodeEffect(
        Str.replace("matter:😀", "matter:\\ud83d")(storedAstralJsonInFieldOrderUnescaped)
      ).pipe(Effect.flip)
      expect(failure.message).toContain("Expected text without lone UTF-16 surrogates.")
    })
  )

  it.effect(
    "refuses a locator by its own check and keeps the path grammar",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | SourceTextLocator> {
      const locator = yield* SourceTextLocator.decodeEffect("documents/😀.txt")
      const path: PosixPath = locator
      expect(path).toBe("documents/😀.txt")

      const illFormedLocator = yield* SourceTextLocator.decodeEffect("documents/\ud83d.txt").pipe(Effect.flip)
      expect(illFormedLocator.message).toContain("Expected a locator without lone UTF-16 surrogates.")
      expect(SourceTextLocator.is("documents\\action.txt")).toBe(false)
    })
  )

  it.prop(
    "generates well-formed identities, and one lone surrogate in any text field is refused",
    [Arbitrary.schema(SourceTextIdentity), Arbitrary.schema(S.Int.check(S.isBetween({ minimum: 0, maximum: 2 })))],
    ([source, surrogateIndex]) => {
      const surrogate = A.getUnsafe(loneSurrogates, surrogateIndex)
      const encoded = encodeIdentity(source)
      expect(encodeIdentity(SourceTextIdentity.make(source))).toEqual(encoded)
      expect(A.filter(eachTextLeafWithLoneSurrogate({ source: encoded, surrogate }), SourceTextIdentity.is)).toEqual([])
      return true
    },
    { arbitrary: fcRuns(300) }
  )
})

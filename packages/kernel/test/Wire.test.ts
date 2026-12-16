/**
 * A key left out while it holds its empty value: code always has it, and what is stored or sent looks as it did
 * before the key was always there. A stored draft written by an older build must read, and one written now must
 * look the same, or every draft in the database would change shape on its next save.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"

import { absentAsNone, emptyWhenLeftOut, nullAsNone } from "@beep/schema/Wire"

import { aboutProperty } from "@inventory/kernel/TermsPointer"
import { Instant } from "@inventory/kernel/Text"

class Flags extends S.Opaque<Flags, { readonly brand: unique symbol }>()(
  S.Struct({
    accepted: emptyWhenLeftOut(
      S.Array(S.String.annotateKey({ description: "One field the person accepted" })).annotateKey({
        description: "Fields the person accepted"
      }),
      { empty: [], isEmpty: A.isReadonlyArrayEmpty }
    ),
    edits: emptyWhenLeftOut(
      S.Record(S.String, S.String.annotateKey({ description: "The replacement value for one field" })).annotateKey({
        description: "Replacement values keyed by field"
      }),
      { empty: {}, isEmpty: R.isEmptyReadonlyRecord }
    ),
    out: emptyWhenLeftOut(S.Boolean.annotateKey({ description: "Whether the person left the row out" }), {
      empty: false,
      isEmpty: (out) => !out
    })
  }).annotate({ description: "Draft decisions with empty fields left out of storage" })
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

class Notes extends S.Opaque<Notes, { readonly brand: unique symbol }>()(
  S.Struct({
    notes: emptyWhenLeftOut(
      S.Array(S.OptionFromNullOr(S.String).annotateKey({ description: "One nullable note" })).annotateKey({
        description: "Notes left out of storage when empty"
      }),
      { empty: [], isEmpty: A.isReadonlyArrayEmpty }
    )
  }).annotate({ description: "Stored notes with nullable entries" })
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

const nullable = { description: "When the event occurred, or null", ...aboutProperty("inv:eventTime") }
const optional = { description: "When the event was recorded, if known" }
const timesDescription = { description: "Event timestamps with distinct wire representations for absence" }
class Times extends S.Opaque<Times, { readonly brand: unique symbol }>()(
  S.Struct({
    occurredAt: nullAsNone(Instant, nullable),
    recordedAt: Instant.pipe(absentAsNone(optional))
  }).annotate(timesDescription)
) {
  static readonly decodeEffect = S.decodeEffect(this)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(this)
  static readonly encodeEffect = S.encodeEffect(this)
}

describe("Option wire fields", () => {
  it.effect(
    "writes None as null or an omitted key, and Some as ISO text",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError | Times> {
      const absent = { occurredAt: null }
      const none = yield* Times.decodeEffect(absent)
      assertNone(none.occurredAt)
      assertNone(none.recordedAt)
      const encodedNone = yield* Times.encodeEffect(none)
      expect(encodedNone).toStrictEqual(absent)
      const missing = yield* Times.decodeUnknownEffect({}, { errors: "all" }).pipe(Effect.flip)
      expect(SchemaIssue.makeFormatterStandardSchemaV1()(missing.issue).issues).toEqual([
        { path: ["occurredAt"], message: "Missing key" }
      ])

      const timestamp = "2026-11-27T09:00:00.000Z"
      const present = { occurredAt: timestamp, recordedAt: timestamp }
      const some = yield* Times.decodeEffect(present)
      const instant = DateTime.makeUnsafe(timestamp)
      assertSome(some.occurredAt, instant)
      assertSome(some.recordedAt, instant)
      const encodedSome = yield* Times.encodeEffect(some)
      expect(encodedSome).toStrictEqual(present)
    })
  )

  it.effect(
    "refuses a null recordedAt",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Times> {
      const refused = yield* Times.decodeUnknownEffect({ occurredAt: null, recordedAt: null }).pipe(Effect.flip)
      expect(SchemaIssue.makeFormatterStandardSchemaV1()(refused.issue).issues).toMatchObject([
        { path: ["recordedAt"] }
      ])
    })
  )

  it("keeps field descriptions on the wire and the ontology mark on the decoded key", () => {
    const piped = Instant.pipe(nullAsNone(nullable))
    const direct = absentAsNone(Instant, optional)
    expect(S.resolveAnnotationsKey(Times.fields.occurredAt)).toEqual(nullable)
    expect(S.resolveAnnotationsKey(S.flip(Times.fields.occurredAt))).toEqual({ description: nullable.description })
    expect(S.resolveAnnotationsKey(Times.fields.recordedAt)).toEqual(optional)
    const document = Times.pipe(S.toEncoded, S.toJsonSchemaDocument)
    expect(document).toEqual(
      S.Struct({ occurredAt: piped, recordedAt: direct })
        .annotate(timesDescription)
        .pipe(S.toEncoded, S.toJsonSchemaDocument)
    )
    expect(document.schema).toMatchObject({
      properties: {
        occurredAt: { allOf: expect.arrayContaining([expect.objectContaining({ description: nullable.description })]) }
      },
      required: ["occurredAt"]
    })
  })
})

describe("a key left out while empty", () => {
  it("keeps the optional key descriptions in the encoded JSON Schema", () => {
    const { schema } = Flags.pipe(S.toEncoded, S.toJsonSchemaDocument)
    expect(schema).toMatchObject({
      properties: {
        accepted: { allOf: [{ description: "Fields the person accepted" }] },
        edits: { allOf: [{ description: "Replacement values keyed by field" }] },
        out: { allOf: [{ description: "Whether the person left the row out" }] }
      }
    })
  })

  it.effect(
    "reads a record that leaves every key out as empty",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const flags = yield* Flags.decodeEffect({})
      expect(flags).toEqual({ accepted: [], edits: {}, out: false })
    })
  )

  it.effect(
    "reads explicitly stored empty fields and omits them on re-encode",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const empty = { accepted: [], edits: {}, out: false }
      const flags = yield* Flags.decodeEffect(empty)
      expect(flags).toStrictEqual(empty)
      const encoded = yield* Flags.encodeEffect(flags)
      expect(encoded).toStrictEqual({})
    })
  )

  it.effect(
    "preserves the supplied field codec when decoding and encoding a present key",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const absent = yield* Notes.decodeEffect({})
      expect(absent.notes).toStrictEqual([])
      const wire = { notes: [null, "keep"] }
      const present = yield* Notes.decodeEffect(wire)
      expect(present.notes).toStrictEqual([O.none(), O.some("keep")])
      const encoded = yield* Notes.encodeEffect(present)
      expect(encoded).toStrictEqual(wire)
    })
  )

  it.effect(
    "preserves a present field and defaults the omitted fields",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const partial = { accepted: ["uom"] }
      const flags = yield* Flags.decodeEffect(partial)
      expect(flags).toEqual({ ...partial, edits: {}, out: false })
      const encoded = yield* Flags.encodeEffect(flags)
      expect(encoded).toStrictEqual(partial)
    })
  )

  it.effect(
    "writes the empty values as nothing, and the others as they are",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const empty = yield* Flags.encodeEffect(Flags.make({ accepted: [], edits: {}, out: false }))
      expect(empty).toStrictEqual({})
      const full = yield* Flags.encodeEffect(Flags.make({ accepted: ["uom"], edits: { name: "Bolt" }, out: true }))
      expect(full).toEqual({ accepted: ["uom"], edits: { name: "Bolt" }, out: true })
    })
  )

  it("starts empty when made", () => {
    expect(Flags.make({})).toEqual({ accepted: [], edits: {}, out: false })
  })
})

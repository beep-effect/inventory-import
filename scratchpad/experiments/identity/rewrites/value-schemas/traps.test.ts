/**
 * The ordering traps of `$I.annotate`: what each step written after it (or around it) does to the identifier Effect
 * resolves, and so to the `$defs` key and the `$ref` of the JSON Schema. Each `it` is one trap; its name says the
 * outcome, and the rule the identity law must hold is written above it.
 */
import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Struct from "effect/Struct"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { descriptionOf, idOf, jsonSchemaOf } from "./same.ts"
import { $I } from "./kernel/internal/identity.ts"

const Word = S.String.pipe($I.annotate("Word", { description: "A word" }))
const Bounded = S.String.check(S.isMaxLength(9)).pipe($I.annotate("Bounded", { description: "At most nine" }))

describe("identity traps: a step after $I.annotate", () => {
  // Rule: nothing that adds a check comes after the composer's annotation. A check is a new last record, and Effect
  // reads the identifier from the last record only.
  it(".check() after it DROPS the identifier and the description: the schema is inlined, not a $defs entry", () => {
    const checked = Word.check(S.isMinLength(1))
    expect(idOf(checked)).toBeUndefined()
    expect(descriptionOf(checked)).toBeUndefined()
    expect(jsonSchemaOf(checked)).toEqual({ ref: undefined, defs: [] })
    // The identifier is still on the earlier record, where no reader looks for it.
    expect(checked.ast.annotations?.["identifier"]).toBe("@inventory/kernel/Word")
  })

  it(".check() with its own record after it: the check's record is the one that counts", () => {
    const checked = Word.check(S.isMinLength(1, $I.named("NonEmptyWord", { description: "Not empty" })))
    expect(idOf(checked)).toBe("@inventory/kernel/NonEmptyWord")
  })

  // The converse: annotate on a schema that already has checks writes into its last check's record, replacing a name
  // `named` gave that check (Text.schema.ts's InstantYear, today and after the port).
  it("$I.annotate on a checked schema overwrites the last check's own name", () => {
    const named = S.String.check(S.isMaxLength(9, $I.named("NineAtMost", { description: "Nine at most" }))).pipe(
      $I.annotate("Short", { description: "A short word" })
    )
    expect(R.map({ only: named.ast.checks?.[0]?.annotations }, (a) => a?.["identifier"])).toEqual({
      only: "@inventory/kernel/Short"
    })
    expect(descriptionOf(named)).toBe("A short word")
  })

  // Rule: a brand may come after it (S.brand changes the type only).
  it("S.brand after it KEEPS the identifier", () => {
    const branded = Word.pipe(S.brand("Word"))
    expect(idOf(branded)).toBe("@inventory/kernel/Word")
    expect(jsonSchemaOf(branded).ref).toBe("#/$defs/@inventory~1kernel~1Word")
    // And the static `identifier` a brand adds is the brand's name, whatever the annotation says.
    expect(Bounded.pipe(S.brand("Short")).identifier).toBe("Short")
  })

  // Rule: a constructor default may come after it.
  it("S.withConstructorDefault after it KEEPS the identifier", () => {
    const defaulted = Word.pipe(S.withConstructorDefault(Effect.succeed("x")))
    expect(idOf(defaulted)).toBe("@inventory/kernel/Word")
    const shape = S.Struct({ word: defaulted })
    expect(shape.make({})).toEqual({ word: "x" })
    expect(jsonSchemaOf(shape).defs).toEqual(["@inventory/kernel/Word"])
  })

  // Rule: a decoding default may come after it; the identifier stays on the decoded side.
  it("S.withDecodingDefaultKey after it KEEPS the identifier on the decoded side", () => {
    const shape = S.Struct({ word: Word.pipe(S.withDecodingDefaultKey(Effect.succeed("x"))) })
    expect(idOf(shape.fields.word)).toBe("@inventory/kernel/Word")
    expect(S.decodeOption(shape)({})).toEqual(O.some({ word: "x" }))
  })

  // Rule: a transformation is annotated AFTER it is built. Annotated before, the name is on the wire side only.
  it("S.decodeTo after it moves the identifier to the wire side: the decoded schema has none", () => {
    const digits = S.String.pipe($I.annotate("Digits", { description: "Digits as text" }))
    const number = digits.pipe(S.decodeTo(S.Finite, { decode: SchemaGetter.Number(), encode: SchemaGetter.String() }))
    expect(idOf(number)).toBeUndefined()
    expect(SchemaAST.resolveIdentifier(SchemaAST.toEncoded(number.ast))).toBe("@inventory/kernel/Digits")
    const after = S.String.pipe(
      S.decodeTo(S.Finite, { decode: SchemaGetter.Number(), encode: SchemaGetter.String() }),
      $I.annotate("Count", { description: "A count, read from its digits" })
    )
    expect(idOf(after)).toBe("@inventory/kernel/Count")
    // The JSON Schema is the wire side's: Effect names it `<identifier>Encoded` and drops the description, which is
    // why `Instant` names its wire side with `S.annotateEncoded($I.named("Instant", ...))`.
    expect(jsonSchemaOf(after)).toEqual({
      ref: "#/$defs/@inventory~1kernel~1CountEncoded",
      defs: ["@inventory/kernel/CountEncoded"]
    })
    expect(S.toJsonSchemaDocument(after).definitions["@inventory/kernel/CountEncoded"]).toEqual({ type: "string" })
    expect(jsonSchemaOf(number).ref).toBe("#/$defs/@inventory~1kernel~1Digits")
  })

  // Rule: annotate once. A second annotate merges into the first: the later name and description win.
  it("annotate twice: the second name REPLACES the first", () => {
    const twice = Word.pipe($I.annotate("Term", { description: "A term" }))
    expect(idOf(twice)).toBe("@inventory/kernel/Term")
    expect(descriptionOf(twice)).toBe("A term")
    expect(idOf(Word)).toBe("@inventory/kernel/Word")
  })

  // Rule: a field annotated with S.annotateKey keeps the schema's name: the key's record is the property's.
  it("S.annotateKey after it KEEPS the identifier", () => {
    const field = Word.pipe(S.annotateKey({ description: "The word on the label" }))
    expect(idOf(field)).toBe("@inventory/kernel/Word")
    expect(S.resolveAnnotationsKey(field)?.description).toBe("The word on the label")
  })
})

describe("identity traps: an annotated schema inside another", () => {
  // Rule: none needed. S.optionalKey keeps the name; S.optional and S.NullOr make a union with no name of its own,
  // whose member keeps its name, so the document still points at the one entry.
  it("S.optionalKey keeps it; S.optional and S.NullOr name nothing, and the member keeps its own", () => {
    expect(idOf(S.optionalKey(Word))).toBe("@inventory/kernel/Word")
    const nullable = S.NullOr(Word)
    expect(idOf(S.optional(Word))).toBeUndefined()
    expect(idOf(nullable)).toBeUndefined()
    expect(idOf(nullable.members[0])).toBe("@inventory/kernel/Word")
    const shape = S.Struct({ a: S.optional(Word), b: nullable, c: S.optionalKey(Word) })
    expect(jsonSchemaOf(shape).defs).toEqual(["@inventory/kernel/Word"])
  })

  // Rule: a field's name and the struct's are two names; both stay.
  it("an annotated field inside an annotated struct: two $defs entries, the struct's pointing at the field's", () => {
    const Label = S.Struct({ word: Word }).pipe($I.annotate("Label", { description: "A label" }))
    expect(jsonSchemaOf(Label)).toEqual({
      ref: "#/$defs/@inventory~1kernel~1Label",
      defs: ["@inventory/kernel/Word", "@inventory/kernel/Label"]
    })
    const document = S.toJsonSchemaDocument(Label)
    expect(document.definitions["@inventory/kernel/Label"]?.["properties"]).toEqual({
      word: { $ref: "#/$defs/@inventory~1kernel~1Word" }
    })
  })

  // Rule: a schema derived from a named one (mapFields, pick, omit) is named again: the derived shape starts with no
  // name and is inlined wherever it is used.
  it("mapFields on a named struct DROPS the identifier: the derived shape is anonymous until it is named", () => {
    const Full = S.Struct({ id: S.String, word: S.String }).pipe($I.annotate("Full", { description: "With an id" }))
    const derived = Full.mapFields(Struct.omit(["id"]))
    expect(idOf(derived)).toBeUndefined()
    expect(jsonSchemaOf(S.Struct({ full: Full, derived })).defs).toEqual(["@inventory/kernel/Full"])
    const named = derived.pipe($I.annotate("WithoutId", { description: "Without its id" }))
    expect(idOf(named)).toBe("@inventory/kernel/WithoutId")
  })

  // Rule: none needed: a tagged union keeps its name and its statics in either order.
  it("S.toTaggedUnion before or after it keeps the identifier and the statics", () => {
    const A = S.TaggedStruct("A", {})
    const B = S.TaggedStruct("B", {})
    const before = S.Union([A, B]).pipe($I.annotate("AB", { description: "a or b" }), S.toTaggedUnion("_tag"))
    const after = S.Union([A, B]).pipe(S.toTaggedUnion("_tag"), $I.annotate("AB", { description: "a or b" }))
    expect([idOf(before), idOf(after)]).toEqual(["@inventory/kernel/AB", "@inventory/kernel/AB"])
    expect([R.keys(before.cases), R.keys(after.cases)]).toEqual([
      ["A", "B"],
      ["A", "B"]
    ])
    expect(after.guards.A({ _tag: "A" })).toBe(true)
  })

  it("a LiteralKit's statics survive, and so does the union its static builds", () => {
    const Kind = LiteralKit(["a", "b"]).pipe($I.annotate("Kind", { description: "a or b" }))
    const Tagged = Kind.toTaggedUnion("kind")({ a: {}, b: {} }).pipe($I.annotate("Tagged", { description: "t" }))
    expect([Kind.Enum.a, Kind.is.b("b"), idOf(Tagged), Tagged.guards.a({ kind: "a" })]).toEqual([
      "a",
      true,
      "@inventory/kernel/Tagged",
      true
    ])
  })
})

/** A note and the notes that answer it, named through the composer: a recursive schema. */
interface Note {
  readonly text: string
  readonly replies: ReadonlyArray<Note>
}

// The declared type is required: `annotate`'s result cannot be inferred from a schema that refers to itself (TS7022).
const Note: S.Codec<Note> = $I.annotate(
  S.Struct({ text: S.String, replies: S.Array(S.suspend((): S.Codec<Note> => Note)) }),
  "Note",
  { description: "A note and the notes that answer it" }
)

describe("identity traps: a recursive schema", () => {
  it("is one $defs entry that refers to itself by its escaped identifier", () => {
    expect(idOf(Note)).toBe("@inventory/kernel/Note")
    const document = S.toJsonSchemaDocument(Note)
    expect(document.schema).toEqual({ $ref: "#/$defs/@inventory~1kernel~1Note" })
    expect(document.definitions["@inventory/kernel/Note"]).toMatchObject({
      properties: { replies: { type: "array", items: { $ref: "#/$defs/@inventory~1kernel~1Note" } } }
    })
    expect(S.is(Note)({ text: "a", replies: [{ text: "b", replies: [] }] })).toBe(true)
  })

  it("annotating the suspend itself names the recursion point", () => {
    const Tree: S.Codec<Note> = S.Struct({
      text: S.String,
      replies: S.Array($I.annotate(S.suspend((): S.Codec<Note> => Tree), "Reply", { description: "One reply" }))
    })
    expect(R.keys(S.toJsonSchemaDocument(Tree).definitions)).toContain("@inventory/kernel/Reply")
  })
})

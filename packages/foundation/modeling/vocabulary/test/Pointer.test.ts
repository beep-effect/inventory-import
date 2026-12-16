/**
 * A mark placed in each position of report 14 section 3.1 is read back as written, a position with no mark reads as
 * none, and a name outside the registry a maker was bound to is a type error. The vocabulary is an example library's,
 * not this repository's: the package names no term of any one vocabulary.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFalse, assertNone, assertSome, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Model from "effect/schema/Model"
import * as TestSchema from "effect/testing/TestSchema"

import { expectTypeOf } from "vitest"

import { LiteralKit } from "@beep/schema/LiteralKit"
import {
  BookkeepingNoTermRead,
  DeferredNoTermRead,
  Direction,
  ErrorNoTermRead,
  FieldMark,
  FixedConceptRead,
  LiftPathRead,
  LiftRoute,
  LiftRouteFromPath,
  MalformedMark,
  MarkKey,
  MarkReading,
  MarkedName,
  NoTermRead,
  NoTermReading,
  NoTermReason,
  NodeStepRead,
  PathReading,
  RequestNoTermRead,
  SchemaMarks,
  ScreenNoTermRead,
  SeveralMarks,
  SliceName,
  TermReading,
  TransportNoTermRead,
  Unmarked,
  ValueStepRead,
  noTermFor,
  pathFor,
  pointerFor,
  readKeyMark,
  readMarks,
  readSchemaMark
} from "@beep/vocabulary/Pointer"
import type { Curie, VocabShape } from "@beep/vocabulary/Vocab"

import { $I } from "../src/internal/identity.ts"

const iri = "https://example.org/library/ontology/"

const LibraryClasses = { lib: { iri, terms: ["Book", "Loan"] } } as const satisfies VocabShape
const LibraryProperties = {
  lib: { iri, terms: ["title", "loanOf", "loanStatus", "loanScope"] }
} as const satisfies VocabShape
const LibrarySchemes = { lib: { iri, terms: ["LoanStatusScheme", "LoanScopeScheme"] } } as const satisfies VocabShape
type LibraryConcept = "lib:LoanScopeScheme-branch" | "lib:LoanStatusScheme-open"

const aboutClass = pointerFor<typeof LibraryClasses>()
const aboutProperty = pointerFor<typeof LibraryProperties>()
const aboutScheme = pointerFor<typeof LibrarySchemes>()
const aboutPath = pathFor<Curie<typeof LibraryClasses>, Curie<typeof LibraryProperties>, LibraryConcept>()
const noTerm = noTermFor<"party">()

const term = (name: string) => TermReading.make({ term: name })
const none = Unmarked.make({})

// A branded id, a union of literals pointing at a scheme, and a struct with a mark in every field position.
const BookId = S.String.check(S.isPattern(/^[a-z0-9-]{1,40}$/)).pipe(S.brand("BookId"))

const LoanStatus = LiteralKit(["Open", "Closed"]).pipe(
  $I.annotate("LoanStatus", { description: "Whether a loan is open", ...aboutScheme("lib:LoanStatusScheme") })
)

const loanPath = aboutPath([
  {
    property: "lib:loanOf",
    reverse: true,
    node: "lib:Loan",
    fixed: [{ property: "lib:loanScope", concept: "lib:LoanScopeScheme-branch" }]
  },
  { property: "lib:loanStatus" }
])

class Book extends S.Opaque<Book, { readonly brand: unique symbol }>()(
  S.Struct({
    id: BookId.pipe(S.annotateKey({ description: "The book's id", ...aboutClass("lib:Book") })),
    title: S.String.pipe(S.annotateKey({ description: "The title on the cover", ...aboutProperty("lib:title") })),
    status: LoanStatus.pipe(S.annotateKey({ description: "Whether the book is out", ...loanPath })),
    note: S.optionalKey(S.String).pipe(S.annotateKey({ description: "A remark for the screen", ...noTerm("Screen") })),
    shelf: S.optionalKey(S.String).pipe(
      S.annotateKey({ description: "Where it stands", ...noTerm("Deferred", "party") })
    ),
    isbn: S.String
  }).pipe($I.annotate("Book", { description: "A book the library holds", ...aboutClass("lib:Book") }))
) {}

const fieldsOf = ({ fields }: SchemaMarks): Record<string, MarkReading> => {
  assertTrue(O.isSome(fields), "Expected record fields")
  return R.fromEntries(A.map(fields.value, (field) => [field.name, field.mark]))
}

describe("the makers", () => {
  it("write one annotation key each", () => {
    expect(aboutClass("lib:Book")).toEqual({ term: "lib:Book" })
    expect(noTerm("Screen")).toEqual({ noTerm: { reason: "Screen" } })
    expect(noTerm("Deferred", "party")).toEqual({ noTerm: { reason: "Deferred", slice: "party" } })
    expect(loanPath).toEqual({
      path: [
        {
          property: "lib:loanOf",
          reverse: true,
          node: "lib:Loan",
          fixed: [{ property: "lib:loanScope", concept: "lib:LoanScopeScheme-branch" }]
        },
        { property: "lib:loanStatus" }
      ]
    })
  })

  expectTypeOf(() => {
    // @ts-expect-error a property is not a class
    aboutClass("lib:title")
    // @ts-expect-error a term the registry does not hold
    aboutClass("lib:Periodical")
    // @ts-expect-error a class is not a scheme
    aboutScheme("lib:Book")
    // @ts-expect-error a closed reason takes no slice
    noTerm("Screen", "party")
    // @ts-expect-error deferred names its slice
    noTerm("Deferred")
    // @ts-expect-error a slice the caller did not name
    noTerm("Deferred", "catalogue")
    // @ts-expect-error a reason outside the closed list
    noTerm("convenience")
  }).returns.toBeVoid()

  expectTypeOf(() => {
    // @ts-expect-error a node step cannot end a path
    aboutPath([{ property: "lib:loanOf", node: "lib:Loan" }])
    // @ts-expect-error a path needs its value step
    aboutPath([])
    // @ts-expect-error a node step names a class
    aboutPath([{ property: "lib:loanOf", node: "lib:title" }, { property: "lib:loanStatus" }])
    // @ts-expect-error a fixed concept the caller's concepts lack
    aboutPath([
      { property: "lib:loanOf", node: "lib:Loan", fixed: [{ property: "lib:loanScope", concept: "lib:Nowhere" }] },
      { property: "lib:loanStatus" }
    ])
  }).returns.toBeVoid()
})

describe("reading a struct", () => {
  const marks = readMarks(Book.ast)
  const fields = fieldsOf(marks)

  it("reads the record's class pointer from its schema annotations, written through the composer", () => {
    expect(marks.mark).toEqual(term("lib:Book"))
    const annotations = S.resolveAnnotations(Book)
    assertDefined(annotations)
    expect(annotations["description"]).toBe("A book the library holds")
  })

  it("preserves the order and string representation of property names", () => {
    const key = Symbol("key")
    const { fields } = readMarks(S.Struct({ 1: S.String, title: S.String, [key]: S.String }).ast)
    assertSome(fields, [
      FieldMark.make({ name: "1", mark: none }),
      FieldMark.make({ name: "title", mark: none }),
      FieldMark.make({ name: "Symbol(key)", mark: none })
    ])
  })

  it("reads the subject's id on a branded field", () => {
    assertSome(R.get(fields, "id"), term("lib:Book"))
  })

  it("reads a property pointer", () => {
    assertSome(R.get(fields, "title"), term("lib:title"))
  })

  it("reads a path, with the reverse step and its fixed concept", () => {
    assertSome(
      R.get(fields, "status"),
      PathReading.make({
        path: LiftRoute.make({
          nodes: [
            NodeStepRead.make({
              property: "lib:loanOf",
              direction: "Reverse",
              node: "lib:Loan",
              fixed: [FixedConceptRead.make({ property: "lib:loanScope", concept: "lib:LoanScopeScheme-branch" })]
            })
          ],
          value: ValueStepRead.make({ property: "lib:loanStatus" })
        })
      })
    )
  })

  it("defaults a forward node step's direction and fixed concepts", () => {
    const forward = aboutPath([{ property: "lib:loanOf", node: "lib:Loan" }, { property: "lib:loanStatus" }])
    const reading = readKeyMark(S.String.annotateKey(forward).ast)
    assertTrue(MarkReading.guards.Path(reading))
    const [step] = reading.path.nodes
    assertTrue(NodeStepRead.is(step))
    expect(step.direction).toBe("Forward")
    expect(step.fixed).toEqual([])
  })

  it("keeps the scheme pointer and the field's path in their two stores", () => {
    expect(readSchemaMark(Book.fields.status.ast)).toEqual(term("lib:LoanStatusScheme"))
    expect(readKeyMark(Book.fields.status.ast).kind).toBe("Path")
  })

  it("reads a closed noTerm and a deferred one on optional fields", () => {
    assertSome(R.get(fields, "note"), NoTermReading.make({ noTerm: { reason: "Screen" } }))
    assertSome(R.get(fields, "shelf"), NoTermReading.make({ noTerm: { reason: "Deferred", slice: "party" } }))
  })

  it("reads a field with no mark as none", () => {
    assertSome(R.get(fields, "isbn"), none)
  })

  it("lists every field in declaration order", () => {
    expect(R.keys(fields)).toEqual(["id", "title", "status", "note", "shelf", "isbn"])
  })
})

describe("reading a schema that is not a record", () => {
  it("reads a scheme pointer on a union of literals, which has no fields", () => {
    const marks = readMarks(LoanStatus.ast)
    expect(marks.mark).toEqual(term("lib:LoanStatusScheme"))
    assertNone(marks.fields)
  })

  it("reads a noTerm on a schema that stands for no term", () => {
    const RequestKey = S.String.check(S.isMaxLength(64)).pipe(
      S.annotate({ description: "A retry key", ...noTerm("Request") })
    )
    expect(readSchemaMark(RequestKey.ast)).toEqual(NoTermReading.make({ noTerm: { reason: "Request" } }))
  })

  it("reads the same schema mark with or without checks and keeps the key mark separate", () => {
    const plain = S.String.annotate(aboutClass("lib:Book")).annotateKey(aboutProperty("lib:title"))
    const checked = plain.check(S.isMaxLength(64)).annotate(aboutClass("lib:Book"))
    expect(readSchemaMark(plain.ast)).toEqual(term("lib:Book"))
    expect(readSchemaMark(checked.ast)).toEqual(readSchemaMark(plain.ast))
    expect(readKeyMark(checked.ast)).toEqual(readKeyMark(plain.ast))
    expect(readKeyMark(checked.ast)).toEqual(term("lib:title"))
    expect(readKeyMark(S.optionalKey(checked).ast)).toEqual(term("lib:title"))
  })

  it("reads an unmarked schema as none", () => {
    expect(readMarks(S.String.ast)).toEqual(SchemaMarks.make({ mark: none, fields: O.none() }))
  })

  it("requires record fields when indexing marks by field name", () => {
    expect(() => fieldsOf(readMarks(S.String.ast))).toThrow("Expected record fields")
  })
})

describe("reading classes", () => {
  class Loan extends S.Class<Loan, { readonly brand: unique symbol }>("Loan")(
    {
      id: BookId.pipe(S.annotateKey({ description: "The loan's id", ...aboutClass("lib:Loan") })),
      book: Book,
      status: LoanStatus.pipe(S.annotateKey({ description: "Open or closed", ...aboutProperty("lib:loanStatus") }))
    },
    { description: "One loan of one book", ...aboutClass("lib:Loan") }
  ) {}

  it("reads an S.Class's pointer from its second argument and its fields from the struct inside", () => {
    const marks = readMarks(Loan.ast)
    expect(marks.mark).toEqual(term("lib:Loan"))
    const fields = fieldsOf(marks)
    assertSome(R.get(fields, "id"), term("lib:Loan"))
    assertSome(R.get(fields, "status"), term("lib:loanStatus"))
  })

  it("reads a field whose schema is a marked record as none: the record's pointer is not the field's mark", () => {
    assertSome(R.get(fieldsOf(readMarks(Loan.ast)), "book"), none)
  })

  it("reads an opaque class over an annotated struct, a field marked last after its OptionFromNullOr included", () => {
    class Reader extends S.Opaque<Reader, { readonly brand: unique symbol }>()(
      S.Struct({
        id: BookId.pipe(S.annotateKey({ description: "The reader's id", ...aboutClass("lib:Loan") })),
        title: S.OptionFromNullOr(S.String).pipe(
          S.annotateKey({ description: "The title last borrowed; null for none", ...aboutProperty("lib:title") })
        ),
        card: S.String
      }).pipe($I.annotate("Reader", { description: "A reader of the library", ...aboutClass("lib:Loan") }))
    ) {}
    const marks = readMarks(Reader.ast)
    expect(marks.mark).toEqual(term("lib:Loan"))
    expect(fieldsOf(marks)).toEqual({ id: term("lib:Loan"), title: term("lib:title"), card: none })
  })

  it("reads no fields on a declaration over a struct that is not a class: S.Option(Book) is not a book", () => {
    assertNone(readMarks(S.Option(Book).ast).fields)
  })

  it("loses a mark that a wrapper is built around: S.optional over a marked schema reads as none", () => {
    class Wrapped extends S.Opaque<Wrapped, { readonly brand: unique symbol }>()(
      S.Struct({
        title: S.optional(S.String.pipe(S.annotateKey({ description: "The title", ...aboutProperty("lib:title") })))
      })
    ) {}
    expect(fieldsOf(readMarks(Wrapped.ast))).toEqual({ title: none })
  })
})

describe("reading a Model.Class", () => {
  const LoanId = S.String.pipe(S.brand("LoanId"))
  const subject = aboutClass("lib:Loan")
  const deferred = { description: "Who lent it, when that is not the reader", ...noTerm("Deferred", "party") }
  const at = aboutProperty("lib:title")

  class LoanRow extends Model.Class<LoanRow>("LoanRow")(
    {
      id: Model.fieldEvolve(Model.UuidV4Insert(LoanId), {
        select: (s) => s.annotateKey(subject),
        insert: (s) => s.annotateKey(subject),
        update: (s) => s.annotateKey(subject),
        json: (s) => s.annotateKey(subject)
      }),
      status: LoanStatus.pipe(S.annotateKey({ description: "Open or closed", ...aboutProperty("lib:loanStatus") })),
      lender: Model.fieldEvolve(Model.FieldOption(S.String), {
        select: (s) => s.annotateKey(deferred),
        insert: (s) => s.annotateKey(deferred),
        update: (s) => s.annotateKey(deferred),
        json: (s) => s.annotateKey(deferred),
        jsonCreate: (s) => s.annotateKey(deferred),
        jsonUpdate: (s) => s.annotateKey(deferred)
      }),
      hidden: Model.FieldOption(S.String.pipe(S.annotateKey({ ...noTerm("Screen") }))),
      createdAt: Model.fieldEvolve(Model.DateTimeInsert, {
        select: (s) => s.annotateKey(at),
        insert: (s) => s.annotateKey(at),
        json: (s) => s.annotateKey(at)
      })
    },
    { description: "One stored loan", ...aboutClass("lib:Loan") }
  ) {}

  const expected: Record<string, MarkReading> = {
    id: term("lib:Loan"),
    status: term("lib:loanStatus"),
    lender: NoTermReading.make({ noTerm: { reason: "Deferred", slice: "party" } }),
    hidden: none,
    createdAt: term("lib:title")
  }

  it("reads the pointer from the second argument and each field's mark, fieldEvolve's included", () => {
    const marks = readMarks(LoanRow.ast)
    expect(marks.mark).toEqual(term("lib:Loan"))
    expect(fieldsOf(marks)).toEqual(expected)
  })

  it("finds no mark written inside FieldOption's argument: it is on the encoded side", () => {
    assertSome(R.get(fieldsOf(readMarks(LoanRow.ast)), "hidden"), none)
  })

  it("reads the same mark on every variant a field has, and no class pointer on a variant", () => {
    // Each variant's fields are named first: a variant read with no fields, or one short, would otherwise compare
    // nothing and pass.
    const variants = [
      [LoanRow.insert, ["id", "status", "lender", "hidden", "createdAt"]],
      [LoanRow.update, ["id", "status", "lender", "hidden"]],
      [LoanRow.json, ["id", "status", "lender", "hidden", "createdAt"]],
      [LoanRow.jsonCreate, ["status", "lender", "hidden"]],
      [LoanRow.jsonUpdate, ["status", "lender", "hidden"]]
    ] as const
    for (const [variant, names] of variants) {
      const marks = readMarks(variant.ast)
      expect(marks.mark).toEqual(none)
      expect(R.keys(fieldsOf(marks))).toEqual(names)
      for (const [name, mark] of R.toEntries(fieldsOf(marks))) {
        assertSome(R.get(expected, name), mark)
      }
    }
  })

  it("keeps the insert variant's generated id: make still takes a row with no id", () => {
    const row = LoanRow.insert.make({ status: "Open", lender: O.none(), hidden: O.none() })
    assertTrue(S.is(S.String.check(S.isUUID(4)))(row.id))
  })
})

describe("reading marks that are not well formed", () => {
  // A mark here is written as code the type-checker does not read would write it: typed as a plain record, since
  // `term`, `path` and `noTerm` are declared to Effect's annotations (`Pointer.ts`) and a malformed one is refused there.
  it("reports two keys at one position", () => {
    const both = S.String.annotateKey({ ...noTerm("Screen"), ...aboutProperty("lib:title") })
    expect(readKeyMark(both.ast)).toEqual({ kind: "Several", keys: ["term", "noTerm"] })
  })

  it("reports three keys in registry order", () => {
    const all = S.String.annotateKey({ ...noTerm("Screen"), ...loanPath, ...aboutProperty("lib:title") })
    expect(readKeyMark(all.ast)).toEqual({ kind: "Several", keys: ["term", "path", "noTerm"] })
  })

  it("rejects empty, singleton and repeated several-mark keys", () => {
    for (const keys of [[], ["term"], ["term", "term"]]) {
      expect(SeveralMarks.is({ kind: "Several", keys })).toBe(false)
    }
  })

  it("rejects several-mark keys out of the order term, path, noTerm, which the reader never reports", () => {
    for (const keys of [
      ["noTerm", "term"],
      ["path", "term"],
      ["noTerm", "path"],
      ["term", "noTerm", "path"]
    ]) {
      assertFalse(SeveralMarks.is({ kind: "Several", keys }))
    }
    assertTrue(SeveralMarks.is({ kind: "Several", keys: ["term", "noTerm"] }))
  })

  it("reports a hand-written term that is not a CURIE", () => {
    const mark: R.ReadonlyRecord<string, unknown> = R.singleton("term", 5)
    const reading = readKeyMark(S.String.pipe(S.annotateKey(mark)).ast)
    expect(reading).toMatchObject({ kind: "Malformed", key: "term" })
  })

  it("requires CURIE syntax and preserves a syntactically valid name outside the registry", () => {
    const unqualified = readKeyMark(S.String.annotateKey({ term: "Book" }).ast)
    const unregistered = readKeyMark(S.String.annotateKey({ term: "other:Book" }).ast)
    expect(unqualified).toMatchObject({ kind: "Malformed", key: "term" })
    expect(unregistered).toEqual(term("other:Book"))
  })

  it.effect(
    "rejects a slice on a closed reason with strict decoding and in both mark readers",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      | TransportNoTermRead
      | RequestNoTermRead
      | ScreenNoTermRead
      | ErrorNoTermRead
      | BookkeepingNoTermRead
      | DeferredNoTermRead
    > {
      const noTerm = { reason: "Screen", slice: "party" }
      const refusal = yield* Effect.flip(NoTermRead.decodeUnknownEffect(noTerm, { onExcessProperty: "error" }))
      const message = 'Expected no excess property\n  at ["slice"]'
      expect(refusal.message).toBe(message)
      const expected = MalformedMark.make({ key: "noTerm", message })
      const mark: R.ReadonlyRecord<string, unknown> = R.singleton("noTerm", noTerm)
      expect(readKeyMark(S.String.annotateKey(mark).ast)).toEqual(expected)
      expect(readSchemaMark(S.String.annotate(mark).ast)).toEqual(expected)
    })
  )

  it("reports a deferred reason with no slice", () => {
    const mark: R.ReadonlyRecord<string, unknown> = R.singleton("noTerm", { reason: "Deferred" })
    const noSlice = readKeyMark(S.String.annotateKey(mark).ast)
    expect(noSlice).toMatchObject({ kind: "Malformed", key: "noTerm" })
  })

  it.each(["", " party"])("reports an invalid deferred slice %j", (slice) => {
    const reading = readKeyMark(S.String.annotateKey({ noTerm: { reason: "Deferred", slice } }).ast)
    expect(reading).toMatchObject({ kind: "Malformed", key: "noTerm" })
  })

  it.effect(
    "rejects a final node step with strict decoding and in both mark readers",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, readonly [...NodeStepRead[], ValueStepRead]> {
      const path = [{ property: "lib:loanOf", node: "lib:Loan" }]
      const refusal = yield* Effect.flip(LiftPathRead.decodeUnknownEffect(path, { onExcessProperty: "error" }))
      const message = 'Expected no excess property\n  at [0]["node"]'
      expect(refusal.message).toBe(message)
      const expected = MalformedMark.make({ key: "path", message })
      const mark: R.ReadonlyRecord<string, unknown> = R.singleton("path", path)
      expect(readKeyMark(S.String.annotateKey(mark).ast)).toEqual(expected)
      expect(readSchemaMark(S.String.annotate(mark).ast)).toEqual(expected)
    })
  )

  it("requires a value step in both annotation stores and allows it to stand alone", () => {
    const empty: R.ReadonlyRecord<string, unknown> = R.singleton("path", [])
    const missing = MalformedMark.make({ key: "path", message: "Missing key\n  at [0]" })
    expect(readKeyMark(S.String.annotateKey(empty).ast)).toEqual(missing)
    expect(readSchemaMark(S.String.annotate(empty).ast)).toEqual(missing)

    const valueOnly: R.ReadonlyRecord<string, unknown> = R.singleton("path", [{ property: "lib:loanStatus" }])
    const expected = PathReading.make({
      path: LiftRoute.make({ nodes: [], value: ValueStepRead.make({ property: "lib:loanStatus" }) })
    })
    expect(readKeyMark(S.String.annotateKey(valueOnly).ast)).toEqual(expected)
    expect(readSchemaMark(S.String.annotate(valueOnly).ast)).toEqual(expected)
  })

  it("reads both node steps in their authored order before the value step", () => {
    const path = [
      { property: "lib:loanOf", node: "lib:Book" },
      { property: "lib:loanScope", node: "lib:Loan", reverse: true },
      { property: "lib:loanStatus" }
    ]
    const expected = PathReading.make({
      path: LiftRoute.make({
        nodes: [
          NodeStepRead.make({ property: "lib:loanOf", node: "lib:Book" }),
          NodeStepRead.make({ property: "lib:loanScope", node: "lib:Loan", direction: "Reverse" })
        ],
        value: ValueStepRead.make({ property: "lib:loanStatus" })
      })
    })
    const mark: R.ReadonlyRecord<string, unknown> = R.singleton("path", path)
    expect(readKeyMark(S.String.annotateKey(mark).ast)).toEqual(expected)
  })

  it("reports a path that has a value step before a node step", () => {
    const path = [{ property: "lib:loanStatus" }, { property: "lib:loanOf", node: "lib:Loan" }]
    const mark: R.ReadonlyRecord<string, unknown> = R.singleton("path", path)
    expect(readKeyMark(S.String.annotateKey(mark).ast)).toMatchObject({ kind: "Malformed", key: "path" })
  })

  it("reports a path that explicitly sets reverse to false", () => {
    const path = [{ property: "lib:loanOf", node: "lib:Loan", reverse: false }, { property: "lib:loanStatus" }]
    const mark: R.ReadonlyRecord<string, unknown> = R.singleton("path", path)
    expect(readKeyMark(S.String.annotateKey(mark).ast)).toMatchObject({ kind: "Malformed", key: "path" })
  })

  it("reads undefined as absent and null as malformed in both annotation stores", () => {
    const absent: R.ReadonlyRecord<string, unknown> = R.singleton("term", undefined)
    expect(readKeyMark(S.String.annotateKey(absent).ast)).toEqual(none)
    expect(readSchemaMark(S.String.annotate(absent).ast)).toEqual(none)

    const malformed: R.ReadonlyRecord<string, unknown> = R.singleton("term", null)
    expect(readKeyMark(S.String.annotateKey(malformed).ast)).toMatchObject({ kind: "Malformed", key: "term" })
    expect(readSchemaMark(S.String.annotate(malformed).ast)).toMatchObject({ kind: "Malformed", key: "term" })
  })
})

describe("the no-term reasons, read", () => {
  it("every reason of the closed list decodes as a case of NoTermRead", () => {
    for (const reason of NoTermReason.literals) {
      expect(NoTermRead.is({ reason })).toBe(true)
    }
  })
})

describe("a lift path is read as its node steps and its value step", () => {
  const reverseStep = { property: "lib:loanOf", node: "lib:Loan", reverse: true as const }
  const forwardStep = { property: "lib:loanScope", node: "lib:Book" }
  const valueStep = { property: "lib:loanStatus" }
  const route = LiftRoute.make({
    nodes: [
      NodeStepRead.make({ property: "lib:loanOf", node: "lib:Loan", direction: "Reverse" }),
      NodeStepRead.make({ property: "lib:loanScope", node: "lib:Book" })
    ],
    value: ValueStepRead.make(valueStep)
  })

  const reversed = NodeStepRead.make({ property: "lib:loanOf", node: "lib:Loan", direction: "Reverse" })
  const forward = NodeStepRead.make(forwardStep)

  it.effect(
    "reads `reverse: true` as reverse and a missing key as forward, and writes them back as authored",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(NodeStepRead)
      yield* asserts.decoding().succeedEffect(reverseStep, reversed)
      yield* asserts.decoding().succeedEffect(forwardStep, forward)
      yield* asserts.encoding().succeedEffect(reversed, { ...reverseStep, fixed: [] })
      yield* asserts.encoding().succeedEffect(forward, { ...forwardStep, fixed: [] })
    })
  )

  it.effect(
    "splits the path and joins it again to the same steps",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      const asserts = new TestSchema.Asserts(LiftRouteFromPath)
      yield* asserts.decoding().succeedEffect([reverseStep, forwardStep, valueStep], route)
      yield* asserts
        .encoding()
        .succeedEffect(route, [{ ...reverseStep, fixed: [] }, { ...forwardStep, fixed: [] }, valueStep])
      new TestSchema.Asserts(LiftRoute).arbitrary().verifyGeneration()
      new TestSchema.Asserts(Direction).arbitrary().verifyGeneration()
    })
  )
})

describe("every reading schema generates only valid values", () => {
  const schemas = {
    NoTermReason,
    MarkedName,
    SliceName,
    FixedConceptRead,
    NodeStepRead,
    ValueStepRead,
    LiftPathRead,
    Direction,
    LiftRoute,
    LiftRouteFromPath,
    TransportNoTermRead,
    RequestNoTermRead,
    ScreenNoTermRead,
    ErrorNoTermRead,
    BookkeepingNoTermRead,
    DeferredNoTermRead,
    NoTermRead,
    MarkKey,
    Unmarked,
    TermReading,
    PathReading,
    NoTermReading,
    SeveralMarks,
    MalformedMark,
    MarkReading,
    FieldMark,
    SchemaMarks
  }
  for (const [name, schema] of R.toEntries(schemas)) {
    it.prop(
      name,
      [Arbitrary.schema(schema)],
      ([value]) => {
        assertTrue(S.is(schema)(value))
      },
      { arbitrary: { runs: 30 } }
    )
  }
  it.prop(
    "SeveralMarks has at least two unique keys, in the order term, path, noTerm",
    [Arbitrary.schema(SeveralMarks)],
    ([{ keys }]) => {
      expect(keys.length).toBeGreaterThanOrEqual(2)
      expect(A.dedupe(keys)).toEqual(keys)
      expect(A.filter(MarkKey.literals, (key) => A.contains(keys, key))).toEqual(keys)
    },
    { arbitrary: { runs: 30 } }
  )
})

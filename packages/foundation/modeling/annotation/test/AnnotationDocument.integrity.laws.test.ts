import { expect, it } from "@effect/vitest"
import { assertFailure } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { makeAnnotationDocument } from "@beep/annotation/AnnotationDocument"
import { defineKind } from "@beep/annotation/Kind"
import { TermIri } from "@beep/rdf/Term"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../src/internal/identity.ts"

const Note = defineKind({
  name: "Note",
  iri: TermIri.make("https://example.org/Note"),
  body: S.String,
  references: [],
  referencedIds: () => A.empty()
})

const parts = makeAnnotationDocument({ Note })
class DocumentFields extends S.Opaque<DocumentFields, { readonly brand: unique symbol }>()(
  S.Struct(parts.fields).pipe(
    $I.annotate("DocumentFields", { description: "Annotation document fields before integrity checks." })
  )
) {
  static readonly JsonValue = S.toCodecJson(DocumentFields).pipe(
    withStatics((wire) => ({ decodeResult: S.decodeResult(wire) }))
  )
}
const decodeDocument = S.decodeUnknownResult(S.toCodecJson(DocumentFields.check(parts.checks)))
const text = {
  extractor: { name: "utf8", version: "1" },
  locator: "documents/office-action.txt",
  normalizationVersion: "raw/1",
  scopeRef: "matter:example",
  sourceDigest: "sha256:f9f36e4b907305c0ee611ba089d5aeccfe3f61c6c899b128582d445ed63a6295",
  sourceRef: "source:office-action",
  textDigest: "sha256:be31c93675d4c936f69624f66ed528d75b87713f05a242eea1febcc0ea27251a"
}

it("accepts an empty annotation document over a known capture", () => {
  const decoded = decodeDocument({ text, anchors: [], annotations: [], attribution: [] }).pipe(Result.getOrThrow)
  expect(decoded.text.scopeRef).toBe(text.scopeRef)
  expect(HashMap.size(decoded.annotations)).toBe(0)
})

it("rejects a generation whose annotation is absent", () => {
  const content = "sha256:8a816f6d07f571cb31aba23d9650d0cb67c72ce6832c12b6c89f388b6fd9ddb9"
  const generation = {
    content,
    activity: "sha256:2a2b259a63e6402ee336c2e1d4f1023b98bee9880bfa586fface844bca277388",
    run: "sha256:e1303854ed5d9fddcba55d0d0ae4e4dd5d9ca20c4e4738e0ba643f5696575acd"
  }
  const wire = { text, anchors: [], annotations: [], attribution: [[content, [generation]]] }
  const decoded = DocumentFields.JsonValue.decodeResult(wire).pipe(Result.getOrThrow)
  expect(HashMap.size(decoded.attribution)).toBe(1)
  assertFailure(Result.mapError(decodeDocument(wire), S.isSchemaError), true)
})

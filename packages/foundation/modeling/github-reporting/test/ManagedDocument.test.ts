import { assert, describe, it } from "@effect/vitest"
import { assertFalse, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { ManagedDocument, ManagedDocumentError, ManagedDocumentSource } from "@beep/github-reporting/ManagedDocument"

const NS = "savvy-web"
const KEY = "release-validation"

type RegionEntry = readonly [key: string, content: string, meta?: Readonly<Record<string, string>>]

const fresh = (): ManagedDocument => Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY }))

const apply: {
  (entries: ReadonlyArray<RegionEntry>): (doc: ManagedDocument) => ManagedDocument
  (doc: ManagedDocument, entries: ReadonlyArray<RegionEntry>): ManagedDocument
} = dual(2, (doc: ManagedDocument, entries: ReadonlyArray<RegionEntry>): ManagedDocument =>
  Result.getOrThrow(doc.withRegionsResult(entries))
)

const failureOf = (result: Result.Result<ManagedDocument, ManagedDocumentError>): ManagedDocumentError =>
  Result.match(result, {
    onFailure: (failure) => failure,
    onSuccess: () => assert.fail("expected a typed failure")
  })

const marker: {
  (region: string): (kind: "BEGIN" | "END") => string
  (kind: "BEGIN" | "END", region: string): string
} = dual(
  2,
  (kind: "BEGIN" | "END", region: string): string => `<!-- --- ${kind} ${NS}.${KEY}.${region} MANAGED REGION --- -->`
)

describe("ManagedDocument", () => {
  it("the source schema preserves plain objects, arbitrary identity strings and optional text", () => {
    for (const input of [
      { namespace: NS, key: KEY },
      { namespace: NS, key: KEY, text: "" },
      { namespace: NS, key: KEY, text: "human\r\ntext" },
      { namespace: "", key: "invalid.name" }
    ]) {
      const source: ManagedDocumentSource.Encoded = input
      const decoded = Result.getOrThrow(ManagedDocumentSource.decodeResult(source))
      assert.deepStrictEqual<ManagedDocumentSource.Encoded>(decoded, source)
      assert.deepStrictEqual(Result.getOrThrow(ManagedDocumentSource.encodeResult(decoded)), source)
    }
    assertFalse(ManagedDocumentSource.is({ namespace: NS }))
    assertFalse(ManagedDocumentSource.is({ namespace: NS, key: KEY, text: null }))
    assertFalse(ManagedDocumentSource.is({ namespace: NS, key: KEY, text: undefined }))
    assertFalse(ManagedDocumentSource.is({ namespace: 1, key: KEY }))
  })

  describe("create-or-update", () => {
    it("a fresh document gains its regions and exactly one sentinel", () => {
      const doc = apply(fresh(), [
        ["header", "## Validating Release"],
        ["body", ""],
        ["footer", "generated"]
      ])
      assert.include(doc.text, marker("BEGIN", "header"))
      assert.include(doc.text, marker("END", "footer"))
      assert.strictEqual(Str.split(doc.text, doc.sentinel).length - 1, 1, "exactly one sentinel")
      assert.deepStrictEqual(doc.region("header"), O.some("## Validating Release"))
      assert.deepStrictEqual(doc.region("body"), O.some(""))
      assert.deepStrictEqual(doc.region("missing"), O.none())
    })

    it("re-parsing rendered text reads the same regions back — no branch on existence", () => {
      const first = apply(fresh(), [["header", "v1"]])
      const reread = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: first.text }))
      assert.deepStrictEqual(reread.region("header"), O.some("v1"))
      assert.deepStrictEqual(
        A.map(reread.regions, (entry) => entry.key),
        ["header"]
      )
    })

    it("applying identical regions is byte-identical — the compare-and-skip contract", () => {
      const doc = apply(fresh(), [
        ["header", "same"],
        ["footer", "same too"]
      ])
      const again = apply(doc, [
        ["header", "same"],
        ["footer", "same too"]
      ])
      assert.strictEqual(again.text, doc.text)
    })
  })

  describe("replacement, never appending", () => {
    it("a second application replaces the region in place", () => {
      const v1 = apply(fresh(), [["header", "state: pass"]])
      const v2 = apply(v1, [["header", "state: fail"]])
      assert.deepStrictEqual(v2.region("header"), O.some("state: fail"))
      assert.notInclude(v2.text, "state: pass", "the stale render must be gone")
      assert.strictEqual(Str.split(v2.text, marker("BEGIN", "header")).length - 1, 1, "one region, not two")
    })

    it("regions not named in a call are left exactly as they are", () => {
      const both = apply(fresh(), [
        ["header", "the table"],
        ["footer", "the run link"]
      ])
      const updated = apply(both, [["header", "the NEW table"]])
      assert.deepStrictEqual(updated.region("header"), O.some("the NEW table"))
      assert.deepStrictEqual(updated.region("footer"), O.some("the run link"))
    })
  })

  describe("human content", () => {
    it("bytes outside managed regions survive regeneration", () => {
      const seeded = apply(fresh(), [["notes", "generated notes"]])
      const edited = `A human wrote this line.\n\n${seeded.text}\nAnd this trailing thought.`
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: edited }))
      const regenerated = apply(doc, [["notes", "regenerated notes"]])
      assert.include(regenerated.text, "A human wrote this line.")
      assert.include(regenerated.text, "And this trailing thought.")
      assert.deepStrictEqual(regenerated.region("notes"), O.some("regenerated notes"))
    })

    it("a hand-written body without a sentinel is adopted, not clobbered", () => {
      const human = "This PR body was written by a person."
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: human }))
      const managed = apply(doc, [["squash", "```proposed-squash-commit\nrelease: 2.0.0\n```"]])
      assert.include(managed.text, human)
      assert.include(managed.text, doc.sentinel)
      assert.deepStrictEqual(managed.region("squash"), O.some("```proposed-squash-commit\nrelease: 2.0.0\n```"))
    })

    it("another document's regions in the same text are preserved and never reported", () => {
      const foreign = A.join("\n")([
        "<!-- --- BEGIN other-tool.status.header MANAGED REGION --- -->",
        "someone else's block",
        "<!-- --- END other-tool.status.header MANAGED REGION --- -->"
      ])
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: foreign }))
      assert.deepStrictEqual(doc.regions, [])
      const ours = apply(doc, [["header", "our block"]])
      assert.include(ours.text, "someone else's block")
      assert.deepStrictEqual(ours.region("header"), O.some("our block"))
    })

    it("a CRLF document stays CRLF", () => {
      const crlf = "human first line\r\nhuman second line\r\n"
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: crlf }))
      const managed = apply(doc, [["header", "row one"]])
      assert.include(managed.text, "human first line\r\nhuman second line")
      assert.include(managed.text, `${marker("BEGIN", "header")}\r\n`)
    })
  })

  describe("typed refusals — every kind fires", () => {
    it("UnterminatedRegion", () => {
      const text = `${marker("BEGIN", "header")}\ncontent`
      const error = failureOf(ManagedDocument.parseResult({ namespace: NS, key: KEY, text }))
      assert.strictEqual(error.kind, "UnterminatedRegion")
      assert.strictEqual(error.markerLine, 1)
    })

    it("OrphanedEnd", () => {
      const error = failureOf(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: marker("END", "x") }))
      assert.strictEqual(error.kind, "OrphanedEnd")
    })

    it("OverlappingRegions", () => {
      const text = A.join([marker("BEGIN", "a"), marker("BEGIN", "b"), marker("END", "a"), marker("END", "b")], "\n")
      const error = failureOf(ManagedDocument.parseResult({ namespace: NS, key: KEY, text }))
      assert.strictEqual(error.kind, "OverlappingRegions")
    })

    it("DuplicateRegion", () => {
      const block = A.join([marker("BEGIN", "a"), "x", marker("END", "a")], "\n")
      const error = failureOf(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: `${block}\n${block}` }))
      assert.strictEqual(error.kind, "DuplicateRegion")
    })

    it("MarkerInContent — content that would move a region boundary is refused", () => {
      const error = failureOf(fresh().withRegionsResult([["body", marker("END", "body")]]))
      assert.strictEqual(error.kind, "MarkerInContent")
      assert.strictEqual(error.key, "body", "the key is the consumer's region key, not the wire key")
    })

    it.each(["", "Human notes\n"])("TrailingCarriageReturn fails through Result for LF text %j", (text) => {
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text }))
      const error = failureOf(doc.withRegionsResult([["body", "hello\r"]]))
      assert.instanceOf(error, ManagedDocumentError)
      assert.strictEqual(error.kind, "TrailingCarriageReturn")
      assert.strictEqual(error.key, "body")
      assert.strictEqual(
        error.message,
        'Region content ends in a bare carriage return that LF rendering cannot preserve for region "body"'
      )
      assertTrue(ManagedDocumentError.is(error))
      assert.strictEqual(doc.text, text, "the refused update preserves the source document")
    })

    it("DuplicateDeclaration — two intentions for one region in one call", () => {
      const error = failureOf(
        fresh().withRegionsResult([
          ["header", "first"],
          ["header", "second"]
        ])
      )
      assert.strictEqual(error.kind, "DuplicateDeclaration")
      assert.strictEqual(error.key, "header")
    })

    it("every kind renders a message naming the region", () => {
      const error = ManagedDocumentError.make({ kind: "MarkerInContent", key: "body" })
      assert.include(error.message, 'region "body"')
      const structural = ManagedDocumentError.make({ kind: "UnterminatedRegion", markerLine: 3 })
      assert.include(structural.message, "line 3")
    })

    it("the marker line is markerLine, not the engine-owned Error line property", () => {
      const located = ManagedDocumentError.make({ kind: "OrphanedEnd", markerLine: 2 })
      const fields: Readonly<Record<string, unknown>> = Struct.assign({}, located)
      assert.include(R.keys(fields), "markerLine")
      assert.notInclude(
        R.keys(fields),
        "line",
        "JavaScriptCore defines line on every Error, so Bun would render an absent line as the construction site and hide a present one from Object.keys"
      )
      assert.strictEqual(located.message, "Region end marker closes no open region at line 2")
      const unlocated = ManagedDocumentError.make({ kind: "OrphanedEnd" })
      assert.isUndefined(unlocated.markerLine)
      assert.strictEqual(unlocated.message, "Region end marker closes no open region")
    })
  })

  describe("region metadata", () => {
    it("meta round-trips verbatim through triples, regions and entry", () => {
      const meta = { at: "2024-01-01T00:00:00Z", runId: "42" }
      const doc = apply(fresh(), [["header", "the table", meta]])
      assert.deepStrictEqual(
        A.map(doc.regions, (region) => ({ key: region.key, meta: region.meta })),
        [{ key: "header", meta }]
      )
      assert.deepStrictEqual(doc.entry("header"), O.some({ content: "the table", meta }))
      assert.deepStrictEqual(doc.entry("missing"), O.none())
      assert.deepStrictEqual(
        doc.region("header"),
        O.some("the table"),
        "addressability is untouched: content-only reads see the same region"
      )
      const reread = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: doc.text }))
      assert.deepStrictEqual(
        reread.entry("header"),
        O.some({ content: "the table", meta }),
        "a re-parse of the rendered text reads the same metadata back"
      )
    })

    it("a two-tuple keeps today's behavior exactly, reporting empty meta", () => {
      const doc = apply(fresh(), [["header", "plain"]])
      assert.include(doc.text, marker("BEGIN", "header"))
      assert.deepStrictEqual(doc.entry("header"), O.some({ content: "plain", meta: {} }))
      const withEmpty = apply(fresh(), [["header", "plain", {}]])
      assert.strictEqual(withEmpty.text, doc.text, "a triple with empty meta renders the identical document")
    })

    it("meta survives a write by a party that does not know about it", () => {
      const meta = { owner: "run-a" }
      const seeded = apply(fresh(), [
        ["header", "the table", meta],
        ["footer", "the link"]
      ])
      const updatedFooterOnly = apply(seeded, [["footer", "the NEW link"]])
      assert.deepStrictEqual(updatedFooterOnly.entry("header"), O.some({ content: "the table", meta }))
      assert.deepStrictEqual(updatedFooterOnly.region("footer"), O.some("the NEW link"))
    })

    it("applying identical triples is byte-identical — suppression holds with meta", () => {
      const meta = { at: "2024-01-01T00:00:00Z", runId: "42" }
      const doc = apply(fresh(), [["header", "same", meta]])
      const again = apply(doc, [["header", "same", meta]])
      assert.strictEqual(again.text, doc.text)
    })

    it("InvalidAttribute — a bad meta name fails typed, naming region and attribute", () => {
      const error = failureOf(fresh().withRegionsResult([["header", "x", { "bad name": "v" }]]))
      assert.strictEqual(error.kind, "InvalidAttribute")
      assert.strictEqual(error.key, "header", "the key is the consumer's region key, not the wire key")
      assert.strictEqual(error.attribute, "bad name")
      assert.include(error.message, 'attribute "bad name"')
    })

    it("InvalidAttribute — a value carrying a quote or a line break fails typed", () => {
      for (const value of ['say "hi"', "one\ntwo"]) {
        const error = failureOf(fresh().withRegionsResult([["header", "x", { note: value }]]))
        assert.strictEqual(error.kind, "InvalidAttribute")
        assert.strictEqual(error.attribute, "note")
      }
    })
  })

  describe("sentinel", () => {
    it.each([
      ["empty text", "", "", "\n"],
      ["unterminated human text", "human", "\n", "\n"],
      ["one trailing LF", "human\n", "", "\n"],
      ["three trailing LFs", "human\n\n\n", "", "\n"],
      ["one trailing CRLF", "human\r\n", "", "\r\n"],
      ["three trailing CRLFs", "human\r\n\r\n\r\n", "", "\r\n"],
      ["whitespace without a newline", " \t", "\n", "\n"],
      ["whitespace with LF", " \t\n", "", "\n"],
      ["whitespace with CRLF", " \t\r\n", "", "\r\n"],
      ["only LFs", "\n\n\n", "", "\n"],
      ["only CRLFs", "\r\n\r\n\r\n", "", "\r\n"],
      ["trailing whitespace after LF", "human\n \t", "\n", "\n"],
      ["trailing whitespace after CRLF", "human\r\n \t", "\r\n", "\r\n"]
    ])("adopting %s with no regions preserves every existing byte", (_label, human, separator, eol) => {
      const doc = Result.getOrThrow(ManagedDocument.parseResult({ namespace: NS, key: KEY, text: human }))
      const managed = apply(doc, [])
      assert.strictEqual(managed.text, `${human}${separator}${doc.sentinel}${eol}`)
      assert.deepStrictEqual(managed.regions, [])
      assert.strictEqual(apply(managed, []).text, managed.text, "adoption is byte-identical on repeat")
    })

    it("matches the CommentMarker rendering for the same namespace and key", () => {
      assert.strictEqual(fresh().sentinel, `<!-- ${NS}:${KEY} -->`)
      const doc = apply(fresh(), [["header", "x"]])
      assertTrue(doc.matches(doc.text))
      assertFalse(doc.matches("no marker here"))
    })
  })

  describe("the Effect variants", () => {
    it.effect(
      "TrailingCarriageReturn stays in the typed Effect error channel",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ManagedDocumentError | ManagedDocument> {
        const doc = yield* ManagedDocument.parse({ namespace: NS, key: KEY, text: "Human notes\n" })
        const error = yield* Effect.flip(doc.withRegions([["body", "hello\r"]]))
        assert.instanceOf(error, ManagedDocumentError)
        assert.strictEqual(error.kind, "TrailingCarriageReturn")
        assert.strictEqual(error.key, "body")
      })
    )

    it.effect(
      "parse and withRegions succeed through the Effect channel",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ManagedDocumentError> {
        const doc = yield* ManagedDocument.parse({ namespace: NS, key: KEY })
        const next = yield* doc.withRegions([["header", "v1"]])
        assert.deepStrictEqual(next.region("header"), O.some("v1"))
        assertTrue(next.matches(next.text))
      })
    )

    it.effect(
      "both keep the TYPED error channel — a wrapper regression would defect instead",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, ManagedDocumentError | ManagedDocument> {
        const parseError = yield* Effect.flip(
          ManagedDocument.parse({
            namespace: NS,
            key: KEY,
            text: `${marker("BEGIN", "header")}\nnever closed`
          })
        )
        assert.instanceOf(parseError, ManagedDocumentError)
        assert.strictEqual(parseError.kind, "UnterminatedRegion")

        const doc = yield* ManagedDocument.parse({ namespace: NS, key: KEY })
        const applyError = yield* Effect.flip(doc.withRegions([["body", marker("BEGIN", "body")]]))
        assert.instanceOf(applyError, ManagedDocumentError)
        assert.strictEqual(applyError.kind, "MarkerInContent")
      })
    )
  })

  describe("JSON Schema export", () => {
    it("namespace and key share an identified and documented name-part check", () => {
      for (const field of [ManagedDocument.fields.namespace, ManagedDocument.fields.key]) {
        const annotations = S.resolveAnnotations(field)
        assert.strictEqual(annotations?.identifier, "@beep/github-reporting/NamePart")
        assert.strictEqual(
          annotations?.description,
          "Letters, digits, dashes and underscores, starting alphanumeric; dots are excluded to keep marker keys unambiguous."
        )
      }
      assert.strictEqual(
        S.resolveAnnotationsKey(ManagedDocument.fields.namespace)?.description,
        "Whose document this is."
      )
      assert.strictEqual(
        S.resolveAnnotationsKey(ManagedDocument.fields.key)?.description,
        "Which document, within that namespace."
      )
    })

    it("namespace and key export their name-part pattern", () => {
      const document = S.toJsonSchemaDocument(ManagedDocument)
      assert.nestedPropertyVal(
        document,
        "definitions.@beep/github-reporting/NamePart.pattern",
        "^[A-Za-z0-9][A-Za-z0-9_-]*$"
      )
    })
  })
})

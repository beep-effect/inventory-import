import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { SectionId } from "@beep/managed-section/Section"
import { Eol, SectionDialect } from "@beep/managed-section/SectionDialect"
import { SectionDocument, SectionParseError, SectionReconciliation } from "@beep/managed-section/SectionDocument"
import { CheckOutcome, SyncOutcome } from "@beep/managed-section/SectionOutcome"

import { ReconcileInput, ReconcileOutput } from "../src/internal/reconcile.ts"
import {
  SCAN_FAILURE_REASONS,
  ScanFailed,
  ScanFailure,
  ScanFailureReason,
  ScanResult,
  scan
} from "../src/internal/scan.ts"
import { begin, block, crlf, end, id, lines, parse, parseFailure, section } from "./fixtures.ts"
import { fcRuns } from "./support/fcRuns.ts"

describe("SectionDocument.parseResult", () => {
  describe("locating sections", () => {
    it("finds nothing in a document with no markers", () => {
      const doc = parse("just some user text\n")
      assert.lengthOf(doc.sections, 0)
    })

    it("finds a section and captures its content exactly", () => {
      const doc = parse(lines("header", block("example-tool", "echo hi"), "footer", ""))
      assert.lengthOf(doc.sections, 1)
      assert.strictEqual(doc.sections[0]?.section.content, "echo hi")
      assert.strictEqual(doc.sections[0]?.section.key, "example-tool")
    })

    it("reports the span so the block can be sliced back out verbatim", () => {
      const text = lines("header", block("example-tool", "body"), "footer", "")
      const doc = parse(text)
      const placed = doc.sections[0]
      assert.isDefined(placed)
      assert.strictEqual(Str.slice(placed.start, placed.end)(text), block("example-tool", "body"))
    })

    it("reports a 1-based line for the begin marker", () => {
      const doc = parse(lines("one", "two", block("example-tool", "body"), ""))
      assert.strictEqual(doc.sections[0]?.line, 3)
    })

    it("finds sections in document order, across comment styles", () => {
      const text = lines(
        block("first", "a"),
        "",
        "<!-- --- BEGIN second MANAGED SECTION --- -->",
        "b",
        "<!-- --- END second MANAGED SECTION --- -->",
        ""
      )
      const doc = parse(text)
      assert.deepStrictEqual(
        A.map(doc.sections, (placed) => placed.section.key),
        ["first", "second"]
      )
    })

    it("preserves empty content through a round trip", () => {
      const doc = parse(block("example-tool", ""))
      assert.strictEqual(doc.sections[0]?.section.content, "")
    })

    it("keeps interior blank lines, stripping only the boundary line breaks", () => {
      const doc = parse(block("example-tool", "a\n\nb"))
      assert.strictEqual(doc.sections[0]?.section.content, "a\n\nb")
    })

    it("does not treat prose mentioning the phrase as a marker", () => {
      const doc = parse("this MANAGED SECTION is prose\n")
      assert.lengthOf(doc.sections, 0)
    })

    it("ignores a marker whose comment style the dialect does not recognize", () => {
      const narrow = SectionDialect.make({ phrase: "MANAGED SECTION", styles: [CommentStyle.slash] })
      const doc = parse(block("example-tool", "body"), narrow)
      assert.lengthOf(doc.sections, 0)
    })
  })

  describe("line endings", () => {
    it("detects LF", () => {
      assert.strictEqual(parse("a\nb\n").eol, "\n")
    })

    it("detects CRLF", () => {
      assert.strictEqual(parse(crlf("a\nb\n")).eol, "\r\n")
    })

    it("finds sections in a CRLF document", () => {
      const doc = parse(crlf(lines("header", block("example-tool", "echo hi"), "")))
      assert.lengthOf(doc.sections, 1)
    })

    it("normalizes parsed content to LF so comparison is honest", () => {
      const doc = parse(crlf(lines(block("example-tool", "a\nb"), "")))
      assert.strictEqual(doc.sections[0]?.section.content, "a\nb")
    })
  })

  describe("ambiguity fails typed", () => {
    it("rejects a begin marker with no end", () => {
      const error = parseFailure(lines("header", begin("example-tool"), "body", ""))
      assertTrue(SectionParseError.is(error))
      assert.strictEqual(error.reason, "UnterminatedSection")
      assert.strictEqual(error.line, 2)
      assert.strictEqual(error.key, "example-tool")
    })

    it("rejects an end marker with no begin", () => {
      const error = parseFailure(lines("header", end("example-tool"), ""))
      assert.strictEqual(error.reason, "OrphanedEnd")
      assert.strictEqual(error.line, 2)
    })

    it("rejects an end marker that does not close what is open", () => {
      const error = parseFailure(lines(begin("a"), "body", end("b"), ""))
      assert.strictEqual(error.reason, "OrphanedEnd")
      assert.strictEqual(error.key, "b")
    })

    it("rejects a begin marker inside another section", () => {
      const error = parseFailure(lines(begin("a"), begin("b"), end("b"), end("a"), ""))
      assert.strictEqual(error.reason, "OverlappingSections")
      assert.strictEqual(error.line, 2)
      assert.strictEqual(error.key, "b")
    })

    it("rejects two sections with the same identity", () => {
      const error = parseFailure(lines(block("dup", "one"), block("dup", "two"), ""))
      assert.strictEqual(error.reason, "DuplicateSection")
      assert.strictEqual(error.key, "dup")
      assert.strictEqual(error.line, 4, "points at the second occurrence")
    })

    it("allows the same key under two different comment styles", () => {
      const text = lines(
        block("shared", "hash"),
        "// --- BEGIN shared MANAGED SECTION ---",
        "slash",
        "// --- END shared MANAGED SECTION ---",
        ""
      )
      assert.lengthOf(parse(text).sections, 2)
    })
  })

  describe("parse — the Effect twin", () => {
    it.effect(
      "succeeds with the same document the primitive returns",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SectionParseError> {
        const text = lines(block("example-tool", "body"), "")
        const viaEffect = yield* SectionDocument.parse(text)
        assert.isTrue(Eq.equals(viaEffect, parse(text)))
      })
    )

    it.effect(
      "fails through the typed channel, never as a defect",
      Effect.fnUntraced(function* (): Effect.fn.Return<void, SectionDocument> {
        const error = yield* Effect.flip(SectionDocument.parse(begin("example-tool")))
        assertTrue(SectionParseError.is(error))
        assert.strictEqual(error.reason, "UnterminatedSection")
      })
    )
  })

  describe("read / has", () => {
    const doc = parse(lines(block("example-tool", "echo hi"), ""))

    it("reads a present section", () => {
      const found = doc.read(id("example-tool"))
      assertSome(found, O.getOrThrow(found))
      assert.strictEqual(O.getOrThrow(found).content, "echo hi")
    })

    it("answers none for an absent section", () => {
      assertNone(doc.read(id("other")))
    })

    it("does not match a different comment style", () => {
      const slash = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.slash })
      assertNone(doc.read(slash))
    })

    it("is case-sensitive", () => {
      assertNone(doc.read(id("EXAMPLE-TOOL")))
    })

    it("has answers the same question as read", () => {
      assert.isTrue(doc.has(id("example-tool")))
      assert.isFalse(doc.has(id("other")))
    })
  })

  describe("check", () => {
    const doc = parse(lines(block("example-tool", "echo hi"), ""))

    it("reports Absent for a section that is not there", () => {
      const outcome = doc.check(section("other", "x"))
      assertTrue(CheckOutcome.$is("Absent")(outcome))
    })

    it("reports UpToDate for identical content", () => {
      assertTrue(CheckOutcome.$is("UpToDate")(doc.check(section("example-tool", "echo hi"))))
    })

    it("reports Drifted with both sides for changed content", () => {
      const outcome = doc.check(section("example-tool", "echo bye"))
      if (!CheckOutcome.$is("Drifted")(outcome)) {
        assert.fail("expected Drifted outcome")
      }
      assert.strictEqual(outcome.onDisk.content, "echo hi")
      assert.strictEqual(outcome.expected.content, "echo bye")
    })

    it("reports drift for a whitespace-only change", () => {
      assertTrue(CheckOutcome.$is("Drifted")(doc.check(section("example-tool", "  echo hi"))))
    })

    it("is line-ending agnostic, so a CRLF document does not drift forever", () => {
      const crlfDoc = parse(crlf(lines(block("example-tool", "echo hi"), "")))
      assertTrue(CheckOutcome.$is("UpToDate")(crlfDoc.check(section("example-tool", "echo hi"))))
    })

    it("normalizes the DECLARED side too, so CRLF content does not drift against an LF document", () => {
      const lfDoc = parse(lines(block("example-tool", "a\nb"), ""))
      assertTrue(CheckOutcome.$is("UpToDate")(lfDoc.check(section("example-tool", "a\r\nb"))))
    })
  })

  describe("remove", () => {
    it("answers none when the section is not present", () => {
      assertNone(parse("nothing here\n").remove(id("example-tool")))
    })

    it("drops the block and collapses the surrounding blank lines", () => {
      const doc = parse(lines("header", "", block("example-tool", "body"), "", "footer", ""))
      const next = O.getOrThrow(doc.remove(id("example-tool")))
      assert.strictEqual(next, lines("header", "", "footer", ""))
    })

    it("does not accumulate gaps across repeated removals", () => {
      const doc = parse(lines("header", "", block("a", "1"), "", block("b", "2"), "", "footer", ""))
      const once = O.getOrThrow(doc.remove(id("a")))
      const twice = O.getOrThrow(parse(once).remove(id("b")))
      assert.strictEqual(twice, lines("header", "", "footer", ""))
    })

    it("leaves a lone section's file empty rather than newline-littered", () => {
      const doc = parse(`${block("only", "body")}\n`)
      assert.strictEqual(O.getOrThrow(doc.remove(id("only"))), "")
    })

    it("preserves the document's line endings", () => {
      const doc = parse(crlf(lines("header", "", block("example-tool", "body"), "", "footer", "")))
      const next = O.getOrThrow(doc.remove(id("example-tool")))
      assert.strictEqual(next, crlf(lines("header", "", "footer", "")))
    })
  })
})

describe("SectionDocument review regressions", () => {
  it("reads a first-line BEGIN after the BOM and preserves its bytes on reconciliation", () => {
    for (const eol of Eol.literals) {
      const text = `\uFEFF${A.join([begin("tool"), "old", end("tool"), "footer", ""], eol)}`
      const doc = parse(text)
      assert.strictEqual(doc.text, text)
      assert.strictEqual(doc.eol, eol)
      assert.strictEqual(doc.sections[0]?.start, 1)
      assert.strictEqual(doc.sections[0]?.line, 1)
      assert.strictEqual(O.getOrThrow(doc.read(id("tool"))).content, "old")
      const same = Result.match(doc.reconcile([section("tool", "old")]), {
        onFailure: () => assert.fail("BOM document must reconcile"),
        onSuccess: (value) => value
      })
      assert.strictEqual(same.text, text)
      assert.isFalse(same.changed)
      const updated = Result.match(doc.reconcile([section("tool", "new")]), {
        onFailure: () => assert.fail("BOM document must update"),
        onSuccess: (value) => value
      })
      assert.strictEqual(updated.text, `\uFEFF${A.join([begin("tool"), "new", end("tool"), "footer", ""], eol)}`)
    }
  })

  it.effect(
    "parses a BOM-prefixed section through the Effect primitive",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, SectionParseError> {
      const doc = yield* SectionDocument.parse(`\uFEFF${block("tool", "body")}`)
      assert.strictEqual(O.getOrThrow(doc.read(id("tool"))).content, "body")
      assertTrue(CheckOutcome.$is("UpToDate")(doc.check(section("tool", "body"))))
    })
  )

  it("does not treat an interior BOM as a first-line BOM", () => {
    const error = parseFailure(`header\n\uFEFF${block("tool", "body")}`)
    assert.strictEqual(error.reason, "OrphanedEnd")
  })

  it("checks CRLF declarations against their render without immediate drift", () => {
    const expected = section("tool", "a\r\nb")
    for (const eol of Eol.literals) {
      const rendered = Result.match(SectionDialect.default.render(expected, eol), {
        onFailure: () => assert.fail("CRLF content must render"),
        onSuccess: (value) => value
      })
      const doc = parse(rendered)
      assert.strictEqual(O.getOrThrow(doc.read(expected.id)).content, "a\nb")
      assertTrue(CheckOutcome.$is("UpToDate")(doc.check(expected)))
      const reconciled = Result.match(doc.reconcile([expected]), {
        onFailure: () => assert.fail("rendered document must reconcile"),
        onSuccess: (value) => value
      })
      assert.strictEqual(reconciled.text, rendered)
      assert.isFalse(reconciled.changed)
    }
  })

  it("shares reconciliation schema authority and retains plain required fields", () => {
    assert.strictEqual(SectionReconciliation, ReconcileOutput)
    const doc = parse(block("tool", "body"))
    const input = {
      text: doc.text,
      placed: doc.sections,
      declared: [section("tool", "body")],
      dialect: doc.dialect,
      eol: doc.eol
    }
    assert.isTrue(S.is(ReconcileInput)(input))
    for (const key of R.keys(input)) {
      const incomplete = R.remove(input, key)
      assert.isFalse(S.is(ReconcileInput)(incomplete))
    }
    assert.isFalse(S.is(ReconcileInput)({ ...input, eol: "\r" }))
    const reconciled = Result.match(doc.reconcile(input.declared), {
      onFailure: () => assert.fail("valid input must reconcile"),
      onSuccess: (value) => value
    })
    assert.strictEqual(Object.getPrototypeOf(reconciled), Object.prototype)
    assert.isTrue(S.is(SectionReconciliation)(reconciled))
    for (const value of [
      { text: "", outcomes: [] },
      { text: "", changed: false },
      { outcomes: [], changed: false }
    ]) {
      assert.isFalse(S.is(SectionReconciliation)(value))
    }
    for (const eol of Eol.literals) {
      const rawDoc = { text: doc.text, dialect: doc.dialect, sections: doc.sections, eol }
      assert.isTrue(SectionDocument.is(SectionDocument.make(rawDoc)))
      assertSuccess(SectionDocument.decodeResult(rawDoc), Result.getOrThrow(SectionDocument.decodeResult(rawDoc)))
    }
    const invalidDoc = { text: doc.text, dialect: doc.dialect, sections: doc.sections, eol: "\r" }
    assertFailure(
      SectionDocument.decodeUnknownResult(invalidDoc),
      SectionDocument.decodeUnknownResult(invalidDoc).pipe(Result.getFailure, O.getOrThrow)
    )
  })

  it("retains scan result discriminants and the required undefined-capable failure key", () => {
    assert.strictEqual(SCAN_FAILURE_REASONS, ScanFailureReason.literals)
    for (const reason of SCAN_FAILURE_REASONS) {
      const failure = ScanFailure.make({ reason, line: 1, key: undefined })
      assert.isTrue(S.is(ScanFailure)(failure))
      assert.isTrue(S.is(ScanResult)(ScanFailed.make({ ok: false, failure })))
      assert.isTrue(S.is(SectionParseError.fields.reason)(reason))
      assert.isFalse(S.is(ScanFailure)({ reason, line: 1 }))
    }
    assert.isFalse(S.is(ScanFailureReason)("unknown"))
    assert.isFalse(S.is(ScanResult)({ ok: true }))
    assert.isFalse(S.is(ScanResult)({ ok: false }))
    assert.isFalse(S.is(ScanResult)({ ok: "true", sections: [] }))
    for (const text of ["", block("tool", "body"), begin("tool"), end("tool")]) {
      const result = scan(text, SectionDialect.default)
      assert.strictEqual(Object.getPrototypeOf(result), Object.prototype)
      assert.isTrue(S.is(ScanResult)(result))
      if (!result.ok) assert.strictEqual(Object.getPrototypeOf(result.failure), Object.prototype)
    }
  })

  it("preserves all outcome Data constructors, payloads, equality and matcher APIs", () => {
    const before = section("tool", "old")
    const after = section("tool", "new")
    const syncOracle = Data.taggedEnum<SyncOutcome>()
    const checkOracle = Data.taggedEnum<CheckOutcome>()
    const syncPairs = [
      ["Created", SyncOutcome.Created({ section: after }), syncOracle.Created({ section: after })],
      ["Updated", SyncOutcome.Updated({ before, after }), syncOracle.Updated({ before, after })],
      ["Unchanged", SyncOutcome.Unchanged({ section: after }), syncOracle.Unchanged({ section: after })]
    ] as const
    const checkPairs = [
      ["Absent", CheckOutcome.Absent({ id: before.id }), checkOracle.Absent({ id: before.id })],
      ["UpToDate", CheckOutcome.UpToDate({ section: after }), checkOracle.UpToDate({ section: after })],
      [
        "Drifted",
        CheckOutcome.Drifted({ onDisk: before, expected: after }),
        checkOracle.Drifted({ onDisk: before, expected: after })
      ]
    ] as const
    assert.isTrue(S.isSchema(SyncOutcome))
    assert.isTrue(S.isSchema(CheckOutcome))
    for (const [tag, actual, oracle] of syncPairs) {
      assert.deepStrictEqual(actual, oracle)
      assert.strictEqual(Object.getPrototypeOf(actual), Object.getPrototypeOf(oracle))
      assert.isTrue(Eq.equals(actual, oracle))
      assert.isTrue(S.is(SyncOutcome)(actual))
      assert.isTrue(SyncOutcome.$is(tag)(actual))
      const cases = {
        Created: (value: { readonly section: typeof after }) => value.section,
        Updated: (value: { readonly after: typeof after }) => value.after,
        Unchanged: (value: { readonly section: typeof after }) => value.section
      }
      assert.strictEqual(SyncOutcome.$match(actual, cases), after)
      assert.strictEqual(SyncOutcome.$match(cases)(actual), after)
    }
    for (const [tag, actual, oracle] of checkPairs) {
      assert.deepStrictEqual(actual, oracle)
      assert.strictEqual(Object.getPrototypeOf(actual), Object.getPrototypeOf(oracle))
      assert.isTrue(Eq.equals(actual, oracle))
      assert.isTrue(S.is(CheckOutcome)(actual))
      assert.isTrue(CheckOutcome.$is(tag)(actual))
      const cases = {
        Absent: (value: { readonly id: typeof before.id }) => value.id.key,
        UpToDate: (value: { readonly section: typeof after }) => value.section.key,
        Drifted: (value: { readonly expected: typeof after }) => value.expected.key
      }
      assert.strictEqual(CheckOutcome.$match(actual, cases), "tool")
      assert.strictEqual(CheckOutcome.$match(cases)(actual), "tool")
    }
    assert.isFalse(SyncOutcome.$is("Updated")(syncPairs[0][1]))
    assert.isFalse(CheckOutcome.$is("Drifted")(checkPairs[0][1]))
    assert.isFalse(S.is(SyncOutcome)({ ...R.singleton("_tag", "Updated"), before }))
    assert.isFalse(S.is(CheckOutcome)({ ...R.singleton("_tag", "Drifted"), onDisk: before }))
  })
})

describe("SectionDocument round-2 regressions", () => {
  it("creates and reconciles sections containing BOM-prefixed marker-shaped content", () => {
    for (const marker of [begin("tool"), end("tool")]) {
      const expected = section("tool", `\uFEFF${marker}`)
      const first = Result.getOrThrow(parse("header\n").reconcile([expected]))
      const doc = parse(first.text)
      assert.strictEqual(O.getOrThrow(doc.read(expected.id)).content, expected.content)
      assertTrue(CheckOutcome.$is("UpToDate")(doc.check(expected)))
      const second = Result.getOrThrow(doc.reconcile([expected]))
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
    }
  })

  it("refuses the complete LF reconciliation batch on trailing bare CR without changing the document", () => {
    const original = lines("header", block("tool", "old"), "footer", "")
    const doc = parse(original)
    const failure = Result.match(doc.reconcile([section("tool", "new"), section("later", "a\r")]), {
      onFailure: (error) => error,
      onSuccess: () => assert.fail("trailing CR must refuse LF reconciliation")
    })
    assert.strictEqual(failure.reason, "TrailingCarriageReturn")
    assert.strictEqual(failure.key, "later")
    assert.strictEqual(doc.text, original)
    assert.strictEqual(O.getOrThrow(doc.read(id("tool"))).content, "old")
    const expected = section("tool", "a\r")
    const first = Result.getOrThrow(parse("header\r\n").reconcile([expected]))
    const parsed = parse(first.text)
    assert.strictEqual(O.getOrThrow(parsed.read(expected.id)).content, "a\r")
    assertTrue(CheckOutcome.$is("UpToDate")(parsed.check(expected)))
    const second = Result.getOrThrow(parsed.reconcile([expected]))
    assert.strictEqual(second.text, first.text)
    assert.isFalse(second.changed)
  })

  it("preserves a leading BOM without introducing a gap when the first section is removed", () => {
    for (const eol of Eol.literals) {
      for (const footer of ["", `footer${eol}`]) {
        const original = `\uFEFF${A.join([begin("tool"), "body", end("tool"), "", footer], eol)}`
        const remainder = O.getOrThrow(parse(original).remove(id("tool")))
        assert.strictEqual(remainder, `\uFEFF${footer}`)
        assertNone(parse(remainder).remove(id("tool")))
        let text = remainder
        for (let count = 0; count < 3; count += 1) {
          const synced = Result.getOrThrow(parse(text).reconcile([section("tool", "body")]))
          const fixed = Result.getOrThrow(parse(synced.text).reconcile([section("tool", "body")]))
          assert.strictEqual(fixed.text, synced.text)
          assert.isFalse(fixed.changed)
          text = O.getOrThrow(parse(fixed.text).remove(id("tool")))
          assert.strictEqual(text, remainder)
        }
      }
      const middle = `\uFEFF${A.join(["header", "", begin("tool"), "body", end("tool"), "", "footer", ""], eol)}`
      assert.strictEqual(
        O.getOrThrow(parse(middle).remove(id("tool"))),
        `\uFEFF${A.join(["header", "", "footer", ""], eol)}`
      )
      const last = `\uFEFF${A.join(["header", "", begin("tool"), "body", end("tool"), ""], eol)}`
      assert.strictEqual(O.getOrThrow(parse(last).remove(id("tool"))), `\uFEFFheader${eol}`)
    }
  })
})

describe("SectionDocument schema-derived properties", () => {
  const runs = { arbitrary: fcRuns(100) }

  it.effect.prop(
    "scan failures and reconciliations survive an encode/decode round trip",
    [Arbitrary.schema(ScanFailure), Arbitrary.schema(SectionReconciliation)],
    ([failure, reconciliation]) =>
      Effect.sync(() => {
        const failureEncoded = Result.getOrThrow(S.encodeResult(ScanFailure)(failure))
        assert.isTrue(
          S.toEquivalence(ScanFailure)(Result.getOrThrow(S.decodeResult(ScanFailure)(failureEncoded)), failure)
        )
        const encoded = Result.getOrThrow(S.encodeResult(SectionReconciliation)(reconciliation))
        const decoded = Result.getOrThrow(S.decodeResult(SectionReconciliation)(encoded))
        assert.isTrue(S.toEquivalence(SectionReconciliation)(decoded, reconciliation))
        assert.isTrue(S.is(ScanResult)(ScanFailed.make({ ok: false, failure })))
      }),
    runs
  )
})

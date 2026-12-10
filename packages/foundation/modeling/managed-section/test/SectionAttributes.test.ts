import { assert, describe, it } from "@effect/vitest"
import { assertFailure, assertNone, assertSome, assertSuccess, assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import { dual, identity } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import type { Section } from "@beep/managed-section/Section"
import { SectionId } from "@beep/managed-section/Section"
import { SectionDialect, SectionRenderError } from "@beep/managed-section/SectionDialect"
import type { SectionDocument } from "@beep/managed-section/SectionDocument"
import { CheckOutcome } from "@beep/managed-section/SectionOutcome"
import { UnknownValue } from "@beep/schema/Wire"

import {
  ATTRIBUTE_NAME_PATTERN,
  AttributeName,
  AttributeValue,
  isValidAttributeName,
  isValidAttributeValue,
  parseAttributeRun
} from "../src/internal/attributes.ts"
import {
  begin,
  block,
  end,
  expectRender,
  expectRenderFailure,
  id,
  lines,
  parse,
  parseFailure,
  section
} from "./fixtures.ts"

const beginWith: {
  (key: string, run: string): string
  (run: string): (key: string) => string
} = dual(2, (key: string, run: string): string => `# --- BEGIN ${key} MANAGED SECTION ${run} ---`)

const blockWith = (options: { readonly key: string; readonly run: string; readonly content: string }): string =>
  A.join([beginWith(options.key, options.run), options.content, end(options.key)], "\n")

const reconcile: {
  (
    doc: SectionDocument,
    declared: ReadonlyArray<Section>
  ): ReturnType<SectionDocument["reconcile"]> extends Result.Result<infer A, infer _E> ? A : never
  (
    declared: ReadonlyArray<Section>
  ): (
    doc: SectionDocument
  ) => ReturnType<SectionDocument["reconcile"]> extends Result.Result<infer A, infer _E> ? A : never
} = dual(2, (doc: SectionDocument, declared: ReadonlyArray<Section>) =>
  Result.match(doc.reconcile(declared), {
    onFailure: (failure) => assert.fail(`expected reconciliation to succeed, got ${failure.reason}`),
    onSuccess: (reconciliation) => reconciliation
  })
)

describe("marker attributes: BEGIN-marker metadata counted in equality (real drift), never in which block a marker names", () => {
  describe("rendering", () => {
    it("emits attributes on the BEGIN marker in insertion order, END unchanged", () => {
      const text = expectRender(
        SectionDialect.default.render(id("example-tool").section("echo hi", { name: "value", other: "v2" }))
      )
      assert.strictEqual(
        text,
        lines(
          '# --- BEGIN example-tool MANAGED SECTION name="value" other="v2" ---',
          "echo hi",
          "# --- END example-tool MANAGED SECTION ---"
        )
      )
    })

    it("renders an empty attribute record exactly like a section without one", () => {
      const bare = expectRender(SectionDialect.default.render(id("k").section("x")))
      const empty = expectRender(SectionDialect.default.render(id("k").section("x", {})))
      assert.strictEqual(empty, bare)
      assert.strictEqual(Str.split("\n")(bare)[0], begin("k"))
    })
  })

  describe("round trip", () => {
    it("parses rendered attributes back verbatim, byte-identically", () => {
      const attrs = { owner: "example-tool", version: "1.2.3" }
      const first = reconcile(parse("user line\n"), [id("example-tool").section("echo hi", attrs)])
      const doc = parse(first.text)
      const found = doc.read(id("example-tool"))
      assertSome(found, O.getOrThrow(found))
      assert.deepStrictEqual(O.getOrThrow(found).attributes, attrs)
      const second = reconcile(doc, [id("example-tool").section("echo hi", attrs)])
      assert.strictEqual(
        second.text,
        first.text,
        "byte-identity proof: what was written is exactly what reads back, so nothing re-renders"
      )
      assert.isFalse(second.changed)
      assert.deepStrictEqual(A.map(second.outcomes, Struct.get("_tag")), ["Unchanged"])
    })

    it("round-trips a value containing the closing rule", () => {
      const attrs = { note: "a --- b" }
      const first = reconcile(parse(""), [id("k").section("x", attrs)])
      const found = parse(first.text).read(id("k"))
      assertSome(found, O.getOrThrow(found))
      assert.deepStrictEqual(O.getOrThrow(found).attributes, attrs)
      const second = reconcile(parse(first.text), [id("k").section("x", attrs)])
      assert.isFalse(second.changed)
    })

    it("parses an old marker without attributes to an empty record, byte-identically", () => {
      const text = lines("#!/bin/sh", block("example-tool", "echo hi"), "")
      const doc = parse(text)
      assert.deepStrictEqual(O.getOrThrow(doc.read(id("example-tool"))).attributes, {})
      const result = reconcile(doc, [section("example-tool", "echo hi")])
      assert.strictEqual(result.text, text)
      assert.isFalse(result.changed)
    })

    it("tolerates extra whitespace between pairs on read, normalizes on write", () => {
      const doc = parse(`${blockWith({ key: "k", run: 'a="1"   b="2"', content: "x" })}\n`)
      assert.deepStrictEqual(O.getOrThrow(doc.read(id("k"))).attributes, { a: "1", b: "2" })
      const result = reconcile(doc, [id("k").section("x", { a: "1", b: "2" })])
      assert.include(result.text, 'a="1" b="2"')
      assert.deepStrictEqual(A.map(result.outcomes, Struct.get("_tag")), ["Unchanged"])
    })
  })

  describe("equality", () => {
    it("treats an omitted record and an explicit empty one as the same section", () => {
      assert.isTrue(Eq.equals(id("k").section("x"), id("k").section("x", {})))
    })

    it("compares equal-but-reordered attributes equal — record equality, not order", () => {
      const forward = id("k").section("x", { a: "1", b: "2" })
      const reversed = id("k").section("x", { b: "2", a: "1" })
      assert.isTrue(Eq.equals(forward, reversed))
      assert.isFalse(
        Eq.equals(forward, id("k").section("x", { a: "1", b: "CHANGED" })),
        "discriminating control: a changed value must not compare equal"
      )
    })

    it("preserves attributes through withContent", () => {
      const original = id("k").section("x", { a: "1" })
      const rewritten = original.withContent("y")
      assert.deepStrictEqual(rewritten.attributes, { a: "1" })
      assert.strictEqual(rewritten.content, "y")
    })
  })

  describe("refusals", () => {
    it("refuses an attribute name outside the grammar, naming it", () => {
      for (const name of ["1bad", "bad name", "-x", "_x", ""]) {
        const error = expectRenderFailure(SectionDialect.default.render(id("k").section("x", { [name]: "v" })))
        assertTrue(SectionRenderError.is(error))
        assert.strictEqual(error.reason, "InvalidAttribute")
        assert.strictEqual(error.key, "k")
        assert.strictEqual(error.attribute, name)
      }
    })

    it('refuses a value containing `"`', () => {
      const error = expectRenderFailure(SectionDialect.default.render(id("k").section("x", { a: 'say "hi"' })))
      assert.strictEqual(error.reason, "InvalidAttribute")
      assert.strictEqual(error.attribute, "a")
    })

    it("refuses a value containing a line break — LF and CR alike", () => {
      for (const value of ["one\ntwo", "one\rtwo", "one\r\ntwo"]) {
        const error = expectRenderFailure(SectionDialect.default.render(id("k").section("x", { a: value })))
        assert.strictEqual(error.reason, "InvalidAttribute")
      }
    })

    it("fails reconciliation typed and leaves the document untouched", () => {
      const text = lines("user line", block("k", "x"), "")
      const result = parse(text).reconcile([id("k").section("x", { "bad name": "v" })])
      const failure = Result.match(result, {
        onFailure: (error) => error,
        onSuccess: () => assert.fail("expected reconciliation to fail")
      })
      assertFailure(result, failure)
      assert.strictEqual(failure.reason, "InvalidAttribute")
    })
  })

  describe("drift", () => {
    it("reports an attribute value change as Drifted and rewrites it", () => {
      const doc = parse(`${blockWith({ key: "k", run: 'a="1"', content: "x" })}\n`)
      const declared = id("k").section("x", { a: "2" })
      assertTrue(CheckOutcome.$is("Drifted")(doc.check(declared)))
      const result = reconcile(doc, [declared])
      assert.deepStrictEqual(A.map(result.outcomes, Struct.get("_tag")), ["Updated"])
      assert.include(result.text, 'a="2"')
      assert.notInclude(result.text, 'a="1"')
    })

    it("reports adding attributes to a bare marker as drift", () => {
      const doc = parse(`${block("k", "x")}\n`)
      const declared = id("k").section("x", { a: "1" })
      assertTrue(CheckOutcome.$is("Drifted")(doc.check(declared)))
      assert.deepStrictEqual(A.map(reconcile(doc, [declared]).outcomes, Struct.get("_tag")), ["Updated"])
    })

    it("reports removing attributes as drift and strips the run", () => {
      const doc = parse(`${blockWith({ key: "k", run: 'a="1"', content: "x" })}\n`)
      assertTrue(CheckOutcome.$is("Drifted")(doc.check(section("k", "x"))))
      const result = reconcile(doc, [section("k", "x")])
      assert.deepStrictEqual(A.map(result.outcomes, Struct.get("_tag")), ["Updated"])
      assert.strictEqual(result.text, `${block("k", "x")}\n`)
    })

    it("checks equal-but-reordered attributes UpToDate and reconciles Unchanged", () => {
      const doc = parse(`${blockWith({ key: "k", run: 'a="1" b="2"', content: "x" })}\n`)
      const reversed = id("k").section("x", { b: "2", a: "1" })
      assertTrue(CheckOutcome.$is("UpToDate")(doc.check(reversed)))
      const first = reconcile(doc, [reversed])
      assert.deepStrictEqual(A.map(first.outcomes, Struct.get("_tag")), ["Unchanged"])
      const second = reconcile(parse(first.text), [reversed])
      assert.strictEqual(
        second.text,
        first.text,
        "the rewrite renders declared order and the pass after it is a fixed point"
      )
      assert.isFalse(second.changed)
    })
  })

  describe("identity", () => {
    it("finds, probes and removes an attributed section by key and style alone", () => {
      const doc = parse(lines("user", blockWith({ key: "k", run: 'a="1"', content: "x" }), "tail", ""))
      assert.isTrue(doc.has(id("k")))
      assertSome(doc.read(id("k")), O.getOrThrow(doc.read(id("k"))))
      const removed = doc.remove(id("k"))
      assertSome(removed, O.getOrThrow(removed))
      assert.notInclude(O.getOrThrow(removed), "BEGIN")
    })

    it("still rejects two blocks with one identity, attributes notwithstanding", () => {
      const text = lines(blockWith({ key: "k", run: 'a="1"', content: "x" }), block("k", "y"), "")
      assert.strictEqual(parseFailure(text).reason, "DuplicateSection")
    })
  })

  describe("hand-mangled markers", () => {
    it("treats a mangled attribute run as content, so its END fails typed as orphaned", () => {
      const text = lines(beginWith("k", 'a="1" ju nk'), "x", end("k"), "")
      assert.strictEqual(parseFailure(text).reason, "OrphanedEnd")
    })

    it("treats a duplicate attribute name as content — two values for one name is a guess", () => {
      const text = lines(beginWith("k", 'a="1" a="2"'), "x", end("k"), "")
      assert.strictEqual(parseFailure(text).reason, "OrphanedEnd")
    })

    it("treats an adversarial near-miss run as content, at any length", () => {
      const validPairThenRegexBacktrackingNearMissTail = beginWith("k", `a="v"${Str.repeat(20_000)(" a")}`)
      assert.strictEqual(parse(lines(validPairThenRegexBacktrackingNearMissTail, "")).sections.length, 0)
    })

    it("treats an END marker carrying attributes as content, so the section is unterminated", () => {
      const text = lines(begin("k"), "x", '# --- END k MANAGED SECTION a="1" ---', "")
      assert.strictEqual(parseFailure(text).reason, "UnterminatedSection")
    })

    it("refuses content carrying an attributed marker", () => {
      const hostile = id("k").section(`ok\n${beginWith("other", 'a="1"')}\nsmuggled`)
      assert.strictEqual(expectRenderFailure(SectionDialect.default.render(hostile)).reason, "MarkerInContent")
    })

    it("allows content carrying a mangled pseudo-marker the scanner reads as prose", () => {
      const benign = id("k").section(beginWith("other", 'a="1" ju nk'))
      assertSuccess(SectionDialect.default.render(benign), Result.getOrThrow(SectionDialect.default.render(benign)))
    })
  })

  describe("CRLF", () => {
    it("keeps a CRLF document CRLF and reaches a fixed point with attributes", () => {
      const source = "user line\r\n"
      const declared = id("k").section("a\nb", { owner: "tool" })
      const first = reconcile(parse(source), [declared])
      assert.isFalse(/[^\r]\n/.test(first.text), "output must not contain a lone LF")
      assert.include(first.text, 'owner="tool"')
      const doc = parse(first.text)
      assert.deepStrictEqual(O.getOrThrow(doc.read(id("k"))).attributes, { owner: "tool" })
      const second = reconcile(doc, [declared])
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
    })
  })

  describe("properties", () => {
    const inlineStylesForStructuralIdentity = {
      "#": CommentStyle.make({ prefix: "#" }),
      "//": CommentStyle.make({ prefix: "//" }),
      "<!--": CommentStyle.make({ prefix: "<!--", suffix: "-->" })
    }
    const styleArb = Arbitrary.schema(
      // literal-case: comment-style prefix spellings for property testing
      S.Literals(["#", "//", "<!--"])
    ).pipe(Arbitrary.map((prefix) => inlineStylesForStructuralIdentity[prefix]))
    // literal-case: marker attribute name fixtures for property testing
    const Name = S.Literals(["name", "other", "x1", "a-b", "c_d", "Z"])
    // literal-case: marker attribute value fixtures for property testing
    const Value = S.Literals(["", "v", "1.2.3", "spaced value", "a --- b", "-->"])
    const attrsUniqueByNameSoFromEntriesCannotCollapse = Arbitrary.schema(
      S.Array(S.Tuple([Name, Value])).check(S.isUniqueKey(), S.isMaxLength(3))
    ).pipe(Arbitrary.map((pairs) => R.fromEntries(pairs)))
    // literal-case: section content fixtures for property testing
    const Content = S.Literals(["", "echo hi", "a\nb", "  indented"])
    // literal-case: document preamble fixtures for property testing
    const Document = S.Literals(["", "#!/bin/sh\n", "user line\nsecond\n"])

    it.prop(
      "attributes survive a reconcile round trip and reach a fixed point",
      [Document, styleArb, attrsUniqueByNameSoFromEntriesCannotCollapse, Content],
      ([text, commentStyle, attributes, content]) => {
        const sectionId = SectionId.make({ key: "alpha", commentStyle })
        const declared = sectionId.section(content, attributes)
        const first = reconcile(parse(text), [declared])
        const doc = parse(first.text)
        const found = doc.read(sectionId)
        assertSome(found, O.getOrThrow(found))
        assert.deepStrictEqual(O.getOrThrow(found).attributes, attributes)
        assertTrue(CheckOutcome.$is("UpToDate")(doc.check(declared)))
        const second = reconcile(doc, [declared])
        assert.strictEqual(second.text, first.text)
        assert.isFalse(second.changed)
        return true
      }
    )
  })
})

describe("attribute constraint review regressions", () => {
  it("identifies the reusable name check and documents its grammar", () => {
    assert.deepInclude(AttributeName.ast.checks?.[0]?.annotations, {
      description:
        "An ASCII letter followed by ASCII letters, digits, underscores or hyphens, with JavaScript dollar-anchor semantics.",
      message:
        "Expected an attribute name starting with an ASCII letter, followed by ASCII letters, digits, underscores or hyphens"
    })
  })

  it("identifies the reusable value check and documents its exclusions", () => {
    assert.deepInclude(AttributeValue.ast.checks?.[0]?.annotations, {
      description:
        "Text rendered verbatim inside double quotes, excluding double quotes, carriage returns and line feeds.",
      message: "Expected an attribute value without double quotes, carriage returns or line feeds"
    })
  })

  it.effect(
    "explains an invalid attribute name when decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      const error = yield* S.decodeEffect(AttributeName)("0name").pipe(Effect.flip)
      assert.strictEqual(
        error.message,
        "Expected an attribute name starting with an ASCII letter, followed by ASCII letters, digits, underscores or hyphens"
      )
    })
  )

  it.effect(
    "explains every forbidden attribute value character when decoding",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, string> {
      for (const value of ['say "hi"', "one\rtwo", "one\ntwo", "one\r\ntwo"]) {
        const error = yield* S.decodeEffect(AttributeValue)(value).pipe(Effect.flip)
        assert.strictEqual(
          error.message,
          "Expected an attribute value without double quotes, carriage returns or line feeds"
        )
      }
    })
  )

  it("matches the original name regex including its final-line-terminator acceptance", () => {
    for (const name of [
      "name",
      "A0_-",
      "a\n",
      "a\r",
      "a\r\n",
      "a\u2028",
      "a\u2029",
      "a\n\n",
      "",
      "0name",
      "_name",
      "name ",
      "a\tb",
      "é"
    ]) {
      const expected = ATTRIBUTE_NAME_PATTERN.test(name)
      assert.strictEqual(
        S.is(AttributeName)(name),
        expected,
        Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(name), identity)
      )
      assert.strictEqual(
        isValidAttributeName(name),
        expected,
        Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(name), identity)
      )
    }
  })

  it("matches the original value guard without accidentally admitting a trailing CR or LF", () => {
    for (const value of ["", "plain", "---", "\t", "\u2028", "\u2029", '"', 'a"b', "a\n", "a\r", "a\r\n", "\nstart"]) {
      const expected = !Str.includes('"')(value) && !Str.includes("\n")(value) && !Str.includes("\r")(value)
      assert.strictEqual(
        S.is(AttributeValue)(value),
        expected,
        Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(value), identity)
      )
      assert.strictEqual(
        isValidAttributeValue(value),
        expected,
        Result.getOrThrowWith(UnknownValue.FromJson.encodeUnknownResult(value), identity)
      )
    }
  })

  it("keeps the single-pass parser and renderer refusal order", () => {
    assertSome(parseAttributeRun('name="one"\tother="two"'), { name: "one", other: "two" })
    for (const run of ['name="one" name="two"', 'name="bad\nvalue"', 'name="one" ', 'name\n="value"']) {
      assertNone(parseAttributeRun(run))
    }
    const hostile = id("tool").section(end("tool"), { "0bad": "value" })
    const error = expectRenderFailure(SectionDialect.default.render(hostile))
    assert.strictEqual(error.reason, "InvalidAttribute")
    assert.strictEqual(error.attribute, "0bad")
    const narrow = SectionDialect.make({ phrase: "MANAGED SECTION", styles: [CommentStyle.slash] })
    assert.strictEqual(expectRenderFailure(narrow.render(hostile)).reason, "UnknownCommentStyle")
  })
})

import { assert, describe, it } from "@effect/vitest"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Struct from "effect/Struct"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import type { Section } from "@beep/managed-section/Section"
import { SectionId } from "@beep/managed-section/Section"
import type { SectionRenderError } from "@beep/managed-section/SectionDialect"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import { SectionReconciliation } from "@beep/managed-section/SectionDocument"
import { SyncOutcome } from "@beep/managed-section/SectionOutcome"

import { ReconcileInput, ReconcileOutput, reconcile as reconcileCore } from "../src/internal/reconcile.ts"
import { block, crlf, lines, parse, section } from "./fixtures.ts"

const run = (options: {
  readonly text: string
  readonly sections: ReadonlyArray<Section>
  readonly dialect?: SectionDialect
}): SectionReconciliation =>
  Result.match(parse(options.text, options.dialect).reconcile(options.sections), {
    onFailure: (failure) => assert.fail(`expected reconciliation to succeed, got ${failure.reason}`),
    onSuccess: (reconciliation) => reconciliation
  })

const runFailure: {
  (text: string, sections: ReadonlyArray<Section>): SectionRenderError
  (sections: ReadonlyArray<Section>): (text: string) => SectionRenderError
} = dual(2, (text: string, sections: ReadonlyArray<Section>): SectionRenderError =>
  Result.match(parse(text).reconcile(sections), {
    onFailure: (failure) => failure,
    onSuccess: () => assert.fail("expected reconciliation to be refused")
  })
)

const tags = (outcome: SectionReconciliation): ReadonlyArray<string> => A.map(outcome.outcomes, Struct.get("_tag"))

const sectionA = section("alpha", "a-body")
const sectionB = section("beta", "b-body")

describe("SectionDocument.reconcile", () => {
  describe("the scenario floor", () => {
    it("scenario 1: writes [A, B] in declared order into an empty file", () => {
      const result = run({ text: "", sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(result), ["Created", "Created"])
      assert.strictEqual(result.text, lines(block("alpha", "a-body"), "", block("beta", "b-body"), ""))
      assert.isTrue(result.changed)
    })

    it("scenario 2: inserts a missing block immediately before its declared sibling", () => {
      const before = lines("header", block("beta", "b-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(result), ["Created", "Unchanged"])
      assert.strictEqual(result.text, lines("header", block("alpha", "a-body"), "", block("beta", "b-body"), ""))
    })

    it("scenario 3: updates in place, preserving intervening user content", () => {
      const before = lines(block("alpha", "old"), "user text", block("beta", "b-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(result), ["Updated", "Unchanged"])
      assert.strictEqual(result.text, lines(block("alpha", "a-body"), "user text", block("beta", "b-body"), ""))
    })

    it("scenario 4: normalizes an out-of-order document to declared order", () => {
      const before = lines(block("beta", "b-body"), "", block("alpha", "a-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(result), ["Unchanged", "Unchanged"])
      assert.strictEqual(result.text, lines(block("alpha", "a-body"), "", block("beta", "b-body"), ""))
      assert.isTrue(result.changed, "the text moved even though no content changed")
    })

    it("scenario 5: preserves an unrelated section while managing its own", () => {
      const before = lines(block("foreign", "not ours"), "", block("alpha", "a-body"), "")
      const result = run({ text: before, sections: [sectionA] })
      assert.deepStrictEqual(tags(result), ["Unchanged"])
      assert.include(result.text, block("foreign", "not ours"))
      assert.isFalse(result.changed)
    })

    it("scenario 6: a second identical call is idempotent and rewrites nothing", () => {
      const first = run({ text: "", sections: [sectionA, sectionB] })
      const second = run({ text: first.text, sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(second), ["Unchanged", "Unchanged"])
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
    })

    it("appends a missing block after its present predecessor when no later sibling exists", () => {
      const before = lines("header", block("alpha", "a-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.deepStrictEqual(tags(result), ["Unchanged", "Created"])
      assert.strictEqual(result.text, lines("header", block("alpha", "a-body"), "", block("beta", "b-body"), ""))
    })

    it("reorders its own sections around an unrelated one left in place", () => {
      const before = lines(block("beta", "b-body"), block("foreign", "x"), block("alpha", "a-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.strictEqual(
        result.text,
        lines(block("alpha", "a-body"), block("foreign", "x"), block("beta", "b-body"), ""),
        "the foreign block does not move; the two managed slots swap contents"
      )
    })

    it("reports Updated carrying both sides", () => {
      const before = lines(block("alpha", "drifted"), "")
      const outcome = O.getOrThrow(A.head(run({ text: before, sections: [sectionA] }).outcomes))
      if (!SyncOutcome.$is("Updated")(outcome)) {
        assert.fail("expected Updated outcome")
      }
      assert.strictEqual(outcome.before.content, "drifted")
      assert.strictEqual(outcome.after.content, "a-body")
    })
  })

  describe("outcome ordering", () => {
    it("returns one outcome per declared section, in declared order", () => {
      const before = lines(block("beta", "b-body"), "")
      const result = run({ text: before, sections: [sectionA, sectionB] })
      assert.lengthOf(result.outcomes, 2)
      assert.deepStrictEqual(tags(result), ["Created", "Unchanged"])
    })
  })

  describe("text preservation", () => {
    it("leaves every byte outside a managed span untouched", () => {
      const before = lines("# a user comment", "", block("alpha", "old"), "", "trailing prose", "")
      const result = run({ text: before, sections: [sectionA] })
      assert.include(result.text, "# a user comment")
      assert.include(result.text, "trailing prose")
      assert.deepStrictEqual(Str.indexOf("# a user comment")(result.text), Str.indexOf("# a user comment")(before))
    })

    it("preserves a byte-order mark", () => {
      const before = `\uFEFF${lines("header", block("alpha", "old"), "")}`
      assert.isTrue(Str.startsWith("\uFEFF")(run({ text: before, sections: [sectionA] }).text))
    })

    it("leaves a file with no trailing newline without one", () => {
      const before = lines("header", block("alpha", "old"))
      assert.isFalse(Str.endsWith("\n")(run({ text: before, sections: [sectionA] }).text))
    })
  })

  describe("line endings", () => {
    it("renders into a CRLF document with CRLF markers", () => {
      const before = crlf(lines("header", ""))
      const result = run({ text: before, sections: [sectionA] })
      assert.include(result.text, "\r\n")
      assert.isFalse(/[^\r]\n/.test(result.text), "every LF must be preceded by a CR")
    })

    it("does not drift when the CALLER supplies CRLF content", () => {
      const before = lines(block("alpha", "a\nb"), "")
      const result = run({ text: before, sections: [section("alpha", "a\r\nb")] })
      assert.deepStrictEqual(tags(result), ["Unchanged"])
      assert.isFalse(
        result.changed,
        "the declared side is normalized as well as the parsed side, or a CRLF template literal rewrites the file every run while reporting Updated"
      )
    })

    it("is idempotent on a CRLF document", () => {
      const first = run({ text: crlf(lines("header", "")), sections: [sectionA] })
      const second = run({ text: first.text, sections: [sectionA] })
      assert.deepStrictEqual(tags(second), ["Unchanged"])
      assert.isFalse(second.changed)
      assert.strictEqual(second.text, first.text)
    })
  })

  describe("refusals leave the document alone", () => {
    it("refuses content carrying a marker, before writing anything", () => {
      const hostile = section("alpha", `${lines("ok", "# --- END alpha MANAGED SECTION ---")}`)
      const error = runFailure(lines("header", ""), [hostile])
      assert.strictEqual(error.reason, "MarkerInContent")
      assert.strictEqual(error.key, "alpha")
    })

    it("refuses a style the dialect cannot scan back", () => {
      const narrow = SectionDialect.make({ phrase: "MANAGED SECTION", styles: [CommentStyle.hash] })
      const slashSection = SectionId.make({ key: "alpha", commentStyle: CommentStyle.slash }).section("x")
      const failure = Result.match(parse("header\n", narrow).reconcile([slashSection]), {
        onFailure: (error) => error,
        onSuccess: () => assert.fail("expected a refusal")
      })
      assert.strictEqual(failure.reason, "UnknownCommentStyle")
    })

    it("refuses one identity declared twice, rather than picking an intention", () => {
      const error = runFailure(lines("header", ""), [sectionA, section("alpha", "a different body")])
      assert.strictEqual(error.reason, "DuplicateDeclaration")
      assert.strictEqual(error.key, "alpha")
    })

    it("refuses the whole batch when one section is unrenderable", () => {
      const hostile = section("beta", "# --- BEGIN beta MANAGED SECTION ---")
      const error = runFailure(lines("header", ""), [sectionA, hostile])
      assert.strictEqual(error.key, "beta")
    })
  })
})

describe("reconciliation anchor review regressions", () => {
  it("prefers successors through mixed anchors and preserves foreign spans and text", () => {
    const declarations = A.map(["first", "alpha", "between1", "between2", "beta", "last1", "last2"], (key) =>
      section(key, key)
    )
    const foreign =
      "<!-- --- BEGIN foreign MANAGED SECTION --- -->\nuntouched  \n<!-- --- END foreign MANAGED SECTION --- -->"
    const source = lines(
      "header  ",
      block("beta", "beta"),
      "middle text",
      foreign,
      "more text",
      block("alpha", "alpha"),
      "footer",
      ""
    )
    const result = run({ text: source, sections: declarations })
    assert.strictEqual(
      result.text,
      lines(
        "header  ",
        block("first", "first"),
        "",
        block("alpha", "alpha"),
        "middle text",
        foreign,
        "more text",
        block("between1", "between1"),
        "",
        block("between2", "between2"),
        "",
        block("beta", "beta"),
        "",
        block("last1", "last1"),
        "",
        block("last2", "last2"),
        "footer",
        ""
      )
    )
    assert.deepStrictEqual(tags(result), [
      "Created",
      "Unchanged",
      "Created",
      "Created",
      "Unchanged",
      "Created",
      "Created"
    ])
    const repeated = run({ text: result.text, sections: declarations })
    assert.strictEqual(repeated.text, result.text)
    assert.isFalse(repeated.changed)
  })

  it("appends all unanchored declarations in order after exact preserved spans", () => {
    const declarations = A.map(["one", "two", "three", "four"], (key) => section(key, key))
    const foreign = block("foreign", "  unchanged  ")
    for (const source of ["", lines("header  ", foreign, "footer", "")]) {
      const expected = `${A.join(
        A.map(declarations, (value) => block(value.key, value.content)),
        "\n\n"
      )}\n`
      const result = run({ text: source, sections: declarations })
      assert.strictEqual(
        result.text,
        Str.isEmpty(source) ? expected : lines("header  ", foreign, "footer", "", expected)
      )
      assert.deepStrictEqual(tags(result), ["Created", "Created", "Created", "Created"])
      assert.strictEqual(run({ text: result.text, sections: declarations }).text, result.text)
    }
  })

  it("validates core contracts with the same schema as public plain outputs", () => {
    const doc = parse(block("alpha", "a-body"))
    const input = {
      text: doc.text,
      placed: doc.sections,
      declared: [sectionA, sectionB],
      dialect: doc.dialect,
      eol: doc.eol
    }
    assert.isTrue(S.is(ReconcileInput)(input))
    const reconciled = Result.match(reconcileCore(ReconcileInput.make(input)), {
      onFailure: () => assert.fail("valid core input must reconcile"),
      onSuccess: (value) => value
    })
    assert.strictEqual(ReconcileOutput, SectionReconciliation)
    assert.isTrue(S.is(ReconcileOutput)(reconciled))
    assert.strictEqual(Object.getPrototypeOf(reconciled), Object.prototype)
    assert.deepStrictEqual(R.keys(reconciled), ["text", "outcomes", "changed"])
    assert.isFalse(
      S.is(ReconcileOutput)({
        text: reconciled.text,
        changed: reconciled.changed,
        outcomes: [R.singleton("_tag", "Created")]
      })
    )
  })
})

describe("blank-prefix insertion regressions", () => {
  it("preserves empty, BOM-only, BOM-plus-whitespace and whitespace-only prefixes and reaches a fixed point", () => {
    for (const prefix of [
      "",
      "\uFEFF",
      "\uFEFF\n",
      "\uFEFF \t\n",
      "\uFEFF\r\n\r\n",
      " \t",
      " \t\n",
      "\n\n\n",
      " \t\r\n",
      "\uFEFF\r\n \t\n",
      "\r\n\n"
    ]) {
      const doc = parse(prefix)
      const eol = doc.eol
      const separator =
        Str.isEmpty(prefix) || /(?:\r?\n){2}$/.test(prefix) ? "" : Str.endsWith("\n")(prefix) ? eol : eol + eol
      const rendered = Result.getOrThrow(SectionDialect.default.render(sectionA, eol))
      const first = run({ text: prefix, sections: [sectionA] })
      assert.strictEqual(first.text, prefix + separator + rendered + eol)
      assert.isTrue(Str.startsWith(prefix)(first.text))
      assert.deepStrictEqual(tags(first), ["Created"])
      const second = run({ text: first.text, sections: [sectionA] })
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
      assert.deepStrictEqual(tags(second), ["Unchanged"])
    }
  })
})

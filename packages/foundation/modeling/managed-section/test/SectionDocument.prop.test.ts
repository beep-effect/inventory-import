import { assert, describe, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import type { Section } from "@beep/managed-section/Section"
import { SectionId } from "@beep/managed-section/Section"
import { SectionDialect } from "@beep/managed-section/SectionDialect"
import type { SectionReconciliation } from "@beep/managed-section/SectionDocument"
import { SectionDocument } from "@beep/managed-section/SectionDocument"
import { CheckOutcome, SyncOutcome } from "@beep/managed-section/SectionOutcome"

const inlineStylesForStructuralIdentity = [
  CommentStyle.make({ prefix: "#" }),
  CommentStyle.make({ prefix: "//" }),
  CommentStyle.make({ prefix: "<!--", suffix: "-->" })
] as const

// literal-case: section key fixtures for property testing
const Key = S.Literals(["alpha", "beta", "gamma", "delta"])
const StyleIndexSinceLiteralsNameNoObjects = S.Literals([0, 1, 2])

const MarkerFreeContentLines = S.Array(
  // literal-case: section content line fixtures for property testing
  S.Literals(["", "a", "echo hi", "  indented", "# an ordinary comment", "trailing  "])
).check(S.isMaxLength(4))

const Declared = S.Array(S.Tuple([Key, StyleIndexSinceLiteralsNameNoObjects, MarkerFreeContentLines])).check(
  S.isBetweenLength(1, 4)
)

const declaredUniqueByIdentityArb = Arbitrary.schema(Declared).pipe(
  Arbitrary.map((sections) => {
    const seen = MutableHashSet.empty<string>()
    const declared: Array<Section> = []
    for (const [key, styleIndex, content] of sections) {
      const commentStyle = inlineStylesForStructuralIdentity[styleIndex]
      const identity = `${key}|${commentStyle.id}`
      if (MutableHashSet.has(seen, identity)) {
        continue
      }
      MutableHashSet.add(seen, identity)
      declared.push(SectionId.make({ key, commentStyle }).section(A.join(content, "\n")))
    }
    return declared
  })
)

const markerFreeDocumentArb = Arbitrary.schema(
  S.Array(
    // literal-case: document line fixtures for property testing
    S.Literals(["", "#!/bin/sh", "user line", "  spaced", "## heading", "set -e"])
  ).check(S.isMaxLength(6))
).pipe(Arbitrary.map((parts) => A.join(parts, "\n")))

const reconcile: {
  (text: string, declared: ReadonlyArray<Section>): SectionReconciliation
  (declared: ReadonlyArray<Section>): (text: string) => SectionReconciliation
} = dual(2, (text: string, declared: ReadonlyArray<Section>): SectionReconciliation => {
  const parsed = Result.match(SectionDocument.parseResult(text, SectionDialect.default), {
    onFailure: (failure) => assert.fail(`document should parse: ${failure.reason}`),
    onSuccess: (doc) => doc
  })
  return Result.match(parsed.reconcile(declared), {
    onFailure: (failure) => assert.fail(`reconciliation should succeed: ${failure.reason}`),
    onSuccess: (reconciliation) => reconciliation
  })
})

describe("SectionDocument properties", () => {
  it.prop(
    "reconciliation reaches a fixed point after one pass",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const first = reconcile(text, declared)
      const second = reconcile(first.text, declared)
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
      assert.isTrue(
        A.every(second.outcomes, SyncOutcome.$is("Unchanged")),
        "every section should be Unchanged on the second pass"
      )
      assert.strictEqual(reconcile(second.text, declared).text, first.text)
      return true
    }
  )

  it.prop(
    "every user line survives reconciliation, in order",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const result = reconcile(text, declared)
      const original = A.filter(Str.split("\n")(text), (line) => !/^\s*$/.test(line))
      const produced = Str.split("\n")(result.text)
      let cursor = 0
      for (const line of original) {
        const offset = O.match(
          A.findFirstIndex(A.drop(produced, cursor), (candidate) => candidate === line),
          {
            onNone: () => assert.fail(`user line "${line}" was lost`),
            onSome: (index) => index + 1
          }
        )
        cursor += offset
      }
      return true
    }
  )

  it.prop(
    "declared sections come back in declared order",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const result = reconcile(text, declared)
      const parsed = Result.match(SectionDocument.parseResult(result.text), {
        onFailure: (failure) => assert.fail(`output should re-parse: ${failure.reason}`),
        onSuccess: (doc) => doc
      })
      assert.deepStrictEqual(
        A.map(parsed.sections, (placed) => placed.section.key),
        A.map(declared, (section) => section.key)
      )
      return true
    }
  )

  it.prop(
    "re-declaring in a different order rewrites the document into that order",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const createdSoTheSecondPassExercisesReassignment = reconcile(text, declared)
      const reversed = A.reverse(declared)
      const result = reconcile(createdSoTheSecondPassExercisesReassignment.text, reversed)
      const parsed = Result.match(SectionDocument.parseResult(result.text), {
        onFailure: () => assert.fail("reordered output should re-parse"),
        onSuccess: (doc) => doc
      })
      assert.deepStrictEqual(
        A.map(parsed.sections, (placed) => placed.section.key),
        A.map(reversed, (section) => section.key)
      )
      assert.isTrue(
        A.every(result.outcomes, SyncOutcome.$is("Unchanged")),
        "reordering moves text but changes no content"
      )
      return true
    }
  )

  it.prop(
    "a parsed section round-trips its content exactly",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const result = reconcile(text, declared)
      const parsed = Result.match(SectionDocument.parseResult(result.text), {
        onFailure: () => assert.fail("output should re-parse"),
        onSuccess: (doc) => doc
      })
      for (const section of declared) {
        assertTrue(CheckOutcome.$is("UpToDate")(parsed.check(section)))
      }
      return true
    }
  )

  it.prop(
    "a CRLF document stays CRLF and still reaches a fixed point",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      const crlf = Str.replace(/\n/g, "\r\n")(text)
      const noLineBreakSoNoEolEvidenceAndNewDocumentsAreLf = !Str.includes("\r\n")(crlf)
      if (noLineBreakSoNoEolEvidenceAndNewDocumentsAreLf) {
        return true
      }
      const first = reconcile(crlf, declared)
      assert.isFalse(/[^\r]\n/.test(first.text), "output must not contain a lone LF")
      const second = reconcile(first.text, declared)
      assert.strictEqual(second.text, first.text)
      assert.isFalse(second.changed)
      return true
    }
  )

  it.prop(
    "removing every declared section restores a document with none",
    [markerFreeDocumentArb, declaredUniqueByIdentityArb],
    ([text, declared]) => {
      let current = reconcile(text, declared).text
      for (const section of declared) {
        const parsed = Result.match(SectionDocument.parseResult(current), {
          onFailure: () => assert.fail("intermediate document should parse"),
          onSuccess: (doc) => doc
        })
        current = O.getOrThrow(parsed.remove(section.id))
      }
      const final = Result.match(SectionDocument.parseResult(current), {
        onFailure: () => assert.fail("final document should parse"),
        onSuccess: (doc) => doc
      })
      assert.lengthOf(final.sections, 0)
      return true
    }
  )
})

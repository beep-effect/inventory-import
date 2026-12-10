import { assert, describe, it } from "@effect/vitest"
import * as Eq from "effect/Equal"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { CommentStyle } from "@beep/managed-section/CommentStyle"
import { Section, SectionId, SectionKey } from "@beep/managed-section/Section"

describe("SectionId", () => {
  it("builds a Section from an identity plus content", () => {
    const id = SectionId.make({ key: "example-tool", commentStyle: CommentStyle.hash })
    const section = id.section("echo hi")
    assert.strictEqual(section.key, "example-tool")
    assert.strictEqual(section.content, "echo hi")
    assert.isTrue(Eq.equals(section.commentStyle, CommentStyle.hash))
  })

  it("requires a comment style, so a shell marker can never land in a TypeScript file by omission", () => {
    assert.isTrue(Result.isFailure(S.decodeUnknownResult(SectionId)({ key: "example-tool" })))
  })

  describe("key validation", () => {
    it("accepts the documented key shape", () => {
      for (const key of ["a", "example-tool", "Example.Tool_2", "SAVVY-LINT", "x9"]) {
        const id = SectionId.make({ key, commentStyle: CommentStyle.hash })
        assert.strictEqual(id.key, key)
      }
    })

    it("refuses a key that would break the marker grammar: whitespace makes the key capture ambiguous, the rest cannot be read back", () => {
      for (const key of ["", " ", "two words", "-leading", ".leading", "has/slash", "has\nnewline"]) {
        assert.throws(() => SectionId.make({ key, commentStyle: CommentStyle.hash }), undefined, undefined, key)
      }
    })
  })

  describe("identity", () => {
    it("is case-sensitive: a key is the exact string in the file", () => {
      const lower = SectionId.make({ key: "savvy-lint", commentStyle: CommentStyle.hash })
      const upper = SectionId.make({ key: "SAVVY-LINT", commentStyle: CommentStyle.hash })
      assert.isFalse(Eq.equals(lower, upper))
    })

    it("distinguishes the same key under different comment styles", () => {
      const hash = SectionId.make({ key: "k", commentStyle: CommentStyle.hash })
      const slash = SectionId.make({ key: "k", commentStyle: CommentStyle.slash })
      assert.isFalse(Eq.equals(hash, slash))
    })

    it("compares equal across separately constructed but equal styles", () => {
      const a = SectionId.make({ key: "k", commentStyle: CommentStyle.make({ prefix: "#" }) })
      const b = SectionId.make({ key: "k", commentStyle: CommentStyle.make({ prefix: "#" }) })
      assert.isTrue(Eq.equals(a, b))
    })
  })
})

describe("Section", () => {
  const style = CommentStyle.make({ prefix: "#" })
  const make = (content: string) => Section.make({ key: "k", commentStyle: style, content })

  it("exposes its identity", () => {
    const section = make("body")
    assert.isTrue(Eq.equals(section.id, SectionId.make({ key: "k", commentStyle: style })))
  })

  it("replaces content without disturbing identity", () => {
    const next = make("body").withContent("other")
    assert.strictEqual(next.content, "other")
    assert.isTrue(Eq.equals(next.id, make("body").id))
  })

  it("compares structurally on content", () => {
    assert.isTrue(Eq.equals(make("body"), make("body")))
    assert.isFalse(Eq.equals(make("body"), make("other")))
  })

  it("treats whitespace as significant", () => {
    assert.isFalse(Eq.equals(make("a b"), make("a  b")))
    assert.isFalse(Eq.equals(make("body"), make("  body")))
  })
})

describe("SectionKey JSON Schema export", () => {
  it("exports its key pattern, standalone and inside SectionId", () => {
    const pattern = "^[A-Za-z0-9][A-Za-z0-9._-]*$"
    assert.nestedPropertyVal(
      S.toJsonSchemaDocument(SectionKey),
      "definitions.@beep/managed-section/SectionKey.pattern",
      pattern
    )
    assert.nestedPropertyVal(
      S.toJsonSchemaDocument(SectionId),
      "definitions.@beep/managed-section/SectionKey.pattern",
      pattern
    )
  })
})

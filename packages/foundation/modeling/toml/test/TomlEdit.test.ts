import { assert, describe, it } from "@effect/vitest"

import { TomlEdit } from "@beep/toml/TomlEdit"

describe("TomlEdit", () => {
  describe("applyAll", () => {
    it("applies multiple edits regardless of the order given", () => {
      const text = "aaa bbb ccc"
      const expected = "xx bbb yyyy"
      const ascending = [
        TomlEdit.make({ offset: 0, length: 3, content: "xx" }),
        TomlEdit.make({ offset: 8, length: 3, content: "yyyy" })
      ]
      const descending = [
        TomlEdit.make({ offset: 8, length: 3, content: "yyyy" }),
        TomlEdit.make({ offset: 0, length: 3, content: "xx" })
      ]
      assert.strictEqual(TomlEdit.applyAll(text, ascending), expected)
      assert.strictEqual(TomlEdit.applyAll(text, descending), expected)
    })

    it("an empty edit list returns the text unchanged", () => {
      assert.strictEqual(TomlEdit.applyAll("a = 1\n", []), "a = 1\n")
    })

    it("a zero-length range inserts without consuming text", () => {
      assert.strictEqual(TomlEdit.applyAll("ac", [TomlEdit.make({ offset: 1, length: 0, content: "b" })]), "abc")
    })

    it("touching (adjacent, non-overlapping) edits both apply", () => {
      assert.strictEqual(
        TomlEdit.applyAll("abcdef", [
          TomlEdit.make({ offset: 0, length: 3, content: "X" }),
          TomlEdit.make({ offset: 3, length: 3, content: "Y" })
        ]),
        "XY"
      )
    })

    it("overlapping edits throw as a programmer-error defect", () => {
      assert.throws(
        () =>
          TomlEdit.applyAll("abcdef", [
            TomlEdit.make({ offset: 0, length: 4, content: "x" }),
            TomlEdit.make({ offset: 2, length: 3, content: "y" })
          ]),
        /overlap/
      )
    })

    it("does not mutate the input edits array", () => {
      const edits = [
        TomlEdit.make({ offset: 0, length: 1, content: "x" }),
        TomlEdit.make({ offset: 3, length: 1, content: "y" })
      ]
      TomlEdit.applyAll("abcdef", edits)
      const first = edits[0]
      const second = edits[1]
      assert.isDefined(first)
      assert.isDefined(second)
      assert.strictEqual(first.offset, 0)
      assert.strictEqual(second.offset, 3)
    })
  })
})

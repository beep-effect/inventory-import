/**
 * The one applier of span edits: what its schemas refuse, which edits meet, which rewrites of a pass are written and
 * which are left, and the text with the written ones in.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as S from "effect/Schema"

import { accepted, appliedTo, overlapping, strictlyInside } from "../src/commands/Fix/Fix.rules.ts"
import { Acceptance, Deferral, Rewrite, RewriteDraft, SpanEdit } from "../src/commands/Fix/Fix.schema.ts"

/** The span from `start` to `end` replaced by `text`. */
const edit: {
  (end: number, text: string): (start: number) => SpanEdit
  (start: number, end: number, text: string): SpanEdit
} = dual(3, (start: number, end: number, text: string): SpanEdit => SpanEdit.make({ start, end, text }))

/** A rewrite of `law` made of `edits`, standing at its first edit. */
const rewrite: {
  (edits: A.NonEmptyReadonlyArray<SpanEdit>): (law: string) => Rewrite
  (law: string, edits: A.NonEmptyReadonlyArray<SpanEdit>): Rewrite
} = dual(2, (law: string, edits: A.NonEmptyReadonlyArray<SpanEdit>): Rewrite =>
  Rewrite.make({ law, at: edits[0].start, what: `${law} rewrite`, edits })
)

/** The text with the edits of every rewrite written in. */
const writtenIn: {
  (rewrites: ReadonlyArray<Rewrite>): (source: string) => string
  (source: string, rewrites: ReadonlyArray<Rewrite>): string
} = dual(2, (source: string, rewrites: ReadonlyArray<Rewrite>): string =>
  appliedTo(
    source,
    A.flatMap(rewrites, (one) => one.edits)
  )
)

describe("the schemas of a safe fix", () => {
  it("takes a replacement and an insertion", () => {
    assertSome(S.decodeOption(SpanEdit)({ start: 0, end: 3, text: "let" }), edit(0, 3, "let"))
    assertSome(S.decodeOption(SpanEdit)({ start: 1, end: 1, text: "x" }), edit(1, 1, "x"))
  })

  it("refuses a draft or a rewrite with no edit, and a rewrite with no law", () => {
    assertNone(S.decodeUnknownOption(RewriteDraft)({ at: 0, what: "let", edits: [] }))
    assertNone(S.decodeUnknownOption(Rewrite)({ law: "lets:check", at: 0, what: "let", edits: [] }))
    assertNone(S.decodeOption(Rewrite)({ law: "", at: 0, what: "let", edits: [{ start: 0, end: 3, text: "let" }] }))
  })
})

describe("strictlyInside", () => {
  const span = { start: 2, end: 6 }

  it("finds an offset after the start of a span and before its end", () => {
    expect(strictlyInside(3, span)).toBe(true)
    expect(strictlyInside(5, span)).toBe(true)
  })

  it("leaves out the span's own ends, and every offset of an empty span", () => {
    expect(strictlyInside(2, span)).toBe(false)
    expect(strictlyInside(6, span)).toBe(false)
    expect(strictlyInside(2, { start: 2, end: 2 })).toBe(false)
  })

  it("reads the same in its piped form", () => {
    expect(pipe(4, strictlyInside(span))).toBe(true)
  })
})

describe("overlapping", () => {
  const replaced = edit(2, 6, "x")

  it("never finds two insertions meeting, even at one offset", () => {
    expect(overlapping(edit(3, 3, "a"), edit(3, 3, "b"))).toBe(false)
    expect(overlapping(edit(1, 1, "a"), edit(4, 4, "b"))).toBe(false)
  })

  it("finds an insertion strictly inside a replacement, whichever is given first", () => {
    expect(overlapping(edit(4, 4, "a"), replaced)).toBe(true)
    expect(overlapping(replaced, edit(4, 4, "a"))).toBe(true)
  })

  it("leaves an insertion at the start or the end of a replacement beside it", () => {
    expect(overlapping(edit(2, 2, "a"), replaced)).toBe(false)
    expect(overlapping(replaced, edit(6, 6, "a"))).toBe(false)
  })

  it("finds two replacements that share a character, and passes two that only touch", () => {
    expect(overlapping(replaced, edit(5, 8, "y"))).toBe(true)
    expect(overlapping(replaced, edit(2, 6, "x"))).toBe(true)
    expect(overlapping(edit(0, 2, "y"), replaced)).toBe(false)
    expect(overlapping(replaced, edit(6, 9, "y"))).toBe(false)
  })

  it("reads the same in its piped form", () => {
    expect(pipe(edit(4, 4, "a"), overlapping(replaced))).toBe(true)
  })
})

describe("accepted", () => {
  it("gives nothing for no rewrite", () => {
    expect(accepted([], 0)).toEqual(Acceptance.make({ applied: [], deferred: [] }))
  })

  it("writes every rewrite that meets none, in the order given", () => {
    const lets = rewrite("lets:check", [edit(0, 3, "let")])
    const exports = rewrite("exports:check", [edit(0, 0, "export ")])
    const semis = rewrite("semis:check", [edit(9, 9, ";")])
    const pass = accepted([lets, exports, semis], 9)
    expect(pass).toEqual(Acceptance.make({ applied: [lets, exports, semis], deferred: [] }))
    expect(writtenIn("var a = 1", pass.applied)).toBe("export let a = 1;")
  })

  it("leaves a whole rewrite for a later pass when one of its edits meets a rewrite written before it", () => {
    const first = rewrite("lets:check", [edit(0, 3, "let")])
    // Its first edit meets nothing, and is still not written: a rewrite is written whole or not at all.
    const second = rewrite("consts:check", [edit(10, 10, "// b\n"), edit(1, 2, "o")])
    const third = rewrite("semis:check", [edit(9, 9, ";")])
    const pass = accepted([first, second, third], 11)
    expect(pass.applied).toEqual([first, third])
    expect(pass.deferred).toEqual([Deferral.cases.Overlapped.make({ rewrite: second })])
    expect(writtenIn("var a = 1\nb", pass.applied)).toBe("let a = 1;\nb")
  })

  it("marks a rewrite whose own edits meet, writes none of it, and goes on with the rest", () => {
    const tangled = rewrite("lets:check", [edit(0, 3, "let"), edit(2, 5, "x")])
    const after = rewrite("semis:check", [edit(9, 9, ";")])
    const pass = accepted([tangled, after], 9)
    expect(pass).toEqual(
      Acceptance.make({ applied: [after], deferred: [Deferral.cases.SelfOverlapping.make({ rewrite: tangled })] })
    )
  })

  it("lets the first of two laws that rewrite one place win it", () => {
    const lets = rewrite("lets:check", [edit(0, 3, "let")])
    const consts = rewrite("consts:check", [edit(0, 3, "const")])
    expect(A.map(accepted([consts, lets], 9).applied, (one) => one.law)).toEqual(["consts:check"])
    expect(A.map(accepted([lets, consts], 9).applied, (one) => one.law)).toEqual(["lets:check"])
  })

  it("marks a rewrite with an edit that ends past the end of the text, writes none of it, and goes on", () => {
    const past = rewrite("semis:check", [edit(0, 0, "// a\n"), edit(10, 10, ";")])
    const lets = rewrite("lets:check", [edit(0, 3, "let")])
    const pass = accepted([past, lets], 9)
    expect(pass).toEqual(
      Acceptance.make({ applied: [lets], deferred: [Deferral.cases.OutOfText.make({ rewrite: past })] })
    )
  })

  it("marks a rewrite with an edit that ends before it starts, and writes none of it", () => {
    const backwards = rewrite("semis:check", [edit(5, 2, ";")])
    const lets = rewrite("lets:check", [edit(0, 3, "let")])
    expect(accepted([backwards, lets], 9)).toEqual(
      Acceptance.make({ applied: [lets], deferred: [Deferral.cases.OutOfText.make({ rewrite: backwards })] })
    )
  })

  it("writes an insertion at the very end of the text", () => {
    const semis = rewrite("semis:check", [edit(9, 9, ";")])
    expect(accepted([semis], 9).applied).toEqual([semis])
  })

  it("reads the same in its piped form", () => {
    const lets = rewrite("lets:check", [edit(0, 3, "let")])
    expect(pipe([lets], accepted(9)).applied).toEqual([lets])
  })
})

describe("appliedTo", () => {
  it("gives the text unchanged for no edit, the empty text too", () => {
    expect(appliedTo("var a = 1", [])).toBe("var a = 1")
    expect(appliedTo("", [])).toBe("")
  })

  it("writes each edit at offsets of the text given, whatever order the edits come in", () => {
    expect(appliedTo("abcde", [edit(4, 5, "Y"), edit(0, 1, "X")])).toBe("XbcdY")
    expect(appliedTo("abcde", [edit(1, 3, ""), edit(3, 3, "-")])).toBe("a-de")
  })

  it("writes an insertion before a replacement that starts at the same offset", () => {
    expect(appliedTo("var a = 1", [edit(0, 3, "let"), edit(0, 0, "export ")])).toBe("export let a = 1")
    expect(appliedTo("var a = 1", [edit(0, 0, "export "), edit(0, 3, "let")])).toBe("export let a = 1")
  })

  it("keeps the order given for insertions at one offset", () => {
    expect(appliedTo("x", [edit(0, 0, "a"), edit(0, 0, "b")])).toBe("abx")
    expect(appliedTo("x", [edit(0, 0, "b"), edit(0, 0, "a")])).toBe("bax")
  })

  it("writes edits at both ends of the text, and one over the whole of it", () => {
    expect(appliedTo("let a = 1", [edit(9, 9, ";"), edit(0, 0, "export ")])).toBe("export let a = 1;")
    expect(appliedTo("var", [edit(0, 3, "let")])).toBe("let")
    expect(appliedTo("", [edit(0, 0, "let a = 1")])).toBe("let a = 1")
  })

  it("reads the same in its piped form", () => {
    expect(pipe("var a = 1", appliedTo([edit(0, 3, "let")]))).toBe("let a = 1")
  })
})

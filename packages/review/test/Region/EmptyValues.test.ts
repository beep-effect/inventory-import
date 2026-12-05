import { describe, expect, it } from "@effect/vitest"
import { assertDefined, assertFalse, assertNone, assertTrue } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { emptyState } from "@inventory/review/Draft/DraftStart.rules"
import { reasonOf, whyShown } from "@inventory/review/Draft/DraftWords.rules"
import { fixableBy, viewRows } from "@inventory/review/Draft/Standing.rules"
import { defaultReviewWords } from "@inventory/review/Region/ReviewWords.data"
import { Choice } from "@inventory/review/Region/values/Choice.value"
import { Problem } from "@inventory/review/Region/values/Problem.value"
import { ProblemAnswer } from "@inventory/review/Region/values/ProblemAnswer.value"
import { ProblemKind } from "@inventory/review/Region/values/ProblemKind.value"
import { ReviewRow } from "@inventory/review/Region/values/ReviewRow.value"
import type { RowStanding } from "@inventory/review/Region/values/RowStanding.value"
import { columns } from "@inventory/review/fixtures/fabrication"

/** `n` copies of `word`, spaced: a Why of so many words. */
const words =
  (word: string) =>
  (n: number): string =>
    A.join(
      A.makeBy(n, () => word),
      " "
    )

const reasonFor = (input: { readonly standing: RowStanding; readonly kind: ProblemKind }): string => {
  const row = ReviewRow.make({ id: "r1", line: 2, cells: { name: "Washer" }, standing: input.standing })
  const [view] = viewRows({
    columns,
    rows: [row],
    state: emptyState,
    recheck: O.none(),
    fixable: fixableBy([input.kind]),
    rejects: false
  })
  assertDefined(view)
  return reasonOf({ view, kinds: HashMap.make([input.kind.id, input.kind]), words: defaultReviewWords })
}

describe("review refuses empty rivals and choices, and a blank reason falls back (answer 8)", () => {
  it("a problem with an empty rivals list is refused, so the row never turns Ready without a word", () => {
    const isProblem = S.is(Problem)
    assertFalse(isProblem(Struct.assign(Problem.make({ kind: "copy" }), { rivals: O.some([]) })))
    assertTrue(isProblem(Problem.make({ kind: "copy", rivals: O.some(["r2"]) })))
    assertNone(S.decodeOption(Problem)({ kind: "copy", rivals: [] }))
  })

  it("a pick with no choices is refused, so no picker is drawn with nothing to press", () => {
    const isAnswer = S.is(ProblemAnswer)
    assertFalse(isAnswer({ kind: "Pick", column: "unit", choices: [] }))
    assertTrue(isAnswer({ kind: "Pick", column: "unit", choices: [Choice.make({ value: "m", label: "m" })] }))
  })

  it("a blank left-out reason is absent: the Reason cell says the status word", () => {
    const kind = ProblemKind.make({ id: "copy", label: "Copy", tone: "Decision", fixable: true })
    expect(reasonFor({ standing: { kind: "LeftOut", reason: "  ", problem: O.none() }, kind })).toBe(
      defaultReviewWords.out
    )
    expect(reasonFor({ standing: { kind: "LeftOut", reason: "Copy of row 3", problem: O.none() }, kind })).toBe(
      "Copy of row 3"
    )
  })

  it("a blank help is absent: the Reason cell says the kind's label", () => {
    const kind = ProblemKind.make({ id: "cost", label: "Cost is missing", tone: "Decision", fixable: true })
    const problem = Problem.make({ kind: "cost", answer: { kind: "Type", column: "unitCost" } })
    const standing = ReviewRow.standingOf(O.some(problem))
    expect(reasonFor({ standing, kind: ProblemKind.make(Struct.assign(kind, { help: O.some("") })) })).toBe(
      "Cost is missing"
    )
    expect(reasonFor({ standing, kind: ProblemKind.make(Struct.assign(kind, { help: O.some(" ") })) })).toBe(
      "Cost is missing"
    )
    expect(
      reasonFor({ standing, kind: ProblemKind.make(Struct.assign(kind, { help: O.some("Each needs a cost.") })) })
    ).toBe("Each needs a cost.")
  })

  it("a Why shows at most 25 words, cut with an ellipsis; one within the budget shows whole", () => {
    const within = { basis: words("a")(20), detail: O.some(words("b")(5)) }
    expect(whyShown(within)).toStrictEqual({ basis: within.basis, detail: within.detail })
    expect(whyShown({ basis: words("a")(26), detail: O.some("more") })).toStrictEqual({
      basis: `${words("a")(25)}…`,
      detail: O.none()
    })
    expect(whyShown({ basis: words("a")(20), detail: O.some(words("b")(10)) })).toStrictEqual({
      basis: words("a")(20),
      detail: O.some(`${words("b")(5)}…`)
    })
    expect(whyShown({ basis: words("a")(25), detail: O.some("more") })).toStrictEqual({
      basis: `${words("a")(25)}…`,
      detail: O.none()
    })
  })
})

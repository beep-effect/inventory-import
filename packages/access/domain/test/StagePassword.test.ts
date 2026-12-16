/**
 * What {@link passwordToVerify} accepts on a deployed stage (decision "infra, the test accounts' password"): the
 * stage's own opens them, and the one written in the repository opens nothing there.
 *
 * @packageDocumentation
 */

import { describe, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as Arbitrary from "effect/Arbitrary"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { passwordToVerify } from "@inventory/access-domain/Session/StagePassword.rules"

const repository = "local-test-password"
const onStage = (typed: string) => passwordToVerify({ stage: O.some("9c41d0aa72e6b3f5d2a17c08"), repository, typed })

describe("the password held against a stored hash", () => {
  it("is what the person typed where no stage password is set: a developer's machine, and production", () => {
    assertSome(passwordToVerify({ stage: O.none(), repository, typed: repository }), repository)
    assertSome(passwordToVerify({ stage: O.none(), repository, typed: "her-own-password" }), "her-own-password")
  })

  it("is the repository's when the stage's own password is typed, so a seeded test account opens", () => {
    assertSome(onStage("9c41d0aa72e6b3f5d2a17c08"), repository)
  })

  it("is nothing when the repository's password is typed on a stage with its own: refused without a look", () => {
    assertNone(onStage(repository))
  })

  it("is what was typed for any other password, and a near miss of the stage's is not the stage's", () => {
    for (const typed of ["her-own-password", "9c41d0aa72e6b3f5d2a17c0", "9c41d0aa72e6b3f5d2a17c089", ""]) {
      assertSome(onStage(typed), typed)
    }
  })
})

// The comparator's zero padding must never confuse unequal lengths or UTF-16 code units.
it.prop(
  "stage password selection agrees with exact text equality",
  [Arbitrary.schema(S.String), Arbitrary.schema(S.String), Arbitrary.schema(S.String)],
  ([stage, repository, typed]) => {
    const actual = passwordToVerify({ stage: O.some(stage), repository, typed })
    const expected = typed === stage ? O.some(repository) : typed === repository ? O.none() : O.some(typed)
    O.match(expected, {
      onNone: () => assertNone(actual),
      onSome: (password) => assertSome(actual, password)
    })
  }
)

it("keeps empty, NUL, and surrogate code units distinct", () => {
  for (const stage of ["", "\0", "a\0", "😀", "\ud800", "\udfff"]) {
    for (const typed of ["", "\0", "a", "a\0", "😀", "\ud800", "\udfff"]) {
      assertSome(passwordToVerify({ stage: O.some(stage), repository, typed }), typed === stage ? repository : typed)
    }
  }
})

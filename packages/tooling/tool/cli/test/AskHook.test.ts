/**
 * `hook ask`'s rule: a question to Benjamin has exactly one option whose label ends "(Recommended)", and it is first.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone } from "@effect/vitest/utils"
import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { askRefusal } from "../src/commands/Hook/AskHook.rules.ts"

/** A PreToolUse payload for one question with these option labels. */
const payload = (...labels: ReadonlyArray<string>): string =>
  S.encodeUnknownResult(S.fromJsonString(S.Unknown))({
    tool_name: "AskUserQuestion",
    tool_input: {
      questions: [
        {
          question: "Where should the fix run?",
          header: "Where",
          multiSelect: false,
          options: A.map(labels, (label) => ({ label, description: "what happens" }))
        }
      ]
    }
  }).pipe(Result.getOrThrow)

describe("hook ask", () => {
  it("lets through a question whose first option, and only it, is recommended", () => {
    assertNone(askRefusal(payload("Pre-commit (Recommended)", "Pre-push")))
  })

  it("refuses a question with no recommended option, naming it", () => {
    const said = askRefusal(payload("Pre-commit", "Pre-push"))
    expect(O.getOrElse(said, () => "")).toContain(
      `"Where should the fix run?": no option's label ends "(Recommended)".`
    )
  })

  it("refuses a recommended option that is not first", () => {
    const said = askRefusal(payload("Pre-push", "Pre-commit (Recommended)"))
    expect(O.getOrElse(said, () => "")).toContain("is not the first")
  })

  it("refuses two recommended options", () => {
    const said = askRefusal(payload("Pre-commit (Recommended)", "Pre-push (Recommended)"))
    expect(O.getOrElse(said, () => "")).toContain("2 options are marked")
  })

  it("lets through a payload it cannot read", () => {
    assertNone(askRefusal("not json"))
  })
})

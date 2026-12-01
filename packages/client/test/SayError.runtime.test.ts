/**
 * What the app gives `sayError` at start, kept in `SayError.runtime.ts` and read by `SayError.rules.ts`. The claims
 * that would hurt if wrong: before the app gives anything a failure still reads in the fallback words, with no
 * reference and nothing logged; and what the app gives afterwards, through the runtime file, is what the sentences read,
 * so the two files share one install for the page.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { vi } from "vitest"

import { TraceId } from "@inventory/kernel/Ids"

const opened = TraceId.make("0123456789abcdef0123456789abcdef")

/** The catalog's model failure, as this package meets it: an error of another package, read by its shape. */
class AiUnavailable extends S.TaggedError<AiUnavailable, { readonly brand: unique symbol }>()("AiUnavailable", {
  kind: S.String,
  reason: S.String
}) {}

/** A model's refusal, as a web package declares one. */
class TooHigh extends S.TaggedError<TooHigh, { readonly brand: unique symbol }>()("TooHigh", { limit: S.Finite }) {}

describe("what the app installs for sayError", () => {
  it.effect(
    "says each failure in its fallback words until the app installs its own, then in the words installed",
    Effect.fnUntraced(function* (): Effect.fn.Return<void> {
      // A fresh page: nothing installed yet.
      vi.resetModules()
      const [rules, runtime] = yield* Effect.all(
        [
          Effect.promise(() => import("@inventory/client/SayError.rules")),
          Effect.promise(() => import("@inventory/client/SayError.runtime"))
        ],
        { concurrency: 1 }
      )
      const said = (error: unknown) => rules.sayError(error, { fields: {} })
      const bug = () => O.getOrThrow(rules.failureOf(Cause.die(new TypeError("row is undefined"))))

      expect(said(bug())).toEqual({
        title: "Something went wrong on our side",
        sentence: "It may not have gone through. Reload the page to see what is stored before trying again.",
        problems: [],
        reference: O.none()
      })
      expect(said(AiUnavailable.make({ kind: "down", reason: "provider said 503" })).sentence).toBe(
        "The model is not answering right now. Try again later."
      )
      expect(said(TooHigh.make({ limit: 3 })).title).toBe("Something went wrong")

      const logged: Array<unknown> = []
      runtime.installFailureReporting({ failure: (error) => logged.push(error), defect: () => O.some(opened) })
      runtime.installTroubleSentences({ down: "The model is down." })
      runtime.installRejectionSentences(TooHigh, {
        TooHigh: ({ limit }) => ({ title: "Too high", sentence: `Use ${limit} or less.` })
      })

      expect(said(bug()).reference).toEqual(O.some(opened))
      expect(said(AiUnavailable.make({ kind: "down", reason: "provider said 503" })).sentence).toBe(
        "The model is down."
      )
      const refused = TooHigh.make({ limit: 3 })
      expect(said(refused)).toEqual({
        title: "Too high",
        sentence: "Use 3 or less.",
        problems: [],
        reference: O.none()
      })
      expect(logged).toContain(refused)
    })
  )
})

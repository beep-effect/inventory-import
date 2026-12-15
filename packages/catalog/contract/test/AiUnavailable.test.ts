/**
 * Checks that the published AI failure describes retry behavior consistently with a malformed answer from the server.
 * The failure permits retry and its message tells the reader to try again.
 *
 * **Details**
 *
 * decision: 2026-12-01-when-ai-cannot-answer-the-person-is-told-at-once
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"
import { AiTrouble } from "@inventory/catalog-contract/Answer/values/AiTrouble.value"

import { $I } from "../src/internal/identity.ts"

it("describes a bad answer as one that may be retried, as its sentence says", () => {
  // The document names the error by reference; its definitions hold the field's words.
  const document = S.toJsonSchemaDocument(AiUnavailable)
  expect(R.values(document.definitions)).toContainEqual(
    expect.objectContaining({
      properties: expect.objectContaining({
        retryable: expect.objectContaining({
          allOf: [
            {
              description: expect.stringMatching(
                /^True when trying again may work: a busy or down provider, or a bad answer/
              )
            }
          ]
        })
      })
    })
  )
  const bad = aiUnavailable({ kind: "BadAnswer", retryable: true })
  expect(Str.endsWith("try again.")(bad.reason)).toBe(true)
})

it("makes a bad answer retryable whatever it is given, and leaves every other trouble as given", () => {
  expect(aiUnavailable({ kind: "BadAnswer", retryable: false }).retryable).toBe(true)
  expect(aiUnavailable({ kind: "Refused", retryable: false }).retryable).toBe(false)
  expect(aiUnavailable({ kind: "Busy", retryable: true }).retryable).toBe(true)
})

/**
 * No model could answer
 *
 * **Details**
 *
 * What the model port fails with, in the shape `AiUnavailable.mapError` reads: a trouble and whether a retry may help.
 */
class ModelUnavailable extends S.TaggedError<ModelUnavailable, { readonly brand: unique symbol }>(
  $I.id("ModelUnavailable")
)("ModelUnavailable", { trouble: AiTrouble, retryable: S.Boolean }, { description: "No model could answer" }) {}

/** The model port's failure, as `AiUnavailable.mapError` turns it into the contract's error. */
const mapped = (trouble: "BadAnswer" | "Refused") =>
  Effect.fail(ModelUnavailable.make({ trouble, retryable: false })).pipe(AiUnavailable.mapError, Effect.flip)

it.effect("tells the person a bad answer may be tried again when the driver says it will not ask again itself", () =>
  Effect.all({ bad: mapped("BadAnswer"), refused: mapped("Refused") }, { concurrency: 1 }).pipe(
    Effect.map(({ bad, refused }) =>
      expect([bad.kind, bad.retryable, refused.kind, refused.retryable]).toEqual(["BadAnswer", true, "Refused", false])
    )
  )
)

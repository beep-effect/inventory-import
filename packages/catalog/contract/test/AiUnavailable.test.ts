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
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { AiUnavailable, aiUnavailable } from "@inventory/catalog-contract/Answer/AiUnavailable.rejection"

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

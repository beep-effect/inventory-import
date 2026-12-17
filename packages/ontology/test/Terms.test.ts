/**
 * Checks that the vocabulary decodes strictly and passes coherence with its ratified exceptions. The test supplies
 * the accepted parentless classes and decision numbers explicitly. The coherence suite reads the committed log
 * and exception list directly.
 *
 * **Details**
 *
 * decision: 2026-11-26-accept-the-party-vocabulary
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import { Vocabulary } from "@beep/vocabulary/Model"
import { ExceptionList, coherenceFindings } from "@beep/vocabulary/Rules"

import { vocabulary } from "@inventory/kernel/Terms"

const strict = { onExcessProperty: "error", errors: "all" } as const

const exceptions = [
  {
    class: "Role",
    reason: "Its individuals are the concepts of MemberRoleScheme; gist:Permission fits once permits exists.",
    ratification: { decision: 97 }
  },
  {
    class: "Party",
    reason:
      "gist 14.1.0 has no party class; Party gathers Person and Organization, which keep their gist parents, and supplies no identity.",
    ratification: { decision: 176 }
  }
]

describe("the vocabulary", () => {
  it.effect(
    "decodes strictly and is coherent with Role's and Party's exceptions and decisions 97, 111 and 176",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, S.SchemaError> {
      const decoded = yield* Vocabulary.decodeEffect(vocabulary, strict)
      const list = yield* ExceptionList.decodeEffect(exceptions, strict)
      expect(vocabulary.version).toBe("0.3.0")
      expect(R.size(decoded.classes)).toBe(29)
      expect([R.size(decoded.objectProperties), R.size(decoded.datatypeProperties)]).toStrictEqual([62, 39])
      expect(R.size(decoded.schemes)).toBe(18)
      expect(R.keys(decoded.gist.properties)).toStrictEqual([
        "isCategorizedBy",
        "isAbout",
        "atDateTime",
        "name",
        "hasAddress"
      ])
      expect(
        coherenceFindings({ vocabulary: decoded, exceptions: list, decisions: HashSet.make(97, 111, 176, 180, 181) })
      ).toEqual([])
    })
  )
})

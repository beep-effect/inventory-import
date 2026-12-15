import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Str from "effect/String"

import { AnnotationId } from "@beep/annotation/AnnotationId"
import { contains } from "@beep/annotation/Containment"
import type { TextDocument } from "@beep/annotation/Kinds"
import { DocumentKinds, OaKinds } from "@beep/annotation/Kinds"

import { fcRuns } from "./support/fcRuns.ts"
import { containmentCase, documentCase } from "./support/generators.ts"

const runs = { arbitrary: fcRuns(200) }

const within = contains(DocumentKinds)

type PairCheck = {
  readonly document: TextDocument
  readonly outer: AnnotationId
  readonly inner: AnnotationId
  readonly ids: ReadonlyArray<AnnotationId>
}

const expectTransitive = ({ document, outer, inner, ids }: PairCheck): void => {
  for (const innermost of ids) {
    if (within(document, inner, innermost)) expect(within(document, outer, innermost)).toBe(true)
  }
}

const expectPair = (check: PairCheck): void => {
  const { document, outer, inner } = check
  const holds = within(document, outer, inner)
  expect(within(outer, inner)(document)).toBe(holds)
  if (holds) {
    expect(within(document, inner, outer)).toBe(false)
    expectTransitive(check)
  }
}

const expectStrictOrder = (document: TextDocument): void => {
  const ids = document.annotations.pipe(HashMap.keys, A.fromIterable)
  for (const outer of ids) {
    expect(within(document, outer, outer)).toBe(false)
    for (const inner of ids) expectPair({ document, outer, inner, ids })
  }
}

describe("@beep/annotation containment", () => {
  it.prop(
    "L2-5 containment is a strict order with a level tie-break on equal spans",
    [documentCase],
    ([{ document }]) => expectStrictOrder(document),
    runs
  )

  it.prop(
    "L2-5 a one-sentence paragraph contains its sentence and a word over a sentence's range does not",
    [containmentCase],
    ([{ document, roles }]) => {
      expectStrictOrder(document)
      const strictInclusion = "strict inclusion with a non-decreasing level contains"
      expect(within(document, roles.section, roles.sentence), strictInclusion).toBe(true)
      expect(within(document, roles.title, roles.word), strictInclusion).toBe(true)
      const equalSpans = "on equal spans the lower level contains and an equal level does not"
      expect(within(document, roles.paragraph, roles.sentence), equalSpans).toBe(true)
      expect(within(document, roles.sentence, roles.word), equalSpans).toBe(true)
      expect(within(document, roles.section, roles.title), equalSpans).toBe(true)
      expect(
        [within(document, roles.title, roles.figure), within(document, roles.figure, roles.title)],
        equalSpans
      ).toEqual([false, false])
      expect(within(document, roles.sentence, roles.paragraph), equalSpans).toBe(false)
      expect(
        [within(document, roles.wordOverWhole, roles.sentence), within(document, roles.sentence, roles.wordOverWhole)],
        "a word whose range includes a sentence does not contain it, and the sentence does not cover the word"
      ).toEqual([false, false])
      for (const other of [roles.section, roles.paragraph, roles.sentence, roles.word]) {
        for (const outsider of [roles.mention, roles.twoTargets]) {
          expect(
            [within(document, other, outsider), within(document, outsider, other)],
            "a Mention and a two-target annotation take no part"
          ).toEqual([false, false])
        }
      }
    },
    runs
  )

  it.prop(
    "L2-5 an absent id or a kind outside the registry takes no part",
    [containmentCase],
    ([{ document, roles }]) => {
      const absent = AnnotationId.make(`sha256:${Str.repeat(64)("0")}`)
      expect([within(document, absent, roles.sentence), within(document, roles.section, absent)]).toEqual([
        false,
        false
      ])
      expect(
        contains(OaKinds)(document, roles.section, roles.sentence),
        "the OA kinds hold no Section, so a Section has no level there"
      ).toBe(false)
      expect(contains(OaKinds)(document, roles.paragraph, roles.sentence)).toBe(true)
    },
    runs
  )
})

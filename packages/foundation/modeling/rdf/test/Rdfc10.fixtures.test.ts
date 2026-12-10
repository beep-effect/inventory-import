import { expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { CanonicalForm } from "@beep/rdf/Canonical"
import { CanonicalWorkBound, CanonicalizationLimitExceeded, canonicalize } from "@beep/rdf/Canonical"
import { makeDataset } from "@beep/rdf/Rdf"

import { parseNQuads } from "./support/NQuads.ts"

const fixtures: Readonly<Record<string, string>> = import.meta.glob<string>("./fixtures/rdfc10/*.nq", {
  eager: true,
  import: "default",
  query: "?raw"
})

const fixture = (name: string): O.Option<string> => R.get(fixtures, `./fixtures/rdfc10/${name}`)

const testIds = pipe(
  R.keys(fixtures),
  A.filterMap((path) =>
    O.fromNullishOr(/test(\d{3})-in\.nq$/u.exec(path)).pipe(
      O.flatMap((match) => O.fromUndefinedOr(match[1])),
      Result.fromOption(() => undefined)
    )
  ),
  A.sort(Str.Order)
)

const canonicalizeText = (text: string) => canonicalize(makeDataset(parseNQuads(text)))

it.layer(Digest.layerWebCrypto, { timeout: "60 seconds" })("RDFC-1.0 W3C fixtures", (it) => {
  it.effect("vendors a subset with expected outputs and one negative test", () =>
    Effect.sync(() => {
      expect(testIds.length).toBe(24)
      expect(A.filter(testIds, (id) => O.isNone(fixture(`test${id}-rdfc10.nq`)))).toStrictEqual(["074"])
    })
  )

  it.effect(
    "relates blank nodes through a blank graph name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationLimitExceeded, Digest.Digest> {
      const form = yield* canonicalizeText(
        A.join(
          [
            "_:a <https://example.test/p> <https://example.test/o> _:g1 .",
            "_:b <https://example.test/p> <https://example.test/o> _:g2 ."
          ],
          "\n"
        )
      )
      expect(form.nquads).toBe(
        A.join(
          [
            "_:c14n0 <https://example.test/p> <https://example.test/o> _:c14n1 .",
            "_:c14n2 <https://example.test/p> <https://example.test/o> _:c14n3 .",
            ""
          ],
          "\n"
        )
      )
    })
  )

  it.effect(
    "labels K4 in order, permuting three related nodes",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationLimitExceeded, Digest.Digest> {
      const labels = ["x0", "x1", "x2", "x3"]
      const edges = A.flatMap(labels, (from) =>
        A.map(
          A.filter(labels, (to) => to !== from),
          (to) => `_:${from} <https://example.test/p> _:${to} .`
        )
      )
      const form = yield* canonicalizeText(A.join(edges, "\n"))
      const canonical = A.flatMap(A.range(0, 3), (from) =>
        A.map(
          A.filter(A.range(0, 3), (to) => to !== from),
          (to) => `_:c14n${from} <https://example.test/p> _:c14n${to} .\n`
        )
      )
      expect(form.nquads).toBe(A.join(canonical, ""))
    })
  )

  it.effect(
    "sorts lines in code point order, not UTF-16 order",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationLimitExceeded, Digest.Digest> {
      const form = yield* canonicalizeText(
        A.join(
          [
            '<https://example.test/s> <https://example.test/p> "\u{1F303}" .',
            '<https://example.test/s> <https://example.test/p> "\uF600" .'
          ],
          "\n"
        )
      )
      expect(form.nquads).toBe(
        '<https://example.test/s> <https://example.test/p> "\uF600" .\n<https://example.test/s> <https://example.test/p> "\u{1F303}" .\n'
      )
    })
  )

  for (const id of testIds) {
    const input = O.getOrThrow(fixture(`test${id}-in.nq`))
    O.match(fixture(`test${id}-rdfc10.nq`), {
      onSome: (expected) =>
        it.effect(
          `test${id} canonicalizes to the expected N-Quads`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalizationLimitExceeded, Digest.Digest> {
            const form = yield* canonicalizeText(input)
            expect(form.nquads).toBe(expected)
          })
        ),
      onNone: () =>
        it.effect(
          `test${id} is refused at the work bound`,
          Effect.fnUntraced(function* (): Effect.fn.Return<void, CanonicalForm, Digest.Digest> {
            const refusal = yield* Effect.flip(canonicalizeText(input))
            expect(refusal).toStrictEqual(
              CanonicalizationLimitExceeded.make({ limit: CanonicalWorkBound, reached: CanonicalWorkBound + 1 })
            )
          })
        )
    })
  }
})

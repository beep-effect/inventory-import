/**
 * A catalog's English names every case of its schema and no other, and a translation names no case the schema lacks:
 * each refused catalog below is a type error the package's type-check requires.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as R from "effect/Record"
import * as S from "effect/Schema"

import type { Book, Catalog, Translation } from "@beep/locale/Catalog"
import { catalogEditionOf } from "@beep/locale/Catalog"
import { Made, sourceHashOf } from "@beep/locale/Entry"
import { LiteralKit } from "@beep/schema/LiteralKit"

const Reason = S.TaggedUnion({
  Missing: { field: S.String },
  NotOneOf: { field: S.String, value: S.String, count: S.Int }
})

const Heading = LiteralKit(["Needs", "Ready"])

describe("Catalog", () => {
  it("identifies the shipped words independently of declaration order, including every translation and its book", () => {
    const book = { en: { missing: "Missing", ready: "Ready" }, es: { ready: { text: "Sí" } }, "es-MX": {} }
    const edition = catalogEditionOf({ review: { reason: book } })
    expect(catalogEditionOf({ review: { reason: { ...book, en: { ready: "Ready", missing: "Missing" } } } })).toBe(
      edition
    )
    expect(catalogEditionOf({ review: { reason: { ...book, es: { ready: { text: "Si\u0301" } } } } })).not.toBe(edition)
    expect(catalogEditionOf({ review: { reason: { ...book, "es-MX": book.es } } })).not.toBe(edition)
    expect(catalogEditionOf({ "review/extra": { reason: book } })).not.toBe(
      catalogEditionOf({ review: { "extra/reason": book } })
    )
  })

  it("takes one text for each case of a tagged union", () => {
    const reasonWords = {
      Missing: "{$field} is empty.",
      NotOneOf: '{$field} "{$value}" is not one of the {$count} choices.'
    } satisfies Catalog<typeof Reason>
    const book = { cases: Reason, en: reasonWords, es: {}, "es-MX": {} } satisfies Book<typeof Reason>
    expect(R.keys(book.en)).toEqual(["Missing", "NotOneOf"])
  })

  it("takes one text for each word of a LiteralKit", () => {
    const headingWords = { Needs: "Needs a decision", Ready: "Ready" } satisfies Catalog<typeof Heading>
    expect(R.keys(headingWords)).toEqual(["Needs", "Ready"])
  })

  it("takes a translation of some of the cases, each a whole entry", () => {
    const reasonEs = {
      Missing: {
        text: "{$field} está vacío.",
        sourceHash: sourceHashOf("{$field} is empty."),
        made: Made.cases.Written.make({}),
        reviewed: false
      }
    } satisfies Translation<typeof Reason>
    expect(R.keys(reasonEs)).toEqual(["Missing"])
  })

  it("refuses, by type, a case missing or extra, a translated case the schema lacks, a bare text and a missing language", () => {
    // @ts-expect-error `notOneOf` has no words.
    const missingCase = { Missing: "{$field} is empty." } satisfies Catalog<typeof Reason>
    // @ts-expect-error words for a case Reason does not have.
    const extraCase = { Missing: "a", NotOneOf: "b", tooLong: "c" } satisfies Catalog<typeof Reason>
    const gone = { text: "x", sourceHash: sourceHashOf("x"), made: Made.cases.Written.make({}), reviewed: true }
    // @ts-expect-error a translation for a case Reason does not have.
    const extraEs = { gone } satisfies Translation<typeof Reason>
    // @ts-expect-error a translated entry with its text only: how it was made is missing.
    const textOnly = { Missing: { text: "{$field} está vacío." } } satisfies Translation<typeof Reason>
    // @ts-expect-error a book with no Spanish as written in Mexico.
    const noEsMX = { cases: Reason, en: { Missing: "a", NotOneOf: "b" }, es: {} } satisfies Book<typeof Reason>
    // @ts-expect-error `ready` has no words.
    const headingMissing = { Needs: "Needs a decision" } satisfies Catalog<typeof Heading>
    expect([missingCase, extraCase, extraEs, textOnly, noEsMX, headingMissing]).toHaveLength(6)
  })
})

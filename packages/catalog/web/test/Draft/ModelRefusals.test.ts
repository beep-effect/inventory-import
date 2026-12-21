/**
 * Every refusal the catalog's model declares is said on the screen in words of its own, or is named as one no screen
 * meets. The one thing not to break: the refusals are read from the model's commands and the member's Api, never from
 * a list typed here, so a refusal added without words fails this test.
 *
 * @packageDocumentation
 */

import { expect, it } from "@effect/vitest"
import * as Arbitrary from "effect/Arbitrary"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as Str from "effect/String"

import { Catalog } from "@inventory/catalog-domain/Catalog.model"
import { CatalogMemberApi } from "@inventory/catalog-domain/CatalogMember.api"
import { ItemNotFound } from "@inventory/catalog-domain/Item/Item.rejection"
import { ItemChanged } from "@inventory/catalog-domain/Item/commands/EditItem.command"
import { installReviewActFailures } from "@inventory/catalog-web/Draft/ReviewActFailure.rules"
import type { Said } from "@inventory/client/SayError.rules"
import { sayError } from "@inventory/client/SayError.rules"

import { metOnlyBySagas, metOnlyOverApiV1, sentOverApiV1 } from "./ModelRefusals.data.ts"

type Command = (typeof Catalog.commands)[number]
type Refusal = Command["rejects"][number]

/** What `sayError` says of a failure it has no words for: "Something went wrong". */
const fallback = sayError(undefined, { fields: {} })

/** True when a refusal reads as the fallback, or with a blank title or sentence. */
const wordless = (said: Said): boolean =>
  Str.isEmpty(said.title) ||
  Str.isEmpty(said.sentence) ||
  (said.title === fallback.title && said.sentence === fallback.sentence)

/**
 * The tags of the refusals the commands declare that read without words of their own, in order: each refusal once,
 * said from an example built from its own schema.
 */
const wordlessOf = Effect.fnUntraced(function* (
  commands: ReadonlyArray<Command>
): Effect.fn.Return<ReadonlyArray<string>, Arbitrary.SampleError> {
  const refusals = A.dedupeWith(
    A.flatMap(commands, (command): ReadonlyArray<Refusal> => command.rejects),
    (one: Refusal, other: Refusal) => one.tag === other.tag
  )
  const said = yield* Effect.forEach(
    refusals,
    (refusal) =>
      Effect.map(Arbitrary.sampleEffect(Arbitrary.schema(refusal), { count: 1, seed: 17 }), (examples) => ({
        tag: refusal.tag,
        unsaid:
          A.isReadonlyArrayEmpty(examples) ||
          A.some(examples, (example) => example.pipe(sayError({ fields: {} }), wordless))
      })),
    { concurrency: 1 }
  )
  return A.sort(
    A.map(
      A.filter(said, (one) => one.unsaid),
      (one): string => one.tag
    ),
    Str.Order
  )
})

it("names a concurrent edit and a missing item separately", () => {
  installReviewActFailures()
  const conflict = ItemChanged.make({ fields: "{}", aisle: "", version: "edit/other" })
  expect(sayError(conflict, { fields: {} }).title).toBe("Changed by someone else")
  expect(sayError(ItemNotFound.make({}), { fields: {} }).title).toBe("Item not found")
})

it.effect(
  "says every refusal of the model and of the member's Api, but those only the server meets",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
    installReviewActFailures()
    const unsaid = yield* wordlessOf(A.appendAll(Catalog.commands, CatalogMemberApi.commands))
    expect(unsaid).toEqual(A.sort(A.appendAll(metOnlyOverApiV1, metOnlyBySagas), Str.Order))
  })
)

it.effect(
  "says every refusal of a command the screen sends through the member's Api",
  Effect.fnUntraced(function* (): Effect.fn.Return<void, Arbitrary.SampleError> {
    installReviewActFailures()
    const overApiV1 = HashSet.fromIterable<string>(sentOverApiV1)
    const served = A.map(CatalogMemberApi.commands, (command): string => command.tag)
    expect(A.filter(served, (tag) => HashSet.has(overApiV1, tag))).toEqual(A.fromIterable(sentOverApiV1))
    const unsaid = yield* wordlessOf(
      A.filter(CatalogMemberApi.commands, (command) => !HashSet.has(overApiV1, command.tag))
    )
    expect(unsaid).toEqual([])
  })
)

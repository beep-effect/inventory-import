/**
 * What `RemoveImport` answers for an import saved before a confirm's writing was recorded. The one thing not to break:
 * a saved import that does not say its last confirm is written is never taken for one that wrote nothing.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Result from "effect/Result"
import * as S from "effect/Schema"

import { ImportId } from "@inventory/catalog-contract/values/ImportId.id"
import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import * as ImportState from "@inventory/catalog-domain/Import/Import.state"
import * as RemoveImport from "@inventory/catalog-domain/Import/commands/RemoveImport.command"
import { ItemsStillBeingWritten } from "@inventory/catalog-domain/Import/commands/TakeBackImport.command"

const ana = Actor.make({ organizationId: "org-1", memberId: "ana", name: "Ana", role: "editor", agent: O.none() })
const remove = RemoveImport.Command.make({ importId: ImportId.make("0190a5c2-7b1e-4c3a-9f10-4d2e8b6a1c55"), seen: 2 })

/** A reopened import as it was saved, with no key a later version of the import added. */
const saved = {
  status: "Open",
  organizationId: "org-1",
  rows: 3,
  confirms: 1,
  matching: 0,
  columns: "{}",
  changes: 2,
  confirmedAt: 1,
  inForce: 0,
  replaced: 0,
  standing: 1,
  lastGroup: 0,
  topGroup: 0,
  suggestions: 0
}
const answered = (state: unknown) =>
  S.decodeUnknownEffect(ImportState.State)(state).pipe(
    Effect.flatMap(RemoveImport.decide(remove)),
    Effect.map(A.map((event) => event.change)),
    Effect.provideService(CurrentActor, ana),
    Effect.result
  )

describe("removing an import read from its saved state", () => {
  it.effect("is refused where the state does not say its confirm is written", () =>
    Effect.map(answered(saved), (said) => expect(said).toEqual(Result.fail(ItemsStillBeingWritten.make({}))))
  )

  it.effect("is accepted where the state says its confirm is written and wrote nothing", () =>
    Effect.map(answered({ ...saved, writtenAt: 1 }), (said) => expect(said).toEqual(Result.succeed([3])))
  )
})

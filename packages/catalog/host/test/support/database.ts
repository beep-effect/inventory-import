import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { Actor, CurrentActor } from "@inventory/catalog-domain/Actor/Actor.context"
import { Session } from "@inventory/catalog-domain/Actor/Session.middleware"
import { seededEdits } from "@inventory/catalog-domain/Item/ItemEdit.memory"
import { HeldItemsD1 } from "@inventory/catalog-host/HeldItemsD1"
import { ImportListStoreD1 } from "@inventory/catalog-host/ImportListStoreD1"
import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemPagesD1 } from "@inventory/catalog-host/ItemPagesD1"
import { ItemRowStoreD1 } from "@inventory/catalog-host/ItemRowStoreD1"
import { ItemStoreD1 } from "@inventory/catalog-host/ItemStoreD1"
import { ItemsBeforeTheModelD1 } from "@inventory/catalog-host/ItemsBeforeTheModelD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"
import type { SessionLookupShape } from "@inventory/kernel/SessionLookup"
import { SessionLookup, noOperator, noVerdict } from "@inventory/kernel/SessionLookup"

/** The production migrations and the same seed as the app's D1 tests. */
const database = D1Test.layer(
  D1TestOptions.make({
    migrations: new URL("../../../../../apps/inventory/migrations/", import.meta.url),
    seeds: [new URL("../../../../../apps/inventory/seeds/organizations.sql", import.meta.url)]
  })
)

/** D1 and its UUID source for the host adapters. */
export const databaseServices = Layer.merge(database, SecureRandom.layerWebCrypto)

/** Host adapters served by one fresh D1 database. */
export const stores = Layer.mergeAll(
  ImportListStoreD1,
  ImportStoreD1,
  ItemStoreD1,
  HeldItemsD1,
  ItemPagesD1,
  ItemRowStoreD1,
  ItemsBeforeTheModelD1
).pipe(Layer.provideMerge(databaseServices))

/** The seeded editor who owns the catalog fixtures. */
export const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

/** Marcus editing the imported fixtures through the model and its D1 projections. */
export const edits = seededEdits({
  organizationId: editor.organizationId,
  session: Layer.succeedContext(
    Context.make(Session, (effect) =>
      Effect.provideService(
        effect,
        CurrentActor,
        Actor.make({
          memberId: editor.id,
          organizationId: editor.organizationId,
          name: editor.name,
          role: editor.role,
          agent: O.none()
        })
      )
    )
  ),
  lookup: Layer.sync(SessionLookup, () => {
    const verdictOf: SessionLookupShape["verdictOf"] = noVerdict
    const operatorOf: SessionLookupShape["operatorOf"] = noOperator
    const memberNow: SessionLookupShape["memberNow"] = Effect.fn("SessionLookup.memberNow")(({ id, organizationId }) =>
      Effect.succeed(id === editor.id && organizationId === editor.organizationId ? O.some(editor) : O.none())
    )
    return SessionLookup.of({ verdictOf, operatorOf, memberNow })
  })
}).pipe(Effect.orDie)

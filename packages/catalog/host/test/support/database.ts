import * as Layer from "effect/Layer"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { D1Test, D1TestOptions } from "@beep/d1/D1Test"

import { ImportStoreD1 } from "@inventory/catalog-host/ImportStoreD1"
import { ItemStoreD1 } from "@inventory/catalog-host/ItemStoreD1"
import { MemberId, OrganizationId } from "@inventory/kernel/Ids"
import { Member } from "@inventory/kernel/Member"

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
export const stores = Layer.merge(ImportStoreD1, ItemStoreD1).pipe(Layer.provideMerge(databaseServices))

/** The seeded editor who owns the catalog fixtures. */
export const editor = Member.make({
  id: MemberId.make("mem_marcus"),
  name: "Marcus Oyelaran",
  role: "editor",
  organizationId: OrganizationId.make("org_prairie"),
  organizationName: "Example Works (test)"
})

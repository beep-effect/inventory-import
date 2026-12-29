/**
 * The copy on a real PostgreSQL. The tests of one file share a cluster, which is stopped after the last, and each test
 * has a database of its own.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Scope from "effect/Scope"
import * as Digest from "effect/crypto/Digest"
import * as SecureRandom from "effect/crypto/SecureRandom"

import { and, asc, eq } from "drizzle-orm"

import { Postgres } from "@beep/postgres/Postgres"
import { temporaryCluster } from "@beep/postgres/TemporaryPostgres"

import { ComparisonRecord } from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { changeLogMemory } from "@inventory/catalog-domain/Comparison/ChangeLog.memory"
import type { CopyRowsShape } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { CopyRows } from "@inventory/catalog-domain/Comparison/ComparisonCopy.memory"
import { ComparisonCopyLive } from "@inventory/catalog-host/ComparisonCopy"

import { comparisonLedger, comparisonMigrations } from "../../src/internal/comparisonMigrations.ts"
import { comparisonRow } from "../../src/internal/comparisonRow.ts"
import type { Feed } from "./comparisonBench.ts"
import { changeLogOnD1 } from "./inventoryD1.ts"

const scope = Scope.makeUnsafe()
const cluster = Layer.buildWithScope(NodeServices.layer, scope).pipe(
  Effect.flatMap((services) => temporaryCluster.pipe(Scope.provide(scope), Effect.provideContext(services))),
  Effect.cached,
  Effect.runSync
)
/** Stops the cluster when the tests inside it are done. A file that uses {@link feedPostgres} wraps all of them in it. */
export const clusterStopped = Layer.effectDiscard(Effect.addFinalizer((exit) => Scope.close(scope, exit)))

const decodeBody = S.decodeEffect(S.fromJsonString(ComparisonRecord))

const CopyRowsPostgres = Layer.effect(
  CopyRows,
  Effect.gen(function* () {
    const { transaction } = yield* Postgres
    const of: CopyRowsShape["of"] = ({ organizationId, generation }) =>
      transaction((tx) =>
        tx
          .select({ body: comparisonRow.body })
          .from(comparisonRow)
          .where(
            and(
              eq(comparisonRow.organizationId, organizationId),
              eq(comparisonRow.generation, generation),
              eq(comparisonRow.kind, "Item")
            )
          )
          .orderBy(asc(comparisonRow.item))
      ).pipe(
        Effect.flatMap(Effect.forEach(({ body }) => decodeBody(body), { concurrency: 1 })),
        Effect.map(A.map(({ fields }) => ItemFields.make(fields))),
        Effect.orDie
      )
    return CopyRows.of({ of })
  })
)

const platform = Layer.merge(Digest.layerWebCrypto, SecureRandom.layerWebCrypto)

/**
 * The copy in an empty PostgreSQL database. `Postgres` is a second pool on that database, for what a test does behind
 * the copy's back.
 */
const copyPostgres = Layer.unwrap(
  Effect.gen(function* () {
    const { fresh } = yield* cluster
    const url = yield* fresh
    const beside = Postgres.layer({ url, ledger: comparisonLedger, migrations: comparisonMigrations })
    return Layer.merge(ComparisonCopyLive(url), Layer.provideMerge(CopyRowsPostgres, beside))
  })
)

/** The feed with its copy in PostgreSQL and its log in memory. */
export const feedPostgres: Layer.Layer<Feed | Postgres> = copyPostgres.pipe(
  Layer.provideMerge(changeLogMemory),
  Layer.provideMerge(platform),
  Layer.orDie
)

/** The feed with its copy in PostgreSQL and its inventory and log on a migrated D1: the two real databases. */
export const feedFromD1ToPostgres: Layer.Layer<Feed | Postgres> = copyPostgres.pipe(
  Layer.provideMerge(changeLogOnD1),
  Layer.provideMerge(platform),
  Layer.orDie
)

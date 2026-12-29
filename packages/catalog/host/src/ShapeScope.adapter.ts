/**
 * The published build a member may read, from PostgreSQL.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import type * as O from "effect/Option"

import { and, eq } from "drizzle-orm"

import { Postgres } from "@beep/postgres/Postgres"

import type { ShapeScopeShape } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { ShapeScope } from "@inventory/catalog-domain/Comparison/ShapeScope.port"
import { ComparisonScope } from "@inventory/catalog-domain/Comparison/values/ComparisonScope.value"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { comparisonRow, markerKey } from "./internal/comparisonRow.ts"
import { decodeStoredRows, storageRefused } from "./internal/storage.ts"

const decodeScopes = decodeStoredRows({ row: ComparisonScope, step: "ShapeScope.of" })

/**
 * `ShapeScope` over the published markers. The organization comes from the member and nowhere else.
 *
 * @category layers
 */
export const ShapeScopePostgres: Layer.Layer<ShapeScope, never, Postgres> = Layer.effect(
  ShapeScope,
  Effect.gen(function* () {
    const { transaction } = yield* Postgres
    const of: ShapeScopeShape["of"] = Effect.fn("ShapeScope.of")(function* ({
      organizationId
    }): Effect.fn.Return<O.Option<ComparisonScope>, StorageUnavailable> {
      const scopes = yield* transaction((tx) =>
        tx
          .select({ organizationId: comparisonRow.organizationId, generation: comparisonRow.generation })
          .from(comparisonRow)
          .where(and(eq(comparisonRow.organizationId, organizationId), eq(comparisonRow.key, markerKey)))
      ).pipe(decodeScopes, storageRefused({ step: "ShapeScope.of", during: "Read" }))
      return A.head(scopes)
    })
    return ShapeScope.of({ of })
  })
)

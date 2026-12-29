/**
 * The copy of the inventory in PostgreSQL.
 *
 * **Details**
 *
 * Every write locks the organization's build row before it reads or changes anything, so two relays on one
 * organization take turns and each sees where the other left the build. What a change does and the build's new
 * position are committed together.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import * as Layer from "effect/Layer"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"
import * as Digest from "effect/crypto/Digest"

import { and, asc, eq, gt, ne, not, sql } from "drizzle-orm"

import type { Builders } from "@beep/postgres/Postgres"
import { Postgres } from "@beep/postgres/Postgres"
import { withStatics } from "@beep/schema/SchemaUtils"

import { comparisonDigest } from "@inventory/catalog-contract/Comparison/ComparisonDigest.rules"
import { ComparisonChange } from "@inventory/catalog-contract/Comparison/values/ComparisonChange.value"
import {
  ComparisonRecord,
  comparisonFormat
} from "@inventory/catalog-contract/Comparison/values/ComparisonRecord.value"
import { CoverageMarker } from "@inventory/catalog-contract/Comparison/values/Coverage.value"
import { LogPosition } from "@inventory/catalog-contract/Comparison/values/LogPosition.value"
import { SourceCut } from "@inventory/catalog-contract/Comparison/values/SourceCut.value"
import { ItemFields } from "@inventory/catalog-contract/Item/values/ItemFields.value"
import { outcomeOn } from "@inventory/catalog-domain/Comparison/ApplyOutcome.rules"
import type { ComparisonCopyShape } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { ComparisonCopy } from "@inventory/catalog-domain/Comparison/ComparisonCopy.port"
import { UnreadableItem } from "@inventory/catalog-domain/Comparison/UnreadableItem.rejection"
import { ApplyOutcome } from "@inventory/catalog-domain/Comparison/values/ApplyOutcome.value"
import { CopyProgress } from "@inventory/catalog-domain/Comparison/values/CopyProgress.value"
import { OrganizationId } from "@inventory/kernel/Ids"
import type { StorageUnavailable } from "@inventory/kernel/Storage"

import { comparisonBuild } from "./comparisonBuild.ts"
import { comparisonRow, itemName } from "./comparisonRow.ts"
import { decodeStoredRows, storageRefused } from "./storage.ts"

const Marker = S.fromJsonString(CoverageMarker).pipe(
  withStatics((schema) => ({ encodeEffect: S.encodeEffect(schema) }))
)

const Stored = S.fromJsonString(ComparisonRecord).pipe(
  withStatics((schema) => ({ decodeEffect: S.decodeEffect(schema), encodeEffect: S.encodeEffect(schema) }))
)

const decodeProgress = decodeStoredRows({ row: CopyProgress, step: "ComparisonCopy.progress" })
const decodeIds = decodeStoredRows({
  row: S.Struct({ organizationId: OrganizationId }),
  step: "ComparisonCopy.organizations"
})
const decodeMarkers = decodeStoredRows({ row: S.Struct({ body: Marker }), step: "ComparisonCopy.published" })

const decodeContents = decodeStoredRows({
  row: S.Struct({ at: CopyProgress, item: S.OptionFromNullOr(S.Struct({ name: S.String, body: S.String })) }),
  step: "ComparisonCopy.contents"
})

const ofOrganization = (organizationId: OrganizationId) => eq(comparisonBuild.organizationId, organizationId)

const buildOf = ({ tx, organizationId }: { readonly tx: Builders; readonly organizationId: OrganizationId }) =>
  tx.select().from(comparisonBuild).where(ofOrganization(organizationId))

/** Locks the organization's build until the transaction ends, and says where it stands. */
const held = (input: { readonly tx: Builders; readonly organizationId: OrganizationId }) =>
  buildOf(input).for("update").pipe(decodeProgress, Effect.map(A.head))

type NewRow = typeof comparisonRow.$inferInsert

/** The row of an item in the form a browser reads. */
const rowOf = ({
  build: { organizationId, generation },
  position,
  fields
}: {
  readonly build: Pick<CopyProgress, "organizationId" | "generation">
  readonly position: LogPosition
  readonly fields: ItemFields
}): Effect.Effect<NewRow, S.SchemaError> =>
  Stored.encodeEffect(ComparisonRecord.make({ organizationId, position, format: comparisonFormat, fields })).pipe(
    Effect.map((body) => ({
      organizationId,
      generation,
      kind: "Item",
      item: itemName({ organizationId, sku: fields.sku }),
      position,
      body
    }))
  )

/** Stores the rows, each in place of the one that had its name. */
const store = ({ tx, rows }: { readonly tx: Builders; readonly rows: ReadonlyArray<NewRow> }) =>
  A.match(rows, {
    onEmpty: () => Effect.void,
    onNonEmpty: (some) =>
      tx
        .insert(comparisonRow)
        .values([...some])
        .onConflictDoUpdate({
          target: [comparisonRow.organizationId, comparisonRow.generation, comparisonRow.item],
          set: { position: sql`excluded.position`, body: sql`excluded.body` }
        })
        .pipe(Effect.asVoid)
  })

/** Moves the build to the change's position and makes the change on its items. */
const change = ({
  tx,
  progress,
  made
}: {
  readonly tx: Builders
  readonly progress: CopyProgress
  readonly made: ComparisonChange
}) => {
  const { organizationId, generation } = progress
  const moved = tx.update(comparisonBuild).set({ position: made.position }).where(ofOrganization(organizationId))
  return Effect.andThen(
    moved,
    ComparisonChange.match(made, {
      Upsert: ({ fields, position }) =>
        Effect.flatMap(rowOf({ build: progress, position, fields: ItemFields.make(fields) }), (row) =>
          store({ tx, rows: [row] })
        ),
      Delete: ({ sku }) =>
        tx
          .delete(comparisonRow)
          .where(
            and(
              eq(comparisonRow.organizationId, organizationId),
              eq(comparisonRow.generation, generation),
              eq(comparisonRow.item, itemName({ organizationId, sku }))
            )
          )
          .pipe(Effect.asVoid)
    })
  )
}

/** Goes on with the build a conditional update moved, and says whether there was one. */
const whenMoved =
  <Row, E, R>(next: (row: Row) => Effect.Effect<unknown, E, R>) =>
  <E1, R1>(update: Effect.Effect<ReadonlyArray<Row>, E1, R1>): Effect.Effect<boolean, E | E1, R | R1> =>
    Effect.flatMap(
      update,
      A.match({
        onEmpty: () => Effect.succeed(false),
        onNonEmpty: ([row]) => Effect.as(next(row), true)
      })
    )

/** The item of a row, which must be the one its name says. */
const itemIn = ({
  name,
  body
}: {
  readonly name: string
  readonly body: string
}): Effect.Effect<ItemFields, UnreadableItem> =>
  Stored.decodeEffect(body).pipe(
    Effect.filterOrFail(
      ({ organizationId, fields }) => itemName({ organizationId, sku: fields.sku }) === name,
      () => UnreadableItem.make({})
    ),
    Effect.map(({ fields }) => ItemFields.make(fields)),
    Effect.catchTag("SchemaError", () => Effect.fail(UnreadableItem.make({})))
  )

/**
 * `ComparisonCopy` over PostgreSQL.
 *
 * **Gotchas**
 *
 * A page that `fill` stores is one statement, and PostgreSQL takes at most 65,535 values in one. Keep a page under
 * 10,000 items.
 *
 * @category layers
 */
export const ComparisonCopyPostgres: Layer.Layer<ComparisonCopy, never, Postgres | Digest.Digest> = Layer.effect(
  ComparisonCopy,
  Effect.gen(function* () {
    const { transaction } = yield* Postgres
    const digest = yield* Digest.Digest

    const organizations: ComparisonCopyShape["organizations"] = Effect.fn("ComparisonCopy.organizations")(function* ({
      after,
      take
    }): Effect.fn.Return<ReadonlyArray<OrganizationId>, StorageUnavailable> {
      const rows = yield* transaction((tx) =>
        tx
          .select({ organizationId: comparisonBuild.organizationId })
          .from(comparisonBuild)
          .where(
            after.pipe(O.match({ onNone: () => sql`true`, onSome: (id) => gt(comparisonBuild.organizationId, id) }))
          )
          .orderBy(asc(comparisonBuild.organizationId))
          .limit(take)
      ).pipe(decodeIds, storageRefused({ step: "ComparisonCopy.organizations", during: "Read" }))
      return A.map(rows, Struct.get("organizationId"))
    })

    const progress: ComparisonCopyShape["progress"] = Effect.fn("ComparisonCopy.progress")(
      function* (organizationId): Effect.fn.Return<O.Option<CopyProgress>, StorageUnavailable> {
        const rows = yield* transaction((tx) => buildOf({ tx, organizationId })).pipe(
          decodeProgress,
          storageRefused({ step: "ComparisonCopy.progress", during: "Read" })
        )
        return A.head(rows)
      }
    )

    const begin: ComparisonCopyShape["begin"] = Effect.fn("ComparisonCopy.begin")(function* ({
      generation,
      head
    }): Effect.fn.Return<void, StorageUnavailable> {
      const { organizationId, source, position } = head
      const start = { source, position, generation, standing: "Filling" }
      yield* transaction((tx) => {
        const published = tx
          .select({ generation: comparisonRow.generation })
          .from(comparisonRow)
          .where(and(eq(comparisonRow.organizationId, organizationId), eq(comparisonRow.kind, "Coverage")))
        return tx
          .insert(comparisonBuild)
          .values({ organizationId, ...start })
          .onConflictDoUpdate({ target: comparisonBuild.organizationId, set: start })
          .pipe(
            Effect.andThen(
              tx
                .delete(comparisonRow)
                .where(
                  and(
                    eq(comparisonRow.organizationId, organizationId),
                    not(sql`${comparisonRow.generation} in ${published}`)
                  )
                )
            )
          )
      }).pipe(storageRefused({ step: "ComparisonCopy.begin", during: "Write" }))
    })

    const fill: ComparisonCopyShape["fill"] = Effect.fn("ComparisonCopy.fill")(function* ({
      organizationId,
      generation,
      items,
      last
    }): Effect.fn.Return<boolean, StorageUnavailable> {
      return yield* transaction((tx) =>
        tx
          .update(comparisonBuild)
          .set({ standing: last ? "Replaying" : "Filling" })
          .where(
            and(
              ofOrganization(organizationId),
              eq(comparisonBuild.generation, generation),
              eq(comparisonBuild.standing, "Filling")
            )
          )
          .returning({ position: comparisonBuild.position })
          .pipe(
            whenMoved(({ position }) =>
              Effect.forEach(
                items,
                (fields) =>
                  rowOf({ build: { organizationId, generation }, position: LogPosition.make(position), fields }),
                {
                  concurrency: 1
                }
              ).pipe(Effect.flatMap((rows) => store({ tx, rows })))
            )
          )
      ).pipe(storageRefused({ step: "ComparisonCopy.fill", during: "Write" }))
    })

    const apply: ComparisonCopyShape["apply"] = Effect.fn("ComparisonCopy.apply")(function* ({
      generation,
      change: made
    }): Effect.fn.Return<ApplyOutcome, StorageUnavailable> {
      return yield* transaction((tx) =>
        Effect.flatMap(
          held({ tx, organizationId: made.organizationId }),
          O.match({
            onNone: () => Effect.succeed(ApplyOutcome.Enum.Superseded),
            onSome: (progress) => {
              const outcome = outcomeOn({ progress, generation, change: made })
              return outcome === "Applied"
                ? Effect.as(change({ tx, progress, made }), outcome)
                : Effect.succeed(outcome)
            }
          })
        )
      ).pipe(storageRefused({ step: "ComparisonCopy.apply", during: "Write" }))
    })

    const contents: ComparisonCopyShape["contents"] = Effect.fn("ComparisonCopy.contents")(
      function* (organizationId): Effect.fn.Return<O.Option<CoverageMarker>, StorageUnavailable | UnreadableItem> {
        // One statement sees one moment, so the items are those of the position beside them.
        const rows = yield* transaction((tx) =>
          tx
            .select({ at: comparisonBuild, item: { name: comparisonRow.item, body: comparisonRow.body } })
            .from(comparisonBuild)
            .leftJoin(
              comparisonRow,
              and(
                eq(comparisonRow.organizationId, comparisonBuild.organizationId),
                eq(comparisonRow.generation, comparisonBuild.generation),
                eq(comparisonRow.kind, "Item")
              )
            )
            .where(and(ofOrganization(organizationId), ne(comparisonBuild.standing, "Filling")))
        ).pipe(decodeContents, storageRefused({ step: "ComparisonCopy.contents", during: "Read" }))
        if (!A.isReadonlyArrayNonEmpty(rows)) {
          return O.none()
        }
        const { source, position, generation } = rows[0].at
        const stored = A.filterMap(rows, Filter.fromPredicateOption(Struct.get("item")))
        const items = yield* Effect.forEach(stored, itemIn, { concurrency: 1 })
        const sum = yield* comparisonDigest({ organizationId, items }).pipe(
          Effect.provideService(Digest.Digest, digest),
          Effect.catchTag("SchemaError", () => Effect.fail(UnreadableItem.make({})))
        )
        const cut = SourceCut.make({ organizationId, source, position, count: items.length, digest: sum })
        return O.some(CoverageMarker.make({ generation, cut }))
      }
    )

    const publish: ComparisonCopyShape["publish"] = Effect.fn("ComparisonCopy.publish")(
      function* (marker): Effect.fn.Return<boolean, StorageUnavailable> {
        const { generation, cut } = marker
        const { organizationId, source, position } = cut
        return yield* transaction((tx) =>
          tx
            .update(comparisonBuild)
            .set({ standing: "Published" })
            .where(
              and(
                ofOrganization(organizationId),
                eq(comparisonBuild.generation, generation),
                eq(comparisonBuild.source, source),
                eq(comparisonBuild.position, position),
                ne(comparisonBuild.standing, "Filling")
              )
            )
            .returning({ generation: comparisonBuild.generation })
            .pipe(
              whenMoved(() =>
                tx
                  .delete(comparisonRow)
                  .where(
                    and(eq(comparisonRow.organizationId, organizationId), ne(comparisonRow.generation, generation))
                  )
                  .pipe(
                    Effect.andThen(Marker.encodeEffect(marker)),
                    Effect.flatMap((body) =>
                      store({
                        tx,
                        rows: [{ organizationId, generation, kind: "Coverage", item: organizationId, position, body }]
                      })
                    )
                  )
              )
            )
        ).pipe(storageRefused({ step: "ComparisonCopy.publish", during: "Write" }))
      }
    )

    const published: ComparisonCopyShape["published"] = Effect.fn("ComparisonCopy.published")(
      function* (organizationId): Effect.fn.Return<O.Option<CoverageMarker>, StorageUnavailable> {
        const rows = yield* transaction((tx) =>
          tx
            .select({ body: comparisonRow.body })
            .from(comparisonRow)
            .where(and(eq(comparisonRow.organizationId, organizationId), eq(comparisonRow.kind, "Coverage")))
        ).pipe(decodeMarkers, storageRefused({ step: "ComparisonCopy.published", during: "Read" }))
        return O.map(A.head(rows), Struct.get("body"))
      }
    )

    const drop: ComparisonCopyShape["drop"] = Effect.fn("ComparisonCopy.drop")(
      function* (organizationId): Effect.fn.Return<void, StorageUnavailable> {
        yield* transaction((tx) =>
          tx
            .delete(comparisonBuild)
            .where(ofOrganization(organizationId))
            .pipe(Effect.andThen(tx.delete(comparisonRow).where(eq(comparisonRow.organizationId, organizationId))))
        ).pipe(storageRefused({ step: "ComparisonCopy.drop", during: "Write" }))
      }
    )

    return ComparisonCopy.of({ organizations, progress, begin, fill, apply, contents, publish, published, drop })
  })
)

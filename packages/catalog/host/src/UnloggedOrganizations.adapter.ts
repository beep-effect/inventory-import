/**
 * The organizations whose changes nobody has recorded yet. The log lists only those that have one, so a relay that
 * asked the log alone would never copy an organization without items.
 *
 * @packageDocumentation
 */

import type * as D1Client from "@effect/sql-d1/D1Client"
import * as A from "effect/Array"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { and, asc, eq, gt, isNull, sql } from "drizzle-orm"

import { D1 } from "@beep/d1/D1"
import { Drizzle } from "@beep/d1/Drizzle"

import { organization } from "@inventory/access-host/Organization.table"
import type { ChangeLogShape } from "@inventory/catalog-domain/Comparison/ChangeLog.port"
import { OrganizationId } from "@inventory/kernel/Ids"

import { changeLogHead } from "./ChangeLogHead.table.ts"
import { $I } from "./internal/identity.ts"
import { storageRefused } from "./internal/storage.ts"

/**
 * What it answers.
 *
 * @category services
 */
export interface UnloggedOrganizationsShape {
  /** Up to `take` organizations that have no log, by id, after the one `after` names. */
  readonly page: ChangeLogShape["organizations"]
}

/**
 * The organizations of the inventory that have no change log.
 *
 * @category services
 */
export class UnloggedOrganizations extends Context.Service<UnloggedOrganizations, UnloggedOrganizationsShape>()(
  $I.id("UnloggedOrganizations")
) {}

/**
 * `UnloggedOrganizations` on D1.
 *
 * @category layers
 */
export const UnloggedOrganizationsD1: Layer.Layer<UnloggedOrganizations, never, D1 | D1Client.D1Client> = Layer.effect(
  UnloggedOrganizations,
  Effect.gen(function* () {
    const { run } = yield* D1
    const listed = yield* Drizzle.statement({
      Request: S.Struct({ after: S.OptionFromNullOr(OrganizationId), take: S.Natural }),
      Result: S.Array(S.Struct({ id: OrganizationId })),
      build: ({ db, request }) =>
        db
          .select({ id: organization.id })
          .from(organization)
          .leftJoin(changeLogHead, eq(changeLogHead.organizationId, organization.id))
          .where(and(isNull(changeLogHead.organizationId), gt(organization.id, sql`coalesce(${request.after}, '')`)))
          .orderBy(asc(organization.id))
          .limit(request.take)
    })
    const page: UnloggedOrganizationsShape["page"] = (asked) =>
      run(listed(asked)).pipe(
        Effect.map(A.map(Struct.get("id"))),
        storageRefused({ step: "UnloggedOrganizations.page", during: "Read" })
      )
    return UnloggedOrganizations.of({ page })
  })
).pipe(Layer.provide(Drizzle.layer))

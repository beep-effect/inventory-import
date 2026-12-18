/**
 * The checks `activity` derives from its stored row: one named check a column, its predicates the same the read-only
 * audit counts. The row is built here from the parts `StoredActivity` is built from, so the table imports no store.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import * as Struct from "effect/Struct"

import { checksForRow } from "@beep/d1/ViolationRules"

import { Activity } from "@inventory/kernel/Activity"
import { ActivityFact } from "@inventory/kernel/ActivityCatalog"

import { $I } from "./identity.ts"

/** Every stored column of `activity`, as `StoredActivity` reads it. */
class ActivityStorageRow extends S.Opaque<ActivityStorageRow, { readonly brand: unique symbol }>()(
  S.Struct({
    ...Struct.omit(Activity.fields, ["actionLabel"]),
    fact: ActivityFact.pipe(S.fromJsonString, S.OptionFromNullOr),
    pressId: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The confirm or take-back press id when the line records one" }),
      S.OptionFromNullOr
    )
  }).pipe($I.annotate("ActivityStorageRow", { description: "The complete stored row of activity" }))
) {}

/**
 * Use {@link checksForRow} to group the encoded predicates of `activity` into the checks enforced on each of its
 * columns.
 *
 * @category getters
 */
export const activityChecks = checksForRow({ table: "activity", row: ActivityStorageRow })

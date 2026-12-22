/**
 * The audit trail shares one {@link auditEvents} query for the signed-in member's organization.
 * The list draws its rows from {@link auditEventRows} and its columns from {@link auditEventColumnList}.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity } from "effect/Function"
import * as O from "effect/Option"
import * as Atom from "effect/reactivity/Atom"

import type { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { answerOf } from "@inventory/client/Api.atoms"
import { readerFormatters } from "@inventory/client/Reader.atoms"

import { accessKeys } from "../Access.data.ts"
import { accessModel } from "../Access/AccessModel.runtime.ts"
import { auditEventColumns } from "./AuditEvents.data.ts"

/**
 * Fetches and shares the {@link AuditTrail} for the signed-in member's organization, up to 500 entries,
 * newest first. The query runs again when a writer invalidates the activity key in {@link accessKeys}.
 *
 * @category programs
 */
export const auditEvents = accessModel.queried(
  (client, get, atLeast) => client.AuditTrail({ reader: O.some(get(readerFormatters).reader) }, { atLeast }),
  {
    keep: "Unwatched",
    reactivityKeys: accessKeys.activity
  }
)

const auditEventAnswer = answerOf(auditEvents)
/**
 * The audit trail's rows as the list follows them: empty until {@link auditEvents} has loaded.
 *
 * @category getters
 */
export const auditEventRows = Atom.map(auditEventAnswer, (answer) =>
  O.match(answer, { onNone: A.empty<AuditTrail[number]>, onSome: identity })
)
/**
 * The audit trail's columns from {@link auditEventColumns} as the list follows them.
 *
 * @category constants
 */
export const auditEventColumnList = Atom.make(auditEventColumns)

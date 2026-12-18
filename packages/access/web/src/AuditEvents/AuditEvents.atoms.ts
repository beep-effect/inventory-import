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

import { accessKeys } from "../Access.data.ts"
import { accessApi } from "../Access.runtime.ts"
import { auditEventColumns } from "./AuditEvents.data.ts"

/**
 * The audit trail of the signed-in member's organization, newest first, fetched once and shared. Anything that
 * writes an audit line says the activity key in {@link accessKeys} changed, and it is asked again.
 *
 * @category programs
 */
export const auditEvents = accessApi.query((api) => api.activity.recent(), {
  keep: "Unwatched",
  reactivityKeys: O.some(accessKeys.activity)
})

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

/**
 * The enrolled schemas as values: each `file#export` that `enrolment.json` lists, mapped to the schema it names, and
 * the variants of each enrolled `Model.Class`, which a collection's `of` names and rule P10 reads (report 14 sections
 * 3.7 and 6.5).
 *
 * **Details**
 *
 * Do not break: these tables and `enrolment.json` name the same exports (rule P1). A slice that enrols a record adds
 * it to both; a schema listed here and not there, or there and not here, fails gate 5.
 *
 * @packageDocumentation
 */

import type * as S from "effect/Schema"

import { AuditTrail } from "@inventory/access-contract/Activity/AuditTrail.read"
import { Person } from "@inventory/access-contract/People/values/Person.value"
import { Membership } from "@inventory/access-contract/Session/values/Membership.value"
import { OrganizationChoice } from "@inventory/access-contract/Session/values/OrganizationChoice.value"
import { Activity } from "@inventory/kernel/Activity"
import { AgentRun } from "@inventory/kernel/AgentRun"
import { Member } from "@inventory/kernel/Member"
import { Role } from "@inventory/kernel/Role"
import { ModelCallPurpose } from "@inventory/usage-contract/Allowance/values/ModelCallPurpose.value"

const member = "packages/kernel/src/Member.schema.ts#Member"
const role = "packages/kernel/src/Role.schema.ts#Role"
const activity = "packages/kernel/src/Activity.schema.ts#Activity"
const person = "packages/access/contract/src/People/values/Person.value.ts#Person"
const auditTrail = "packages/access/contract/src/Activity/AuditTrail.read.ts#AuditTrail"
const agentRun = "packages/kernel/src/AgentRun.schema.ts#AgentRun"
const organizationChoice = "packages/access/contract/src/Session/values/OrganizationChoice.value.ts#OrganizationChoice"
const modelCallPurpose = "packages/usage/contract/src/Allowance/values/ModelCallPurpose.value.ts#ModelCallPurpose"
const membership = "packages/access/contract/src/Session/values/Membership.value.ts#Membership"

/**
 * Each enrolled export by its `file#export`, the key `enrolment.json` gives it: the schema gate 5 reads the marks of.
 *
 * @category constants
 */
export const enrolled: Readonly<Record<string, S.Top>> = {
  [member]: Member,
  [role]: Role,
  [activity]: Activity,
  [person]: Person,
  [auditTrail]: AuditTrail,
  [agentRun]: AgentRun,
  [organizationChoice]: OrganizationChoice,
  [modelCallPurpose]: ModelCallPurpose,
  [membership]: Membership
}

/**
 * The six variants of each enrolled `Model.Class`, by the class's `file#export`. A collection's `of` names one as
 * `file#Export.variant`; rule P10 reads every one against the class's own fields.
 *
 * @category constants
 */
export const variants: Readonly<Record<string, Readonly<Record<string, S.Top>>>> = {
  [activity]: {
    select: Activity.select,
    insert: Activity.insert,
    update: Activity.update,
    json: Activity.json,
    jsonCreate: Activity.jsonCreate,
    jsonUpdate: Activity.jsonUpdate
  }
}

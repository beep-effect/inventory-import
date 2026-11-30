/**
 * The action and detail recorded for changes to an organization's people.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Activity } from "@inventory/kernel/Activity"

import { $AccessDomainId } from "./identity.ts"

const $I = $AccessDomainId.create("People/People")

/** The action recorded for a People audit line. */
export const PeopleAction = LiteralKit(["Added a person", "Changed a role", "Removed a person"]).pipe(
  $I.annoteSchema("PeopleAction", { description: "The action recorded for a change to an organization's people" })
)

/** A People audit action. */
export type PeopleAction = typeof PeopleAction.Type
/** The encoded text of a People audit action. */
export declare namespace PeopleAction {
  export type Encoded = "Added a person" | "Changed a role" | "Removed a person"
}

/** The action and detail displayed for a People audit line. */
export class Said extends S.Opaque<Said, { readonly brand: unique symbol }>()(
  S.Struct({ action: PeopleAction, detail: Activity.fields.detail }).pipe(
    $I.annoteSchema("Said", { description: "What a People audit line says happened" })
  )
) {}

/** The encoded values recorded for a People audit line. */
export declare namespace Said {
  export interface Encoded {
    readonly action: PeopleAction.Encoded
    readonly detail: string
  }
}

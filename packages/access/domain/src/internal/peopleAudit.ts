/**
 * The action and detail recorded for changes to an organization's people.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { Activity } from "@inventory/kernel/Activity"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "./identity.ts"

/**
 * The action recorded for a change to an organization's people
 *
 * **Details**
 *
 * The action recorded for a People audit line.
 *
 * @see {@link PeopleAction.Encoded} for the action codes stored for membership changes
 * @category models
 */
export const PeopleAction = LiteralKit(["AddedPerson", "ChangedRole", "RemovedPerson"]).pipe(
  $I.annotate("PeopleAction", { description: "The action recorded for a change to an organization's people" })
)

export type PeopleAction = typeof PeopleAction.Type
export declare namespace PeopleAction {
  /**
   * The action names stored for People audit entries.
   *
   * @see {@link PeopleAction} for the schema that recognizes membership audit actions
   * @category models
   */
  export type Encoded = "AddedPerson" | "ChangedRole" | "RemovedPerson"
}

/**
 * What a People audit line says happened
 *
 * **Details**
 *
 * {@link saidOf} supplies the action and detail displayed for each People audit line.
 * The detail uses the same field schema as {@link Activity}.
 *
 * @see {@link Said.Encoded} for the fields stored for a People audit entry
 * @category models
 */
export class Said extends S.Opaque<Said, { readonly brand: unique symbol }>()(
  S.Struct({ action: PeopleAction, detail: Activity.fields.detail }).pipe(
    $I.annotate("Said", { description: "What a People audit line says happened" })
  )
) {}

export declare namespace Said {
  /**
   * The action and detail text shown for a People audit entry.
   *
   * @see {@link Said} for the schema that checks the action and detail
   * @category models
   */
  export interface Encoded {
    readonly action: PeopleAction.Encoded
    readonly detail: string
  }
}

/**
 * A change to an organization's people
 *
 * **Details**
 *
 * A change to an organization's people, as its audit line records it: whom it was, and their role before and after.
 * Each kind is said in one sentence of its own ({@link saidOf}).
 *
 * @see {@link PeopleChange.Encoded} for the input fields for each membership change
 * @category models
 */
export const PeopleChange = LiteralKit(["Added", "RoleChanged", "Removed"])
  .toTaggedUnion("kind")({
    Added: {
      name: DisplayName.pipe(S.annotateKey({ description: "Who was added" })),
      role: Role.pipe(S.annotateKey({ description: "The role they were added as" }))
    },
    RoleChanged: {
      name: DisplayName.pipe(S.annotateKey({ description: "Whose role changed" })),
      from: Role.pipe(S.annotateKey({ description: "Their role before" })),
      to: Role.pipe(S.annotateKey({ description: "Their role after" }))
    },
    Removed: {
      name: DisplayName.pipe(S.annotateKey({ description: "Who was removed" })),
      role: Role.pipe(S.annotateKey({ description: "The role they had" }))
    }
  })
  .pipe($I.annotate("PeopleChange", { description: "A change to an organization's people" }))

export type PeopleChange = typeof PeopleChange.Type

export declare namespace PeopleChange {
  /**
   * The inputs used to describe an organization membership change.
   *
   * @see {@link PeopleChange} for the schema that interprets a change for the People audit log
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Added"; readonly name: DisplayName.Encoded; readonly role: Role.Encoded }
    | {
        readonly kind: "RoleChanged"
        readonly name: DisplayName.Encoded
        readonly from: Role.Encoded
        readonly to: Role.Encoded
      }
    | { readonly kind: "Removed"; readonly name: DisplayName.Encoded; readonly role: Role.Encoded }
}

/**
 * The {@link Said} for a change gives its action and detail in the words each kind has always had.
 *
 * @see {@link PeopleChange} for the changes that produce these audit lines
 * @category formatting
 */
export const saidOf = PeopleChange.match({
  Added: ({ name, role }) => Said.make({ action: "AddedPerson", detail: `${name} as ${role}` }),
  RoleChanged: ({ name, from, to }) => Said.make({ action: "ChangedRole", detail: `${name}: ${from} to ${to}` }),
  Removed: ({ name, role }) => Said.make({ action: "RemovedPerson", detail: `${name} (${role})` })
})

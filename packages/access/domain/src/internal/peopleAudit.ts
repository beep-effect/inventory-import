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
 * @category models
 */
export const PeopleAction = LiteralKit(["AddedPerson", "ChangedRole", "RemovedPerson"]).pipe(
  $I.annotate("PeopleAction", { description: "The action recorded for a change to an organization's people" })
)

/** A People audit action. */
export type PeopleAction = typeof PeopleAction.Type
/** The encoded text of a People audit action. */
export declare namespace PeopleAction {
  export type Encoded = "AddedPerson" | "ChangedRole" | "RemovedPerson"
}

/**
 * What a People audit line says happened
 *
 * **Details**
 *
 * The action and detail displayed for a People audit line.
 *
 * @category models
 */
export class Said extends S.Opaque<Said, { readonly brand: unique symbol }>()(
  S.Struct({ action: PeopleAction, detail: Activity.fields.detail }).pipe(
    $I.annotate("Said", { description: "What a People audit line says happened" })
  )
) {}

/** The encoded values recorded for a People audit line. */
export declare namespace Said {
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
 * Each kind is said in one sentence of its own (`saidOf`).
 *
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

/** A change to an organization's people. */
export type PeopleChange = typeof PeopleChange.Type

/** A change to an organization's people, written out. */
export declare namespace PeopleChange {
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

/** What the audit line says of a change: its action, and its detail in the words each kind has always had. */
export const saidOf = PeopleChange.match({
  Added: ({ name, role }) => Said.make({ action: "AddedPerson", detail: `${name} as ${role}` }),
  RoleChanged: ({ name, from, to }) => Said.make({ action: "ChangedRole", detail: `${name}: ${from} to ${to}` }),
  Removed: ({ name, role }) => Said.make({ action: "RemovedPerson", detail: `${name} (${role})` })
})

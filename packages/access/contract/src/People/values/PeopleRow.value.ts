/**
 * One row of the People table: a member's fields as the table reads them, and the table People opens with, as an
 * annotation on the row.
 *
 * @packageDocumentation
 */

import type * as DateTime from "effect/DateTime"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { PropertyApiName } from "@beep/table-schema/Identifier"
import { ColumnAnnotation } from "@beep/table-schema/TableAnnotations"
import { CellName, ColumnDrawing, ColumnOpening, TableOpening } from "@beep/table-schema/TableDefinition"

import { MemberId } from "@inventory/kernel/Ids"
import { Role } from "@inventory/kernel/Role"
import { DisplayName } from "@inventory/kernel/Text"

import { $I } from "../../internal/identity.ts"
import { AccountEmail } from "../../values/AccountEmail.value.ts"

// A column drawn by a cell the People screen registers under `name`.
const drawnBy = (name: string) => ColumnDrawing.cases.Cell.make({ name: CellName.make(name) })

/**
 * One member as the People table reads them
 *
 * **Details**
 *
 * Built in the browser from a `Person`, never sent; `joined` is the person's `joinedAt`. The annotation is the table
 * People opens with: the name, the email (redacted on the row, opened in the browser by the table), the role and when
 * they joined, in that order, the role a quick filter, the name always shown.
 *
 * @see {@link PeopleRow.Encoded} for the table row's encoded shape in the browser
 * @category models
 */
export class PeopleRow extends S.Opaque<PeopleRow, { readonly brand: unique symbol }>()(
  S.Struct({
    memberId: MemberId.pipe(S.annotateKey({ description: "The member's id: the row's key, never shown" })),
    name: DisplayName.pipe(
      S.annotateKey({
        description: "The name people read; the signed-in person's own row says so",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("PersonName"),
          opening: ColumnOpening.make({ width: O.some(250), pin: "Start" })
        })
      })
    ),
    email: S.Option(AccountEmail).pipe(
      S.annotateKey({
        description: "The email of the person's account, redacted on the row; none for a member with no account",
        dataTableColumn: ColumnAnnotation.make({
          opening: ColumnOpening.make({ width: O.some(250), pin: "Start" })
        })
      })
    ),
    role: Role.pipe(
      S.annotateKey({
        description: "What the member may do: a choice for an admin, of anyone with an email",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("PersonRole"),
          opening: ColumnOpening.make({ width: O.some(260), listed: true })
        })
      })
    ),
    joined: S.Option(S.DateTimeUtc).pipe(
      S.annotateKey({
        description: "When they became a member; none when that is not known",
        dataTableColumn: ColumnAnnotation.make({
          drawing: drawnBy("PersonJoined"),
          opening: ColumnOpening.make({ width: O.some(190) })
        })
      })
    )
  }).pipe(
    $I.annotate("PeopleRow", {
      description: "One member as the People table reads them",
      dataTable: {
        columns: ["name", "email", "role", "joined"],
        opening: TableOpening.make({
          quickFacets: [PropertyApiName.make("role")],
          alwaysShown: [PropertyApiName.make("name")]
        })
      }
    })
  )
) {}

export declare namespace PeopleRow {
  /**
   * `PeopleRow` encoded: it is never sent, so this is the schema's own encoded side.
   *
   * @see {@link PeopleRow} for the schema for a row of the People table
   * @category models
   */
  export interface Encoded {
    readonly memberId: MemberId.Encoded
    readonly name: DisplayName.Encoded
    readonly email: O.Option<AccountEmail.Encoded>
    readonly role: Role.Encoded
    readonly joined: O.Option<DateTime.Utc>
  }
}

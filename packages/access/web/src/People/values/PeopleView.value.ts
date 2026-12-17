/**
 * The three addresses under People.
 * @packageDocumentation
 */

import { LiteralKit } from "@beep/schema/LiteralKit"

import { $I } from "../../internal/identity.ts"

/**
 * The view in the People page's address
 * @see {@link PeopleView.Encoded} for the query values
 * @category models
 */
export const PeopleView =
  // literal-case: the view query parameter in a People address
  LiteralKit(["people", "teams", "roles"]).pipe(
    $I.annotate("PeopleView", { description: "The view in the People page's address" })
  )
export type PeopleView = typeof PeopleView.Type
export declare namespace PeopleView {
  /** The view as written in the address.
   * @see {@link PeopleView} for the accepted views
   * @category models
   */
  export type Encoded = "people" | "teams" | "roles"
}

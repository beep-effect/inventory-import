/**
 * The name an organization is founded with, as the founding records it.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"

import { $I } from "../../internal/identity.ts"

/**
 * The name an organization is founded with
 *
 * **Details**
 *
 * One to 200 characters. It is recorded once, by the founding, and nothing in the model reads it afterwards: the name
 * people see stays Better Auth's. Spaces are trimmed where the operator types it, before the command is sent, because
 * the prover does not read a trim.
 *
 * @see {@link OrganizationName.Encoded} for the text supplied when naming an organization
 * @category models
 */
export const OrganizationName = S.String.check(S.isMinLength(1), S.isMaxLength(200)).pipe(
  $I.annotate("OrganizationName", { description: "The name an organization is founded with" })
)
export type OrganizationName = typeof OrganizationName.Type
export declare namespace OrganizationName {
  /**
   * The organization's name as text on the wire.
   *
   * @see {@link OrganizationName} for the rules for accepting an organization name
   * @category models
   */
  export type Encoded = string
}

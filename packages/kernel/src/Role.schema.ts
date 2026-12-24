/**
 * What a member may do, and the one comparison of roles the server decides with.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { aboutScheme } from "./Terms.rules.ts"
import { $I } from "./internal/identity.ts"

/**
 * What a member may do: a viewer reads, an editor also writes, an admin also manages people.
 *
 * **Details**
 *
 * The roles are listed from least to most access. Each literal is a concept notation in `inv:MemberRoleScheme`.
 *
 * @see {@link Role.Encoded} for the input alternatives including `"viewer"` and `"editor"`
 * @category models
 */
// literal-case: Better Auth organization role names and concept notations
export const Role = LiteralKit(["viewer", "editor", "admin"]).pipe(
  $I.annotate("Role", {
    description: "What a member may do: a viewer reads, an editor also writes, an admin also manages people.",
    examples: ["editor"],
    ...aboutScheme("inv:MemberRoleScheme")
  }),
  withStatics((schema) => ({ decodeUnknownOption: S.decodeUnknownOption(schema) }))
)

export type Role = typeof Role.Type
export declare namespace Role {
  /**
   * The role literals accepted on the wire, in increasing order of access.
   *
   * @see {@link Role} for the schema that distinguishes the cases including `"viewer"` and `"editor"`
   * @category models
   */
  export type Encoded = "viewer" | "editor" | "admin"
}

/** The role's place in `Role`'s list: 0 for a viewer, 2 for an admin. */
const rank = (role: Role): O.Option<number> => A.findFirstIndex(Role.literals, (literal) => literal === role)

/**
 * True when a member's role meets the minimum.
 *
 * **Details**
 *
 * The server checks permissions. The browser uses the same ordering to hide an action the server would refuse.
 *
 * @category predicates
 */
export const hasRole: {
  /**
   * Data-last. Set the minimum role to reuse the same check.
   *
   * **Example** (Find the roles that allow editing)
   *
   * ```ts
   * import * as A from "effect/Array"
   *
   * import { Role, hasRole } from "@inventory/kernel/Role"
   *
   * A.filter(Role.literals, hasRole("editor"))
   * // => ["editor", "admin"]
   * ```
   */
  (minimum: Role): (role: Role) => boolean
  /**
   * Data-first. Compare the member's role with the required role.
   *
   * **Example** (Check an editor's access)
   *
   * ```ts
   * import { hasRole } from "@inventory/kernel/Role"
   *
   * hasRole("editor", "viewer")
   * // => true
   * hasRole("editor", "admin")
   * // => false
   * ```
   */
  (role: Role, minimum: Role): boolean
} = dual(2, (role: Role, minimum: Role): boolean =>
  O.zipWith(rank(role), rank(minimum), (actual, required) => actual >= required).pipe(O.contains(true))
)

/**
 * A role as a sentence names it, with its article: "a viewer", "an editor", "an admin".
 *
 * **Example** (Naming the role a member holds now)
 *
 * ```ts
 * import { roleWithArticle } from "@inventory/kernel/Role"
 *
 * roleWithArticle("editor")
 * // => "an editor"
 * ```
 *
 * @category formatting
 */
export const roleWithArticle = (role: Role): string =>
  Role.match(role, {
    viewer: () => "a viewer",
    editor: () => "an editor",
    admin: () => "an admin"
  })

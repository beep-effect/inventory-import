/**
 * Navigation rules shared by the workspace and its sidebar. The one thing a reader must not break: the sidebar lists,
 * and the workspace opens, only the pages offered to the signed-in member's role.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"

import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"

import type { AppPage } from "./Pages.data.ts"
import { appPages } from "./Pages.data.ts"

/**
 * Where the page goes as the person switches organization. An import belongs to the organization being left: its address
 * would open on "not found", so the page goes back to the first screen. A search, a filter or a page of a table is of
 * that organization's too: the address keeps its page alone.
 *
 * **Example** (Keeping the items page after switching organizations)
 *
 * ```ts
 * import { addressInAnother } from "./Shell.rules.ts"
 *
 * addressInAnother({ pathname: "/items", search: "?search=oak" })
 * // => "/items"
 * ```
 *
 * @category converting
 */
export const addressInAnother = (at: { readonly pathname: string; readonly search: string }): string =>
  new URLSearchParams(at.search).has("import") ? "/" : at.pathname

/**
 * The pages offered to a member of `role`, in the sidebar's order: each page whose lowest role the member's meets.
 *
 * **Details**
 *
 * With no member known yet, the pages offered to every member (a viewer's). The sidebar lists these and the workspace
 * opens only one of them: an address naming a page not offered opens the first page, so nobody is offered a page meant
 * for another role.
 *
 * **Example** (A viewer is not offered the admin's page)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 *
 * import type { Role } from "@inventory/kernel/Role"
 *
 * import { offeredPages } from "./Shell.rules.ts"
 *
 * const viewer: O.Option<Role> = O.some("viewer")
 * const pages = offeredPages(viewer)
 *
 * A.map(pages, (page) => page.path)
 * // => ["/", "/items", "/activity", "/people"]
 * ```
 *
 * @category getters
 */
export const offeredPages = (role: O.Option<Role>): ReadonlyArray<AppPage> =>
  A.filter(appPages, (page) =>
    O.match(role, { onNone: () => hasRole("viewer", page.role), onSome: (own) => hasRole(own, page.role) })
  )

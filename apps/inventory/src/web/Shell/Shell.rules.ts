/**
 * Navigation rules shared by the workspace and its sidebar. The one thing a reader must not break: the sidebar lists,
 * and the workspace opens, only the pages offered to the signed-in member's role.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import type { Role } from "@inventory/kernel/Role"
import { hasRole } from "@inventory/kernel/Role"

import type { AppPage } from "./Pages.data.ts"
import { appPages, purchasingPages, settingsPages } from "./Pages.data.ts"
import { QualificationSelection } from "./values/QualificationSelection.value.ts"

/**
 * Read only a named page and a fictional request number. A receipt belongs to
 * its current view and is never copied to another link in the sidebar.
 *
 * @category converting
 */
export const qualificationAddress = (hash: string) => {
  const [name] = Str.split(hash, "/")
  return O.match(
    A.findFirst(purchasingPages, (entry) => entry.hash === name),
    {
      onNone: () => ({ page: purchasingPages[1], selected: QualificationSelection.make({}).selected }),
      onSome: (page) => {
        // Only Knowledge and the Decision log can point at a specific receipt.
        const complete = Str.match(hash, /^#[a-z]+\/(RQ-104[2-5])$/u).pipe(
          O.orElse(() => Str.match(hash, /^#(?:log|knowledge)\/(RQ-104[2-5])\/[a-f0-9]{64}$/u)),
          O.flatMap(A.get(1))
        )
        const { selected } = O.match(complete, {
          onNone: () => QualificationSelection.make({}),
          onSome: (id) => QualificationSelection.make({ selected: id })
        })
        return { page, selected }
      }
    }
  )
}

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
 * // => ["/", "/items", "/activity", "/people", "/organization"]
 * ```
 *
 * @category getters
 */
export const offeredPages = (role: O.Option<Role>): ReadonlyArray<AppPage> =>
  A.filter(appPages, (page) =>
    O.match(role, { onNone: () => hasRole("viewer", page.role), onSome: (own) => hasRole(own, page.role) })
  )

/**
 * Apply the same role and feature gates to settings links and direct visits.
 *
 * @category getters
 */
export const offeredSettings = ({ role, apps }: { readonly role: O.Option<Role>; readonly apps: boolean }) =>
  A.filter(settingsPages, (page) =>
    "role" in page ? O.exists(role, (own) => hasRole(own, page.role)) : page.label !== "Apps" || apps
  )

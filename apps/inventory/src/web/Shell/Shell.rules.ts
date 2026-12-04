/**
 * Navigation rules shared by the workspace and its sidebar.
 *
 * @packageDocumentation
 */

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

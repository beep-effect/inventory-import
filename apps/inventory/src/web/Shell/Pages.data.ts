/**
 * The workspace's pages, in the sidebar's order, with the lowest role each is offered to. The one thing not to break:
 * this file imports no screen, atom or browser code, so a rule over the pages and its examples type-check without the
 * browser's types.
 *
 * @packageDocumentation
 */

import type { LucideIcon } from "lucide-react"
import { GaugeIcon, HistoryIcon, TableIcon, UploadIcon, UsersIcon } from "lucide-react"

import type { Role } from "@inventory/kernel/Role"

import type { AppPath } from "./values/AppPath.value.ts"

/**
 * A page the sidebar links to. `path` is its address; `icon` is all that shows when the sidebar is collapsed; `role` is
 * the lowest role the page is offered to (`offeredPages`).
 *
 * @category models
 */
export type AppPage = {
  readonly path: AppPath
  readonly label: string
  readonly icon: LucideIcon
  readonly role: Role
}

/**
 * The app's pages, in the order the sidebar lists them.
 *
 * @category constants
 */
export const appPages: ReadonlyArray<AppPage> = [
  { path: "/", label: "Import", icon: UploadIcon, role: "viewer" },
  { path: "/items", label: "Items", icon: TableIcon, role: "viewer" },
  { path: "/activity", label: "Activity", icon: HistoryIcon, role: "viewer" },
  { path: "/people", label: "People", icon: UsersIcon, role: "viewer" },
  { path: "/model-calls", label: "Model calls", icon: GaugeIcon, role: "admin" }
]

/**
 * How the People page says a role as a choice: its word and what it may do.
 *
 * @packageDocumentation
 */

import type { Role } from "@inventory/kernel/Role"

import { roleCapabilities, roleWords } from "../Access.data.ts"

/** A role as the role boxes offer it: "Viewer: can look". */
export const roleChoice = (role: Role): string => `${roleWords[role]}: ${roleCapabilities[role]}`

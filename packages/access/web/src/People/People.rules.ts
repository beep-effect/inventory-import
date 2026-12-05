/**
 * How the People page says a role as a choice: its word and what it may do.
 *
 * @packageDocumentation
 */

import type { Role } from "@inventory/kernel/Role"

import { roleCapabilityWords, roleWords } from "../Access.data.ts"

/** A role as the role boxes offer it: "Viewer: can look".
 *
 * @category formatting
 */
export const roleChoice = (role: Role): string => `${roleWords[role]}: ${roleCapabilityWords[role]}`

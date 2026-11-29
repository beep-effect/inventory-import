/**
 * Arbitrary generation for the Hooks schemas.
 *
 * @packageDocumentation
 */

import { HookRefused } from "@beep/better-auth/Hooks"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(HookRefused)("HookRefused")

/**
 * Arbitrary generation for the BetterAuthError schemas.
 *
 * @packageDocumentation
 */

import {
  BetterAuthConfigError,
  BetterAuthConfigProblem,
  BetterAuthError,
  BetterAuthOperation
} from "@beep/better-auth/BetterAuthError"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(BetterAuthOperation)("BetterAuthOperation")
generatesOnlyValid(BetterAuthConfigProblem)("BetterAuthConfigProblem")
generatesOnlyValid(BetterAuthError)("BetterAuthError")
generatesOnlyValid(BetterAuthConfigError)("BetterAuthConfigError")

/**
 * Arbitrary generation for the BetterAuthError schemas.
 *
 * @packageDocumentation
 */
import {
  BetterAuthOperation,
  BetterAuthConfigProblem,
  BetterAuthError,
  BetterAuthConfigError
} from "@beep/better-auth/BetterAuthError"
import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(BetterAuthOperation)("BetterAuthOperation")
generatesOnlyValid(BetterAuthConfigProblem)("BetterAuthConfigProblem")
generatesOnlyValid(BetterAuthError)("BetterAuthError")
generatesOnlyValid(BetterAuthConfigError)("BetterAuthConfigError")

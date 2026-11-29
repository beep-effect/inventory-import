/**
 * Arbitrary generation for the BetterAuthConfig schemas.
 *
 * @packageDocumentation
 */
import { BetterAuthSettings, PublicUrl } from "@beep/better-auth/BetterAuthConfig"
import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(BetterAuthSettings)("BetterAuthSettings")
generatesOnlyValid(PublicUrl)("PublicUrl")

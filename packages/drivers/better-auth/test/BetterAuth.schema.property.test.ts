/**
 * Arbitrary generation for the BetterAuthSession schemas.
 *
 * @packageDocumentation
 */
import {
  AuthDriverOptions,
  AuthUserId,
  AuthOrganizationId,
  AuthEmail,
  AuthEndpoint,
  AuthSession,
  AuthSessionAnswer,
  AuthSecret
} from "@beep/better-auth/BetterAuthSession"
import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(AuthDriverOptions)("AuthDriverOptions")
generatesOnlyValid(AuthUserId)("AuthUserId")
generatesOnlyValid(AuthOrganizationId)("AuthOrganizationId")
generatesOnlyValid(AuthEmail)("AuthEmail")
generatesOnlyValid(AuthEndpoint)("AuthEndpoint")
generatesOnlyValid(AuthSession)("AuthSession")
generatesOnlyValid(AuthSessionAnswer)("AuthSessionAnswer")
generatesOnlyValid(AuthSecret)("AuthSecret")

/**
 * Arbitrary generation for the ClientSchema schemas.
 *
 * @packageDocumentation
 */
import {
  Credentials,
  NewAccount,
  NewOrganization,
  ClientAnswer,
  BetterAuthRefused
} from "@beep/better-auth/ClientSchema"
import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(Credentials)("Credentials")
generatesOnlyValid(NewAccount)("NewAccount")
generatesOnlyValid(NewOrganization)("NewOrganization")
generatesOnlyValid(ClientAnswer)("ClientAnswer")
generatesOnlyValid(BetterAuthRefused)("BetterAuthRefused")

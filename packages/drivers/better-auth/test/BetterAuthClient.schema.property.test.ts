/**
 * Arbitrary generation for the ClientSchema schemas.
 *
 * @packageDocumentation
 */

import {
  BetterAuthRefused,
  ClientAnswer,
  Credentials,
  NewAccount,
  NewOrganization
} from "@beep/better-auth/ClientSchema"

import { generatesOnlyValid } from "./support/generatesOnlyValid.ts"

generatesOnlyValid(Credentials)("Credentials")
generatesOnlyValid(NewAccount)("NewAccount")
generatesOnlyValid(NewOrganization)("NewOrganization")
generatesOnlyValid(ClientAnswer)("ClientAnswer")
generatesOnlyValid(BetterAuthRefused)("BetterAuthRefused")

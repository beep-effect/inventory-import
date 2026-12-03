/**
 * An email for a fixture, as the driver's `AuthEmail` decodes it: trimmed, lower-cased and held `Redacted`, built
 * outside an Effect. The one thing not to break: it decodes through the schema, so a fixture holds what the driver
 * would hold and never a value it would refuse.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"

import { AuthEmail } from "@beep/better-auth/BetterAuthSession"

/** The address as `AuthEmail` decodes it. */
export const authEmail = (text: string): AuthEmail => Effect.runSync(S.decodeEffect(AuthEmail)(text))

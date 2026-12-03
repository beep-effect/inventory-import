// Vendored from beep-effect ea60abd2cf68:packages/foundation/modeling/schema/src/internal/email.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
/**
 * Internal email normalization and validation schema implementation.
 *
 * @packageDocumentation
 * @since 0.0.0
 */

import * as S from "effect/Schema";
import * as SchemaTransformation from "effect/SchemaTransformation";
import { $SchemaId } from "./SchemaId.ts";

const $I = $SchemaId.create("Email");

// --- Regex ---

/**
 * Regular expression used by the internal email schema.
 *
 * **Example** (Test email regex)
 *
 * ```ts
 * import { emailRegex } from "@beep/schema/internal/email"
 *
 * const matchesEmail = emailRegex.test("admin@example.com")
 *
 * console.log(matchesEmail)
 * ```
 *
 * @category utilities
 * @since 0.0.0
 */
const emailRegex: RegExp =
  /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@([a-zA-Z0-9]([a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,}$/;

// --- Normalization base ---

const NormalizedString = S.NonEmptyString.pipe(
  S.decode(SchemaTransformation.trim()),
  S.decode(SchemaTransformation.toLowerCase())
);

// --- Filter group ---

const emailChecks = S.makeFilterGroup([
  S.isNonEmpty({ message: "Email cannot be empty" }),
  S.isTrimmed({ message: "Email must be trimmed" }),
  S.isLowercased({ message: "Email must be lowercase" }),
  S.isMaxLength(254, { message: "Email must not exceed 254 characters" }),
  S.isPattern(emailRegex, { message: "Invalid email format", arbitraryConstraint: { patterns: [{ source: "^[a-z]{1,32}@[a-z]{1,16}[.][a-z]{2,8}$", flags: "" }] } }),
]);

// --- Branded Email ---

const EmailBranded = NormalizedString.check(emailChecks).pipe(S.brand("Email"));

// --- Public non-redacted schema: branded + annotated ---

/**
 * Internal normalized, branded, non-redacted email string schema.
 *
 * **Example** (Decode and normalize email)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { EmailString } from "@beep/schema/internal/email"
 *
 * const email = S.decodeUnknownSync(EmailString)("Admin@Example.COM")
 * console.log(email) // "admin@example.com"
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const EmailString = EmailBranded.pipe(
  $I.annoteSchema("EmailString", {
    description: "RFC 5322 compliant normalized email address string.",
  })
);

/**
 * Internal branded, non-redacted email string type.
 *
 * **Example** (Typed decoded email value)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import type { EmailString } from "@beep/schema/internal/email"
 * import { EmailString as EmailStringSchema } from "@beep/schema/internal/email"
 *
 * const email: EmailString = S.decodeUnknownSync(EmailStringSchema)("admin@example.com")
 * console.log(email)
 * ```
 *
 * @category models
 * @since 0.0.0
 */
type EmailString = typeof EmailString.Type;

// --- Final schema: branded + redacted + annotated ---

/**
 * Internal normalized, branded, and redacted email schema.
 *
 * **Example** (Decode redacted email)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Email } from "@beep/schema/internal/email"
 *
 * const decode = S.decodeUnknownSync(Email)
 * const email = decode("admin@example.com")
 *
 * console.log(email)
 * ```
 *
 * @category constructors
 * @since 0.0.0
 */
export const Email = S.RedactedFromValue(EmailString, { label: "Email" }).pipe(
  $I.annoteSchema("Email", { description: "RFC 5322 compliant email address" })
);

/**
 * Internal branded, redacted email value type.
 *
 * **Example** (Typed redacted email value)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Email, type Email as EmailValue } from "@beep/schema/internal/email"
 *
 * const decode = S.decodeUnknownSync(Email)
 * const email: EmailValue = decode("admin@example.com")
 *
 * console.log(email)
 * ```
 *
 * @category models
 * @since 0.0.0
 */
type Email = typeof Email.Type;

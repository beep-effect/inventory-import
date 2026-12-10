// Vendored from beep-effect aeeca4c81468:packages/foundation/modeling/schema/src/Conformance/Conformance.profile.schema.ts (MIT, see LICENSE). Patched on purpose: the patch and its reason are in vendor.json (patches) and in the patches bun run beep vendor sync applies (sourcePatches). Do not edit: bun run beep vendor check compares the rest of this file with its recorded hash.
/**
 * Named conformance profile models.
 *
 * @since 0.0.0
 */

import * as A from "effect/Array";
import * as S from "effect/Schema";
import { $I } from "../internal/identity.ts";


const ConformanceProfileFields = S.Struct({
  id: S.NonEmptyString,
  title: S.NonEmptyString,
  version: S.NonEmptyString,
  description: S.NonEmptyString,
  sourceIds: S.NonEmptyArray(S.NonEmptyString),
  invariantIds: S.NonEmptyArray(S.NonEmptyString),
}).pipe(
  $I.annotate("ConformanceProfileFields", {
    description: "Fields of a versioned conformance profile.",
  })
);

const ConformanceProfileConsistency = S.makeFilter(
  (profile: typeof ConformanceProfileFields.Type) =>
    A.dedupe(profile.sourceIds).length === profile.sourceIds.length &&
    A.dedupe(profile.invariantIds).length === profile.invariantIds.length,
  {
    title: "Conformance profile identifier uniqueness",
    description: "A profile selects every source and invariant identifier at most once.",
    message: "Expected unique sourceIds and invariantIds within the conformance profile",
  }
);

const ConformanceProfileValue = ConformanceProfileFields.check(ConformanceProfileConsistency);

/**
 * Versioned set of sources and invariants implemented as one conformance profile.
 *
 * **Example** (Decode a CommonMark profile)
 *
 * ```ts import.meta.vitest name="Decode a CommonMark profile"
 * import * as Result from "effect/Result";
 * import * as S from "effect/Schema"
 * import { Profile } from "@beep/schema/Conformance"
 *
 * const result = S.decodeUnknownResult(Profile)({
 *   id: "commonmark",
 *   title: "CommonMark",
 *   version: "0.31.2",
 *   description: "CommonMark block and inline syntax supported by the Markdown AST.",
 *   sourceIds: ["commonmark-0.31.2"],
 *   invariantIds: ["commonmark.heading.level"]
 * })
 *
 * Result.isSuccess(result) // => true
 * ```
 *
 * @invariant Source and invariant identifiers are unique within the profile.
 * @category specifications
 * @since 0.0.0
 */
export class ConformanceProfile extends S.Opaque<ConformanceProfile, { readonly brand: unique symbol }>()(
  ConformanceProfileValue.pipe(
    $I.annotate("ConformanceProfile", {
      description: "Versioned set of sources and invariants implemented as one conformance profile.",
    })
  )
) {}

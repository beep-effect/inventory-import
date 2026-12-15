/**
 * The canonical JSON encoder of the digest-bearing epistemic values: contradiction seals, detection proposal ids and
 * evidence-verification keys.
 *
 * **Details**
 *
 * Both functions delegate to `JsoncFingerprint`, the one owner of canonical JSON, so these seals and every other
 * seal that calls the owner directly share one encoder. Equal wire-form values always encode to equal text.
 *
 * @packageDocumentation
 */

import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaIssue from "effect/SchemaIssue"

import { JsoncFingerprint } from "@beep/jsonc/JsoncFingerprint"

/**
 * The RFC 8785 text of a wire-form value, or the owner's refusal as a schema error.
 *
 * **Details**
 *
 * The value is already encoded, so it is plain JSON by construction. A value outside plain JSON is refused rather
 * than coerced, and the refusal is an `S.SchemaError` whose message carries the owner's code and JSON pointer, so a
 * digest helper with a `SchemaError` channel reports it there.
 *
 * **Gotchas**
 *
 * An object member whose value is `undefined`, a non-finite number, a bigint, a non-plain object, a string or key
 * with an unpaired surrogate, and nesting past the owner's depth cap are all refused.
 *
 * @category converting
 */
export const canonicalJsonResult = (value: unknown): Result.Result<string, S.SchemaError> =>
  Result.mapError(
    JsoncFingerprint.canonicalizeResult(value),
    (error) => new S.SchemaError(new SchemaIssue.InvalidValue({ message: error.message }))
  )

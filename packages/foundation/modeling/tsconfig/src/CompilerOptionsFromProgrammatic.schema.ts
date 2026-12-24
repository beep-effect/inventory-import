/**
 * Validating codec between TypeScript's programmatic `compilerOptions` shape and canonical string compiler options.
 *
 * **Details**
 *
 * Composes `TsEnumCodec.decodeCompilerOptions` with `CompilerOptions` decode so unmappable numeric enum values fail
 * decode with a typed schema issue rather than passing through unchecked.
 *
 * @packageDocumentation
 */

import * as Effect from "effect/Effect"
import * as S from "effect/Schema"
import * as SchemaParser from "effect/SchemaParser"
import * as SchemaTransformation from "effect/SchemaTransformation"

import { withStatics } from "@beep/schema/SchemaUtils"

import { CompilerOptions } from "./CompilerOptions.ts"
import { TsEnumCodec } from "./TsEnumCodec.ts"
import { $I } from "./internal/identity.ts"

/**
 * Unvalidated programmatic compiler options, including invalid known fields and unknown passthrough values.
 *
 * **Details**
 *
 * Exported because it names the codec's encoded type in the public signature; values stay `unknown` so decode can
 * receive invalid known fields and reject them with a typed schema issue.
 *
 * **Example** (Accept a record before option validation)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProgrammaticRecord } from "@beep/tsconfig/CompilerOptionsFromProgrammatic"
 *
 * S.decodeResult(ProgrammaticRecord)({ target: 999 })
 * ```
 *
 * @see {@link ProgrammaticRecord.Encoded} for the string-keyed options record
 * @see {@link CompilerOptionsFromProgrammatic} for the codec that accepts this record
 * @category models
 */
export const ProgrammaticRecord = S.Record(S.String, S.Unknown).pipe(
  $I.annotate("ProgrammaticRecord", {
    description:
      "Unvalidated programmatic compiler options, including invalid known fields and unknown passthrough values."
  })
)

export type ProgrammaticRecord = typeof ProgrammaticRecord.Type
export declare namespace ProgrammaticRecord {
  /**
   * `ProgrammaticRecord` as it is encoded.
   *
   * @see {@link ProgrammaticRecord} for the schema that checks the string-keyed options record
   * @category models
   */
  export type Encoded = { readonly [x: string]: unknown }
}

/**
 * A validating codec between programmatic numeric compiler options and canonical string compiler options.
 *
 * **Details**
 *
 * Decoding accepts numeric enum spellings, canonical strings, mixed-case strings, and `lib` entries in short,
 * file-name, or path form. Encoding delegates to {@link TsEnumCodec.encodeCompilerOptions}.
 *
 * **Gotchas**
 *
 * A numeric value with no table entry survives normalization as a number and fails decode with a typed schema issue.
 *
 * **Example** (Decode programmatic compiler options)
 *
 * ```ts
 * import { CompilerOptionsFromProgrammatic } from "@beep/tsconfig/CompilerOptionsFromProgrammatic"
 *
 * CompilerOptionsFromProgrammatic.decodeResult({
 *   target: 12,
 *   strict: true,
 *   lib: ["lib.esnext.d.ts"]
 * })
 * ```
 *
 * @see {@link CompilerOptionsFromProgrammatic.Encoded} for the programmatic compiler options record
 * @see {@link CompilerOptions} for the decoded compiler settings
 * @category models
 */
export const CompilerOptionsFromProgrammatic = ProgrammaticRecord.pipe(
  S.decodeTo(
    CompilerOptions,
    SchemaTransformation.transformEffect({
      decode: (input) => Effect.succeed(TsEnumCodec.decodeCompilerOptions(input)),
      encode: (input, options) =>
        SchemaParser.decodeEffect(CompilerOptions)(input, options).pipe(Effect.map(TsEnumCodec.encodeCompilerOptions))
    })
  ),
  $I.annotate("CompilerOptionsFromProgrammatic", {
    description:
      "A validating codec between programmatic numeric compiler options and canonical string compiler options."
  }),
  withStatics((schema) => ({
    /**
     * Decodes a programmatic compiler-options record into a `Result`.
     *
     * **Example** (Decode a programmatic record)
     *
     * ```ts
     * import * as Result from "effect/Result"
     * import { CompilerOptionsFromProgrammatic } from "@beep/tsconfig/CompilerOptionsFromProgrammatic"
     *
     * Result.isSuccess(CompilerOptionsFromProgrammatic.decodeResult({ target: 12, strict: true }))
     * ```
     *
     * @category converting
     */
    decodeResult: S.decodeResult(schema)
  }))
)

export type CompilerOptionsFromProgrammatic = typeof CompilerOptionsFromProgrammatic.Type
export declare namespace CompilerOptionsFromProgrammatic {
  /**
   * `CompilerOptionsFromProgrammatic` as it is encoded.
   *
   * @see {@link CompilerOptionsFromProgrammatic} for the schema that checks the programmatic compiler options record
   * @category models
   */
  export type Encoded = ProgrammaticRecord
}

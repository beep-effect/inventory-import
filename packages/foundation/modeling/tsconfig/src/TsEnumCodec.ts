/**
 * The string-to-numeric enum codec for TypeScript compiler and watcher options.
 *
 * **Details**
 *
 * Every table is transcribed from TypeScript's enums in row order so an alias precedes the canonical spelling it
 * collapses to. Building the reverse map in that order lets the last row for a numeric value win as canonical,
 * reproducing alias pairings (`es6` to `es2015`, `node` to `node10`) without per-family special cases.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { constVoid, dual, pipe } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import type * as Types from "effect/Types"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { CompilerOptions } from "./CompilerOptions.ts"
import { $I } from "./internal/identity.ts"

/**
 * The supported compiler-option and watcher enum-family names.
 *
 * **Example** (Decode a compiler-option enum family name)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { EnumFamily } from "@beep/tsconfig/TsEnumCodec"
 *
 * S.decodeResult(EnumFamily)("target")
 * ```
 *
 * @see {@link EnumFamily.Encoded} for the input alternatives including `"target"` and `"module"`
 * @category models
 */
// literal-case: TypeScript tsconfig.json compilerOptions and watchOptions enum family names
export const EnumFamily = LiteralKit([
  "target",
  "module",
  "moduleResolution",
  "jsx",
  "newLine",
  "moduleDetection",
  "watchFile",
  "watchDirectory",
  "fallbackPolling"
]).pipe($I.annotate("EnumFamily", { description: "The supported compiler-option and watcher enum-family names." }))

export type EnumFamily = typeof EnumFamily.Type
export declare namespace EnumFamily {
  /**
   * `EnumFamily` as it is encoded.
   *
   * @see {@link EnumFamily} for the schema that distinguishes the cases including `"target"` and `"module"`
   * @category models
   */
  export type Encoded =
    | "target"
    | "module"
    | "moduleResolution"
    | "jsx"
    | "newLine"
    | "moduleDetection"
    | "watchFile"
    | "watchDirectory"
    | "fallbackPolling"
}

interface FamilyTable {
  readonly forward: MutableHashMap.MutableHashMap<string, number>
  readonly reverse: MutableHashMap.MutableHashMap<number, string>
}

const buildTable = (rows: ReadonlyArray<readonly [name: string, value: number]>): FamilyTable => {
  const forward = MutableHashMap.empty<string, number>()
  const reverse = MutableHashMap.empty<number, string>()
  for (const [name, value] of rows) {
    MutableHashMap.set(forward, name, value)
    MutableHashMap.set(reverse, value, name)
  }
  return { forward, reverse }
}

const TARGET = buildTable([
  ["es5", 1],
  ["es6", 2],
  ["es2015", 2],
  ["es2016", 3],
  ["es2017", 4],
  ["es2018", 5],
  ["es2019", 6],
  ["es2020", 7],
  ["es2021", 8],
  ["es2022", 9],
  ["es2023", 10],
  ["es2024", 11],
  ["es2025", 12],
  ["esnext", 99]
])

const MODULE = buildTable([
  ["none", 0],
  ["commonjs", 1],
  ["amd", 2],
  ["umd", 3],
  ["system", 4],
  ["es6", 5],
  ["es2015", 5],
  ["es2020", 6],
  ["es2022", 7],
  ["esnext", 99],
  ["node16", 100],
  ["node18", 101],
  ["node20", 102],
  ["nodenext", 199],
  ["preserve", 200]
])

const MODULE_RESOLUTION = buildTable([
  ["classic", 1],
  ["node", 2],
  ["node10", 2],
  ["node16", 3],
  ["nodenext", 99],
  ["bundler", 100]
])

const JSX = buildTable([
  ["preserve", 1],
  ["react", 2],
  ["react-native", 3],
  ["react-jsx", 4],
  ["react-jsxdev", 5]
])

const NEW_LINE = buildTable([
  ["crlf", 0],
  ["lf", 1]
])

const MODULE_DETECTION = buildTable([
  ["legacy", 1],
  ["auto", 2],
  ["force", 3]
])

const WATCH_FILE = buildTable([
  ["fixedpollinginterval", 0],
  ["prioritypollinginterval", 1],
  ["dynamicprioritypolling", 2],
  ["fixedchunksizepolling", 3],
  ["usefsevents", 4],
  ["usefseventsonparentdirectory", 5]
])

const WATCH_DIRECTORY = buildTable([
  ["usefsevents", 0],
  ["fixedpollinginterval", 1],
  ["dynamicprioritypolling", 2],
  ["fixedchunksizepolling", 3]
])

const FALLBACK_POLLING = buildTable([
  ["fixedinterval", 0],
  ["priorityinterval", 1],
  ["dynamicpriority", 2],
  ["fixedchunksize", 3]
])

const TABLES: Record<EnumFamily, FamilyTable> = {
  target: TARGET,
  module: MODULE,
  moduleResolution: MODULE_RESOLUTION,
  jsx: JSX,
  newLine: NEW_LINE,
  moduleDetection: MODULE_DETECTION,
  watchFile: WATCH_FILE,
  watchDirectory: WATCH_DIRECTORY,
  fallbackPolling: FALLBACK_POLLING
}

const encode: {
  /**
   * Data-last: bind the enum string spelling for a pipe.
   *
   * **Example** (Encode an enum spelling in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import type { EnumFamily } from "@beep/tsconfig/TsEnumCodec"
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * const family: EnumFamily = "target"
   * pipe(family, TsEnumCodec.encode("es6"))
   * ```
   */
  (value: string): (family: EnumFamily) => O.Option<number>
  /**
   * Data-first: encode a family's canonical or alias string spelling to its numeric form.
   *
   * **Example** (Encode an enum spelling directly)
   *
   * ```ts
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.encode("moduleResolution", "node")
   * ```
   */
  (family: EnumFamily, value: string): O.Option<number>
} = dual(2, (family: EnumFamily, value: string): O.Option<number> => MutableHashMap.get(TABLES[family].forward, value))

const decode: {
  /**
   * Data-last: bind the numeric enum value for a pipe.
   *
   * **Example** (Decode a numeric enum in a pipe)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import type { EnumFamily } from "@beep/tsconfig/TsEnumCodec"
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * const family: EnumFamily = "target"
   * pipe(family, TsEnumCodec.decode(2))
   * ```
   */
  (value: number): (family: EnumFamily) => O.Option<string>
  /**
   * Data-first: decode a family's numeric value to its canonical string spelling.
   *
   * **Example** (Decode a numeric enum directly)
   *
   * ```ts
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.decode("moduleResolution", 2)
   * ```
   */
  (family: EnumFamily, value: number): O.Option<string>
} = dual(2, (family: EnumFamily, value: number): O.Option<string> => MutableHashMap.get(TABLES[family].reverse, value))

const isAsciiUpper = Num.between({ minimum: 65, maximum: 90 })

const toAsciiLower = (value: string): string =>
  pipe(
    value,
    Str.split(""),
    A.map((ch) =>
      O.match(Str.charCodeAt(0)(ch), {
        onNone: () => ch,
        onSome: (code) => (isAsciiUpper(code) ? String.fromCharCode(code + 32) : ch)
      })
    ),
    A.join("")
  )

const normalizeLibReference = (lib: string): string => {
  const lastSlash = Str.lastIndexOf("/")(lib)
  const sliceStart = O.isSome(lastSlash) ? lastSlash.value + 1 : 0
  const base = toAsciiLower(Str.slice(sliceStart)(lib))
  const withoutPrefix = Str.startsWith("lib.")(base) ? Str.slice(4)(base) : base
  return Str.endsWith(".d.ts")(withoutPrefix) ? Str.slice(0, -5)(withoutPrefix) : withoutPrefix
}

const COMPILER_OPTION_ENUM_KEYS: ReadonlyArray<readonly [key: string, family: EnumFamily]> = [
  ["target", "target"],
  ["module", "module"],
  ["moduleResolution", "moduleResolution"],
  ["jsx", "jsx"],
  ["newLine", "newLine"],
  ["moduleDetection", "moduleDetection"]
]

/**
 * The values accepted by TypeScript's programmatic compiler API.
 *
 * **Details**
 *
 * A structural transcription of TypeScript's `CompilerOptionsValue` kept free of `typescript` imports. This union
 * does not describe every value returned by {@link TsEnumCodec.encodeCompilerOptions}, which preserves unknown
 * options unchanged.
 *
 * **Example** (Describe a programmatic compiler option value)
 *
 * ```ts
 * import type { ProgrammaticCompilerOptionsValue } from "@beep/tsconfig/TsEnumCodec"
 *
 * const accepted: ProgrammaticCompilerOptionsValue = "compiler-plugin"
 * void accepted
 * ```
 *
 * @category models
 */
export type ProgrammaticCompilerOptionsValue =
  | string
  | number
  | boolean
  | ReadonlyArray<string | number>
  | ReadonlyArray<string>
  | { readonly [index: string]: ReadonlyArray<string> }
  | ReadonlyArray<{ readonly name: string }>
  | ReadonlyArray<{
      readonly path: string
      readonly originalPath?: string
      readonly prepend?: boolean
      readonly circular?: boolean
    }>
  | null
  | undefined

const programmaticCompilerOptionsFields = {
  target: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The numeric TypeScript target enum value." })),
  module: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The numeric TypeScript module enum value." })),
  moduleResolution: S.optionalKey(S.Finite).pipe(
    S.annotateKey({
      description: "The numeric TypeScript moduleResolution enum value."
    })
  ),
  jsx: S.optionalKey(S.Finite).pipe(S.annotateKey({ description: "The numeric TypeScript jsx enum value." })),
  newLine: S.optionalKey(S.Finite).pipe(
    S.annotateKey({
      description: "The numeric TypeScript newLine enum value."
    })
  ),
  moduleDetection: S.optionalKey(S.Finite).pipe(
    S.annotateKey({
      description: "The numeric TypeScript moduleDetection enum value."
    })
  ),
  lib: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({
      description: "The standard library file names included in compilation."
    })
  )
}

/**
 * Numeric compiler option enums and library file names with unknown options preserved.
 *
 * **Details**
 *
 * The six enum-family keys are optional numbers and `lib` is an optional string array containing library file names.
 * Other values remain `unknown`, matching `CompilerOptions`'s passthrough contract.
 *
 * **Example** (Accept an unknown compiler option)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ProgrammaticCompilerOptions } from "@beep/tsconfig/TsEnumCodec"
 *
 * S.is(ProgrammaticCompilerOptions)({ target: 10, futureOption: { enabled: true } })
 * ```
 *
 * @see {@link ProgrammaticCompilerOptions.Encoded} for the input fields `target` and `module`
 * @category models
 */
export const ProgrammaticCompilerOptions = S.StructWithRest(S.Struct(programmaticCompilerOptionsFields), [
  S.Record(S.String, S.Unknown)
]).pipe(
  $I.annotate("ProgrammaticCompilerOptions", {
    description: "Numeric compiler option enums and library file names with unknown options preserved."
  }),
  withStatics((schema) => ({
    /**
     * Guards whether an unknown value is a {@link ProgrammaticCompilerOptions}.
     *
     * **Example** (Guard programmatic compiler options)
     *
     * ```ts
     * import { ProgrammaticCompilerOptions } from "@beep/tsconfig/TsEnumCodec"
     *
     * ProgrammaticCompilerOptions.is({ target: 10 })
     * ```
     *
     * @category predicates
     */
    is: S.is(schema)
  }))
)

export type ProgrammaticCompilerOptions = typeof ProgrammaticCompilerOptions.Type
export declare namespace ProgrammaticCompilerOptions {
  /**
   * `ProgrammaticCompilerOptions` as it is encoded.
   *
   * @see {@link ProgrammaticCompilerOptions} for the schema that checks the input fields `target` and `module`
   * @category models
   */
  export type Encoded = Types.Simplify<
    {
      readonly target?: number
      readonly module?: number
      readonly moduleResolution?: number
      readonly jsx?: number
      readonly newLine?: number
      readonly moduleDetection?: number
      readonly lib?: ReadonlyArray<string>
    } & { readonly [x: string]: unknown }
  >
}

const encodeCompilerOptions = (options: CompilerOptions.Type): ProgrammaticCompilerOptions => {
  const source: R.ReadonlyRecord<string, unknown> = options
  const result: Record<string, unknown> = { ...source }

  for (const [key, family] of COMPILER_OPTION_ENUM_KEYS) {
    const value = source[key]
    if (P.isString(value)) {
      O.match(encode(family, value), {
        onNone: constVoid,
        onSome: (encoded) => {
          R.assignProperty(result, key, encoded)
        }
      })
    }
  }

  const lib = source["lib"]
  if (A.isArray(lib)) {
    R.assignProperty(
      result,
      "lib",
      A.map(lib, (entry) => (P.isString(entry) ? `lib.${normalizeLibReference(entry)}.d.ts` : entry))
    )
  }

  return result
}

const decodeCompilerOptions = (numeric: R.ReadonlyRecord<string, unknown>): Record<string, unknown> => {
  const result: Record<string, unknown> = { ...numeric }

  for (const [key, family] of COMPILER_OPTION_ENUM_KEYS) {
    const value = numeric[key]
    if (P.isNumber(value)) {
      O.match(decode(family, value), {
        onNone: constVoid,
        onSome: (decoded) => {
          R.assignProperty(result, key, decoded)
        }
      })
    }
  }

  const lib = numeric["lib"]
  if (A.isArray(lib)) {
    R.assignProperty(
      result,
      "lib",
      A.map(lib, (entry) => (P.isString(entry) ? normalizeLibReference(entry) : entry))
    )
  }

  return result
}

/**
 * The string-to-numeric enum codec for `compilerOptions` and `watchOptions` families.
 *
 * **Details**
 *
 * Every lookup is a synchronous map read returning `Option`, never a thrown error.
 *
 * **Example** (Encode an alias and decode its canonical spelling)
 *
 * ```ts
 * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
 *
 * TsEnumCodec.encode("target", "es6")
 * TsEnumCodec.decode("target", 2)
 * ```
 *
 * @category converting
 */
export abstract class TsEnumCodec {
  /**
   * Encodes a family's canonical or alias string spelling to its numeric form.
   *
   * **Details**
   *
   * Returns `Option.none()` for a string with no table entry.
   *
   * **Example** (Encode known and unknown enum spellings data-first and data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.encode("moduleResolution", "node")
   * pipe("target" as const, TsEnumCodec.encode("future-target"))
   * ```
   *
   * @category converting
   */
  static readonly encode = encode

  /**
   * Decodes a family's numeric value to its canonical string spelling.
   *
   * **Details**
   *
   * Returns `Option.none()` for a numeric value with no table entry.
   *
   * **Example** (Decode canonical and unknown numeric enums data-first and data-last)
   *
   * ```ts
   * import { pipe } from "effect/Function"
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.decode("moduleResolution", 2)
   * pipe("target" as const, TsEnumCodec.decode(12345))
   * ```
   *
   * @category converting
   */
  static readonly decode = decode

  /**
   * Normalizes a `lib` reference to its canonical lowercase short name.
   *
   * **Details**
   *
   * Strips any leading directory, the `lib.` prefix, and the `.d.ts` suffix; idempotent on an already-short name.
   *
   * **Example** (Normalize library filenames and short names)
   *
   * ```ts
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.normalizeLibReference("/typescript/lib/lib.DOM.Iterable.d.ts")
   * TsEnumCodec.normalizeLibReference("esnext")
   * ```
   *
   * @category converting
   */
  static readonly normalizeLibReference = normalizeLibReference

  /**
   * Encodes a decoded `compilerOptions` object into the numeric-enum-shaped {@link ProgrammaticCompilerOptions} form.
   *
   * **Details**
   *
   * Every enum family becomes its numeric value, and `lib` entries become the file-name form (`lib.esnext.d.ts`).
   * Every other key is copied through untouched.
   *
   * **Example** (Encode compiler enums and library filenames)
   *
   * ```ts
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.encodeCompilerOptions({ target: "es2023", strict: true, lib: ["esnext"] })
   * ```
   *
   * @category converting
   */
  static readonly encodeCompilerOptions = encodeCompilerOptions

  /**
   * Decodes a numeric-enum-shaped `compilerOptions` object back into the string-enum shape.
   *
   * **Details**
   *
   * Every known enum family becomes its canonical string and `lib` entries become the short form. Unknown numeric
   * values pass through untouched.
   *
   * **Example** (Decode libraries while preserving future enum values)
   *
   * ```ts
   * import { TsEnumCodec } from "@beep/tsconfig/TsEnumCodec"
   *
   * TsEnumCodec.decodeCompilerOptions({ target: 10, module: 12345, lib: ["lib.esnext.d.ts"] })
   * ```
   *
   * @category converting
   */
  static readonly decodeCompilerOptions = decodeCompilerOptions
}

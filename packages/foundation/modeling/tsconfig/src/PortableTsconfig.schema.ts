/**
 * The portable-tsconfig filter projecting a `ResolvedTsconfig` or bare `CompilerOptions` to the machine-independent
 * slice of `compilerOptions` usable by a virtual TypeScript environment.
 *
 * **Details**
 *
 * Uses an explicit allow-list, forces `noEmit: true` and `composite: false`, and stamps `$schema`. `types` is opt-in
 * via `PortableTsconfigOptions.includeTypes`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaParser from "effect/SchemaParser"
import * as Struct from "effect/Struct"
import type * as Types from "effect/Types"

import * as O from "@beep/utils/Option"

import { CompilerOptions } from "./CompilerOptions.ts"
import type { ResolvedTsconfig } from "./ResolvedTsconfig.schema.ts"
import { $I } from "./internal/identity.ts"

const TSCONFIG_SCHEMA_URL = "https://json.schemastore.org/tsconfig"

const PRESERVED_BOOLEAN_OPTIONS = [
  "strict",
  "noImplicitAny",
  "strictNullChecks",
  "strictFunctionTypes",
  "strictBindCallApply",
  "strictPropertyInitialization",
  "strictBuiltinIteratorReturn",
  "noImplicitThis",
  "useUnknownInCatchVariables",
  "alwaysStrict",
  "noUnusedLocals",
  "noUnusedParameters",
  "exactOptionalPropertyTypes",
  "noImplicitReturns",
  "noFallthroughCasesInSwitch",
  "noUncheckedIndexedAccess",
  "noImplicitOverride",
  "noPropertyAccessFromIndexSignature",
  "allowUnusedLabels",
  "allowUnreachableCode",
  "noUncheckedSideEffectImports",
  "allowJs",
  "checkJs",
  "resolveJsonModule",
  "allowArbitraryExtensions",
  "allowImportingTsExtensions",
  "rewriteRelativeImportExtensions",
  "resolvePackageJsonExports",
  "resolvePackageJsonImports",
  "allowSyntheticDefaultImports",
  "esModuleInterop",
  "preserveSymlinks",
  "allowUmdGlobalAccess",
  "verbatimModuleSyntax",
  "isolatedModules",
  "isolatedDeclarations",
  "erasableSyntaxOnly",
  "forceConsistentCasingInFileNames",
  "useDefineForClassFields",
  "noLib",
  "skipDefaultLibCheck",
  "skipLibCheck",
  "noCheck",
  "experimentalDecorators",
  "emitDecoratorMetadata",
  "importHelpers",
  "downlevelIteration",
  "preserveConstEnums"
] as const

const PRESERVED_ENUM_OPTIONS = [
  "target",
  "module",
  "moduleResolution",
  "jsx",
  "moduleDetection",
  "lib",
  "ignoreDeprecations"
] as const

const PRESERVED_STRING_OPTIONS = ["jsxFactory", "jsxFragmentFactory", "jsxImportSource", "reactNamespace"] as const

const PRESERVED_OPTIONS = [
  ...PRESERVED_BOOLEAN_OPTIONS,
  ...PRESERVED_ENUM_OPTIONS,
  ...PRESERVED_STRING_OPTIONS
] as const

type PreservedCompilerOptions = Pick<CompilerOptions.Type, (typeof PRESERVED_OPTIONS)[number]>

const OPT_IN_TYPES_OPTION = "types"

const isResolvedTsconfig = (input: ResolvedTsconfig | CompilerOptions.Type): input is ResolvedTsconfig =>
  P.isString(input["configPath"]) && A.isArray(input["extendedPaths"]) && P.isObjectOrArray(input["compilerOptions"])

/**
 * Opt-ins for resolution-dependent portable compiler options.
 *
 * **Example** (Enable resolution-dependent type packages)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { PortableTsconfigOptions } from "@beep/tsconfig/PortableTsconfig"
 *
 * S.decodeResult(PortableTsconfigOptions)({ includeTypes: true })
 * ```
 *
 * @see {@link PortableTsconfigOptions.Encoded} for the `includeTypes` field
 * @category models
 */
export class PortableTsconfigOptions extends S.Opaque<PortableTsconfigOptions, { readonly brand: unique symbol }>()(
  S.Struct({
    /**
     * Carry `types` (an array of `@types` package names) onto the portable shape when the source declares it.
     * Defaults to `false`.
     */
    includeTypes: S.optionalKey(S.Boolean).pipe(
      S.annotateKey({
        description: "Carry types package names when the consumer can resolve them; defaults to false."
      })
    )
  }).pipe(
    $I.annotate("PortableTsconfigOptions", {
      description: "Opt-ins for resolution-dependent portable compiler options."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link PortableTsconfigOptions}.
   *
   * **Example** (Guard portable options)
   *
   * ```ts
   * import { PortableTsconfigOptions } from "@beep/tsconfig/PortableTsconfig"
   *
   * PortableTsconfigOptions.is({ includeTypes: true })
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(PortableTsconfigOptions)
}

export declare namespace PortableTsconfigOptions {
  /**
   * The unbranded option record accepted by {@link PortableTsconfig.make}.
   *
   * @see {@link PortableTsconfigOptions} for the schema that checks the `includeTypes` field
   * @category models
   */
  export interface Encoded {
    readonly includeTypes?: boolean
  }
}

const projectBehindMake = (params: {
  readonly input: ResolvedTsconfig | CompilerOptions.Type
  readonly options?: PortableTsconfigOptions.Encoded | undefined
}): PortableTsconfig.MakeInput => {
  const source = isResolvedTsconfig(params.input) ? params.input.compilerOptions : params.input
  const entries = A.filterMap(PRESERVED_OPTIONS, (key) =>
    O.match(O.fromUndefinedOr(source[key]), {
      onNone: () => Result.fail(undefined),
      onSome: (value) => Result.succeed([key, value] as const)
    })
  )
  const compilerOptions: PreservedCompilerOptions = R.fromEntries(entries)
  const types = params.options?.includeTypes === true ? source[OPT_IN_TYPES_OPTION] : undefined
  return {
    $schema: TSCONFIG_SCHEMA_URL,
    compilerOptions: {
      ...compilerOptions,
      ...O.getSomesStruct({ types: O.fromUndefinedOr(types) }),
      composite: false,
      noEmit: true
    }
  }
}

/**
 * A portable compiler-options-only tsconfig for virtual TypeScript environments.
 *
 * **Details**
 *
 * {@link PortableTsconfig.make} narrows a {@link ResolvedTsconfig} or bare {@link CompilerOptions} object to the allow-listed,
 * machine-independent subset with `noEmit: true`, `composite: false`, and `$schema` stamped.
 *
 * **Example** (Keep checking options in a portable config)
 *
 * ```ts
 * import { PortableTsconfig } from "@beep/tsconfig/PortableTsconfig"
 *
 * PortableTsconfig.make({ strict: true, outDir: "/project/dist" })
 * ```
 *
 * @see {@link PortableTsconfig.Encoded} for the `$schema` and `compilerOptions` fields
 * @category models
 */
export class PortableTsconfig extends S.Opaque<PortableTsconfig, { readonly brand: unique symbol }>()(
  S.Struct({
    $schema: S.tag(TSCONFIG_SCHEMA_URL).pipe(
      S.annotateKey({
        description: "The tsconfig JSON Schema URL, stamped for IDE support."
      })
    ),
    compilerOptions: S.Struct({
      ...Struct.pick(CompilerOptions.schema.fields, PRESERVED_OPTIONS),
      types: CompilerOptions.schema.fields.types,
      noEmit: S.tag(true).pipe(
        S.annotateKey({
          description: "Portable environments control emission externally."
        })
      ),
      composite: S.tag(false).pipe(
        S.annotateKey({
          description: "Portable configs do not orchestrate project-reference builds."
        })
      )
    }).pipe(
      $I.annotate("PortableCompilerOptions", {
        description:
          "Only portable compiler options, with optional type packages and required non-emitting, non-composite flags."
      }),
      S.annotateKey({
        description: "Allow-listed options with forced portable flags."
      })
    )
  }).pipe(
    $I.annotate("PortableTsconfig", {
      description: "A portable compiler-options-only tsconfig for virtual TypeScript environments."
    })
  )
) {
  /**
   * Guards whether an unknown value is a {@link PortableTsconfig}.
   *
   * **Example** (Guard a portable config)
   *
   * ```ts
   * import { PortableTsconfig } from "@beep/tsconfig/PortableTsconfig"
   *
   * PortableTsconfig.is(PortableTsconfig.make({ strict: true }))
   * ```
   *
   * @category predicates
   */
  static readonly is = S.is(PortableTsconfig)

  /**
   * Decodes an unknown input into a {@link PortableTsconfig} `Result`.
   *
   * **Example** (Decode an unknown portable config)
   *
   * ```ts
   * import { PortableTsconfig } from "@beep/tsconfig/PortableTsconfig"
   *
   * PortableTsconfig.decodeUnknownResult(PortableTsconfig.make({ strict: true }))
   * ```
   *
   * @category converting
   */
  static readonly decodeUnknownResult = S.decodeUnknownResult(PortableTsconfig)

  /**
   * Project a {@link ResolvedTsconfig} or bare `CompilerOptions` down to a {@link PortableTsconfig}.
   *
   * **Details**
   *
   * Copies only allow-listed type-semantics options, forces `composite: false` and `noEmit: true`, and stamps
   * `$schema`. Pass `options.includeTypes: true` to retain `types`.
   *
   * @category constructors
   */
  static override readonly make: {
    /**
     * Data-last: bind the portable projection options for a pipe.
     *
     * **Example** (Project compiler options in a pipe)
     *
     * ```ts
     * import { pipe } from "effect/Function"
     * import { PortableTsconfig } from "@beep/tsconfig/PortableTsconfig"
     *
     * pipe({ types: ["node"], composite: true }, PortableTsconfig.make({ includeTypes: true }))
     * ```
     */
    (
      options: { readonly includeTypes: boolean } & S.MakeOptions
    ): (input: ResolvedTsconfig | CompilerOptions.Type) => PortableTsconfig
    /**
     * Data-first: narrow a resolved or bare compiler-options object to a portable tsconfig.
     *
     * **Example** (Carry type packages while forcing portable flags)
     *
     * ```ts
     * import { PortableTsconfig } from "@beep/tsconfig/PortableTsconfig"
     *
     * PortableTsconfig.make(
     *   { types: ["node"], typeRoots: ["/project/types"], composite: true },
     *   { includeTypes: true }
     * )
     * ```
     */
    (
      input: ResolvedTsconfig | CompilerOptions.Type,
      options?: PortableTsconfigOptions.Encoded & S.MakeOptions
    ): PortableTsconfig
  } = dual(
    (args) =>
      args.length >= 2 ||
      !(
        args.length === 1 &&
        P.isObject(args[0]) &&
        "includeTypes" in args[0] &&
        P.isBoolean(args[0].includeTypes) &&
        A.every(R.keys(args[0]), (key) => key === "includeTypes" || key === "disableChecks" || key === "parseOptions")
      ),
    (
      input: ResolvedTsconfig | CompilerOptions.Type,
      options?: PortableTsconfigOptions.Encoded & S.MakeOptions
    ): PortableTsconfig => inheritedSchemaMakeValidatingProjection(projectBehindMake({ input, options }), options)
  )
}

const inheritedSchemaMakeValidatingProjection = SchemaParser.make(PortableTsconfig)

export declare namespace PortableTsconfig {
  /**
   * Decoded portable compiler options payload accepted by the underlying schema constructor.
   *
   * @category models
   */
  export type MakeInput = {
    readonly $schema: typeof TSCONFIG_SCHEMA_URL
    readonly compilerOptions: PreservedCompilerOptions & {
      readonly types?: ReadonlyArray<string>
      readonly noEmit: true
      readonly composite: false
    }
  }
  /**
   * `PortableTsconfig` as it is encoded.
   *
   * @see {@link PortableTsconfig} for the schema that checks the `$schema` and `compilerOptions` fields
   * @category models
   */
  export interface Encoded {
    readonly $schema: "https://json.schemastore.org/tsconfig"
    readonly compilerOptions: Types.Simplify<
      Pick<CompilerOptions.Encoded, (typeof PRESERVED_OPTIONS)[number]> & {
        readonly types?: ReadonlyArray<string>
        readonly noEmit: true
        readonly composite: false
      }
    >
  }
}

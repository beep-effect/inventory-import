/**
 * Compiler options as string-level schemas modelled on TypeScript and SchemaStore.
 *
 * **Details**
 *
 * Alias normalization (`es6` to `es2015`, `node` to `node10`) is deliberately not applied here, only lowercasing.
 * Aliases collapse only in the numeric-enum codec (`TsEnumCodec`). `watchOptions`, `typeAcquisition`, and
 * `references` live in `TsconfigJson.ts`; this module owns `compilerOptions` only.
 *
 * @packageDocumentation
 */

import * as S from "effect/Schema"
import type * as Types from "effect/Types"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { caseInsensitiveLiterals } from "./internal/caseInsensitiveLiterals.ts"
import { $I } from "./internal/identity.ts"

// literal-case: TypeScript compilerOptions.target values
const TargetKit = LiteralKit([
  "es5",
  "es6",
  "es2015",
  "es2016",
  "es2017",
  "es2018",
  "es2019",
  "es2020",
  "es2021",
  "es2022",
  "es2023",
  "es2024",
  "es2025",
  "esnext"
]).pipe($I.annotate("TargetKit", { description: "The ECMAScript language target, including supported aliases." }))

// literal-case: TypeScript compilerOptions.module values
const ModuleKit = LiteralKit([
  "none",
  "commonjs",
  "amd",
  "umd",
  "system",
  "es6",
  "es2015",
  "es2020",
  "es2022",
  "esnext",
  "node16",
  "node18",
  "node20",
  "nodenext",
  "preserve"
]).pipe($I.annotate("ModuleKit", { description: "The emitted JavaScript module format." }))

// literal-case: TypeScript compilerOptions.moduleResolution values
const ModuleResolutionKit = LiteralKit(["node10", "node", "classic", "node16", "nodenext", "bundler"]).pipe(
  $I.annotate("ModuleResolutionKit", { description: "The strategy used to resolve module imports." })
)

// literal-case: TypeScript compilerOptions.jsx values
const JsxKit = LiteralKit(["preserve", "react-native", "react-jsx", "react-jsxdev", "react"]).pipe(
  $I.annotate("JsxKit", { description: "The JSX emit mode." })
)

// literal-case: TypeScript compilerOptions.newLine values
const NewLineKit = LiteralKit(["crlf", "lf"]).pipe(
  $I.annotate("NewLineKit", { description: "The newline sequence used in emitted files." })
)

// literal-case: TypeScript compilerOptions.moduleDetection values
const ModuleDetectionKit = LiteralKit(["auto", "legacy", "force"]).pipe(
  $I.annotate("ModuleDetectionKit", { description: "The strategy for identifying module source files." })
)

// literal-case: TypeScript compilerOptions.lib short names
const LibKit = LiteralKit([
  "es5",
  "es6",
  "es7",
  "es2015",
  "es2016",
  "es2017",
  "es2018",
  "es2019",
  "es2020",
  "es2021",
  "es2022",
  "es2023",
  "es2024",
  "es2025",
  "esnext",
  "dom",
  "dom.iterable",
  "dom.asynciterable",
  "webworker",
  "webworker.importscripts",
  "webworker.iterable",
  "webworker.asynciterable",
  "scripthost",
  "es2015.core",
  "es2015.collection",
  "es2015.generator",
  "es2015.iterable",
  "es2015.promise",
  "es2015.proxy",
  "es2015.reflect",
  "es2015.symbol",
  "es2015.symbol.wellknown",
  "es2016.array.include",
  "es2016.intl",
  "es2017.arraybuffer",
  "es2017.date",
  "es2017.object",
  "es2017.sharedmemory",
  "es2017.string",
  "es2017.intl",
  "es2017.typedarrays",
  "es2018.asyncgenerator",
  "es2018.asynciterable",
  "es2018.intl",
  "es2018.promise",
  "es2018.regexp",
  "es2019.array",
  "es2019.object",
  "es2019.string",
  "es2019.symbol",
  "es2019.intl",
  "es2020.bigint",
  "es2020.date",
  "es2020.promise",
  "es2020.sharedmemory",
  "es2020.string",
  "es2020.symbol.wellknown",
  "es2020.intl",
  "es2020.number",
  "es2021.promise",
  "es2021.string",
  "es2021.weakref",
  "es2021.intl",
  "es2022.array",
  "es2022.error",
  "es2022.intl",
  "es2022.object",
  "es2022.string",
  "es2022.regexp",
  "es2023.array",
  "es2023.collection",
  "es2023.intl",
  "es2024.arraybuffer",
  "es2024.collection",
  "es2024.object",
  "es2024.promise",
  "es2024.regexp",
  "es2024.sharedmemory",
  "es2024.string",
  "es2025.collection",
  "es2025.float16",
  "es2025.intl",
  "es2025.iterator",
  "es2025.promise",
  "es2025.regexp",
  "esnext.asynciterable",
  "esnext.symbol",
  "esnext.bigint",
  "esnext.weakref",
  "esnext.object",
  "esnext.regexp",
  "esnext.string",
  "esnext.float16",
  "esnext.iterator",
  "esnext.promise",
  "esnext.array",
  "esnext.collection",
  "esnext.date",
  "esnext.decorators",
  "esnext.disposable",
  "esnext.error",
  "esnext.intl",
  "esnext.sharedmemory",
  "esnext.temporal",
  "esnext.typedarrays",
  "decorators",
  "decorators.legacy"
]).pipe($I.annotate("LibKit", { description: "A supported TypeScript standard library short name." }))

/**
 * The ECMAScript language target, including supported aliases.
 *
 * **Gotchas**
 *
 * `es5` is deprecated in TypeScript 6.0; `es3` has no literal and fails decode against this schema rather than
 * passing through because `target` is a live typed field.
 *
 * **Example** (Decode Target without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Target } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(Target)("ES2025")
 * ```
 *
 * @see {@link Target.Encoded} for the target supplied as a string
 * @category models
 */
export const Target = caseInsensitiveLiterals(TargetKit).pipe(
  $I.annotate("Target", { description: "The ECMAScript language target, including supported aliases." })
)

export type Target = typeof Target.Type
export declare namespace Target {
  /**
   * `Target` as it is encoded.
   *
   * @see {@link Target} for the schema that checks the target supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The emitted JavaScript module format.
 *
 * **Gotchas**
 *
 * `none`, `amd`, `umd`, and `system` are deprecated in TypeScript 6.0.
 *
 * **Example** (Decode Module without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Module } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(Module)("CommonJS")
 * ```
 *
 * @see {@link Module.Encoded} for the module supplied as a string
 * @category models
 */
export const Module = caseInsensitiveLiterals(ModuleKit).pipe(
  $I.annotate("Module", { description: "The emitted JavaScript module format." })
)

export type Module = typeof Module.Type
export declare namespace Module {
  /**
   * `Module` as it is encoded.
   *
   * @see {@link Module} for the schema that checks the module supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The strategy used to resolve module imports.
 *
 * **Gotchas**
 *
 * `node10`, `node`, and `classic` are deprecated in TypeScript 6.0.
 *
 * **Example** (Decode ModuleResolution without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ModuleResolution } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(ModuleResolution)("Bundler")
 * ```
 *
 * @see {@link ModuleResolution.Encoded} for the module resolution supplied as a string
 * @category models
 */
export const ModuleResolution = caseInsensitiveLiterals(ModuleResolutionKit).pipe(
  $I.annotate("ModuleResolution", { description: "The strategy used to resolve module imports." })
)

export type ModuleResolution = typeof ModuleResolution.Type
export declare namespace ModuleResolution {
  /**
   * `ModuleResolution` as it is encoded.
   *
   * @see {@link ModuleResolution} for the schema that checks the module resolution supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The JSX emit mode.
 *
 * **Gotchas**
 *
 * There is no `none` literal; TypeScript's option map has only these five modes.
 *
 * **Example** (Decode Jsx without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Jsx } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(Jsx)("React-JSX")
 * ```
 *
 * @see {@link Jsx.Encoded} for the jsx supplied as a string
 * @category models
 */
export const Jsx = caseInsensitiveLiterals(JsxKit).pipe($I.annotate("Jsx", { description: "The JSX emit mode." }))

export type Jsx = typeof Jsx.Type
export declare namespace Jsx {
  /**
   * `Jsx` as it is encoded.
   *
   * @see {@link Jsx} for the schema that checks the jsx supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The newline sequence used in emitted files.
 *
 * **Example** (Decode NewLine without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { NewLine } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(NewLine)("LF")
 * ```
 *
 * @see {@link NewLine.Encoded} for the new line supplied as a string
 * @category models
 */
export const NewLine = caseInsensitiveLiterals(NewLineKit).pipe(
  $I.annotate("NewLine", { description: "The newline sequence used in emitted files." })
)

export type NewLine = typeof NewLine.Type
export declare namespace NewLine {
  /**
   * `NewLine` as it is encoded.
   *
   * @see {@link NewLine} for the schema that checks the new line supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * The strategy for identifying module source files.
 *
 * **Example** (Decode ModuleDetection without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ModuleDetection } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(ModuleDetection)("Force")
 * ```
 *
 * @see {@link ModuleDetection.Encoded} for the module detection supplied as a string
 * @category models
 */
export const ModuleDetection = caseInsensitiveLiterals(ModuleDetectionKit).pipe(
  $I.annotate("ModuleDetection", { description: "The strategy for identifying module source files." })
)

export type ModuleDetection = typeof ModuleDetection.Type
export declare namespace ModuleDetection {
  /**
   * `ModuleDetection` as it is encoded.
   *
   * @see {@link ModuleDetection} for the schema that checks the module detection supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * A supported TypeScript standard library short name.
 *
 * **Details**
 *
 * Values decode case-insensitively and encode to canonical lowercase.
 *
 * **Example** (Decode Lib without case sensitivity)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { Lib } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(Lib)("DOM.Iterable")
 * ```
 *
 * @see {@link Lib.Encoded} for the lib supplied as a string
 * @category models
 */
export const Lib = caseInsensitiveLiterals(LibKit).pipe(
  $I.annotate("Lib", { description: "A supported TypeScript standard library short name." })
)

export type Lib = typeof Lib.Type
export declare namespace Lib {
  /**
   * `Lib` as it is encoded.
   *
   * @see {@link Lib} for the schema that checks the lib supplied as a string
   * @category models
   */
  export type Encoded = string
}

// literal-case: TypeScript compilerOptions.ignoreDeprecations version literals
const IgnoreDeprecationsVersion = LiteralKit(["5.0", "6.0"]).pipe(
  $I.annotate("IgnoreDeprecationsVersion", {
    description: "The TypeScript version whose deprecations are suppressed, matched case-sensitively."
  })
)

const PluginEntry = S.StructWithRest(
  S.Struct({
    name: S.String.pipe(S.annotateKey({ description: "The module name of the TypeScript language-service plugin." }))
  }),
  [S.Record(S.String, S.Unknown)]
).pipe(
  $I.annotate("PluginEntry", {
    description: "A named language-service plugin with arbitrary plugin configuration preserved."
  })
)

const compilerOptionsFields = {
  target: S.optionalKey(Target).pipe(S.annotateKey({ description: "The ECMAScript language target." })),
  module: S.optionalKey(Module).pipe(S.annotateKey({ description: "The emitted JavaScript module format." })),
  moduleResolution: S.optionalKey(ModuleResolution).pipe(
    S.annotateKey({ description: "The module import resolution strategy." })
  ),
  jsx: S.optionalKey(Jsx).pipe(S.annotateKey({ description: "The JSX emit mode." })),
  newLine: S.optionalKey(NewLine).pipe(S.annotateKey({ description: "The newline sequence for emitted files." })),
  moduleDetection: S.optionalKey(ModuleDetection).pipe(
    S.annotateKey({ description: "The source-file module detection strategy." })
  ),
  lib: Lib.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The standard libraries included in compilation." })
  ),
  ignoreDeprecations: S.optionalKey(IgnoreDeprecationsVersion).pipe(
    S.annotateKey({
      description: "The deprecation version whose diagnostics are suppressed."
    })
  ),

  strict: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Enables all strict type-checking options." })),
  noImplicitAny: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Reports expressions and declarations with an implied any type."
    })
  ),
  strictNullChecks: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Distinguishes null and undefined from other types."
    })
  ),
  strictFunctionTypes: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks function parameter variance strictly."
    })
  ),
  strictBindCallApply: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks bind, call and apply arguments strictly."
    })
  ),
  strictPropertyInitialization: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks that class properties are initialized."
    })
  ),
  strictBuiltinIteratorReturn: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses strict return types for built-in iterators."
    })
  ),
  noImplicitThis: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Reports this expressions with an implied any type."
    })
  ),
  useUnknownInCatchVariables: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Types catch-clause variables as unknown."
    })
  ),
  alwaysStrict: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description:
        "Parses files in strict mode and emits a use-strict directive. Deprecated in TypeScript 6.0 when set to `false`."
    })
  ),
  noUnusedLocals: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Reports unused local declarations." })),
  noUnusedParameters: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Reports unused function parameters." })
  ),
  exactOptionalPropertyTypes: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks optional properties without adding undefined."
    })
  ),
  noImplicitReturns: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Reports code paths that do not return a value."
    })
  ),
  noFallthroughCasesInSwitch: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Reports fallthrough cases in switch statements."
    })
  ),
  noUncheckedIndexedAccess: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Adds undefined to unchecked indexed accesses."
    })
  ),
  noImplicitOverride: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Requires override on overriding class members."
    })
  ),
  noPropertyAccessFromIndexSignature: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Requires indexed access for index-signature properties."
    })
  ),
  allowUnusedLabels: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Controls diagnostics for unused labels." })
  ),
  allowUnreachableCode: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Controls diagnostics for unreachable code." })
  ),
  noUncheckedSideEffectImports: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks unresolved side-effect imports."
    })
  ),
  allowJs: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Includes JavaScript files in compilation." })),
  checkJs: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Reports type errors in JavaScript files." })),
  resolveJsonModule: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Enables importing JSON modules." })),
  allowArbitraryExtensions: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Allows imports with arbitrary extensions when declarations exist."
    })
  ),
  allowImportingTsExtensions: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Allows TypeScript extensions in import paths."
    })
  ),
  rewriteRelativeImportExtensions: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Rewrites relative TypeScript import extensions on emit."
    })
  ),
  resolvePackageJsonExports: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses package.json exports during module resolution."
    })
  ),
  resolvePackageJsonImports: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses package.json imports during module resolution."
    })
  ),
  allowSyntheticDefaultImports: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description:
        "Allows default imports from modules without a default export. Deprecated in TypeScript 6.0 when set to `false`."
    })
  ),
  esModuleInterop: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description:
        "Emits interoperability helpers for CommonJS imports. Deprecated in TypeScript 6.0 when set to `false`."
    })
  ),
  preserveSymlinks: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Resolves modules without resolving symlinks to their real paths."
    })
  ),
  allowUmdGlobalAccess: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Allows accessing UMD globals from module files."
    })
  ),
  verbatimModuleSyntax: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Preserves imports and exports without rewriting module syntax."
    })
  ),
  isolatedModules: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks compatibility with single-file transpilation."
    })
  ),
  isolatedDeclarations: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Requires explicit declarations for isolated declaration emit."
    })
  ),
  erasableSyntaxOnly: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Allows only TypeScript syntax that can be erased."
    })
  ),
  forceConsistentCasingInFileNames: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Checks consistent filename casing across references."
    })
  ),
  declaration: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Emits declaration files." })),
  declarationMap: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Emits source maps for declaration files." })
  ),
  emitDeclarationOnly: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Emits declarations without JavaScript." })
  ),
  sourceMap: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Emits separate JavaScript source maps." })),
  inlineSourceMap: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Embeds source maps in emitted JavaScript." })
  ),
  inlineSources: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Embeds source contents in source maps." })
  ),
  removeComments: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Removes comments from emitted files." })),
  importHelpers: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Imports emit helpers from tslib." })),
  downlevelIteration: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Emits iterable-compatible helpers for older targets. Deprecated in TypeScript 6.0."
    })
  ),
  emitBOM: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Adds a byte-order mark to emitted files." })),
  noEmit: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Disables all file emission." })),
  noEmitHelpers: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Disables generation of emit helpers." })),
  noEmitOnError: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Disables emit when diagnostics report errors." })
  ),
  preserveConstEnums: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Preserves const enum declarations on emit."
    })
  ),
  stripInternal: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Omits declarations marked internal." })),
  experimentalDecorators: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Enables legacy experimental decorators."
    })
  ),
  emitDecoratorMetadata: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Emits decorator type metadata." })
  ),
  useDefineForClassFields: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses define semantics for class fields."
    })
  ),
  noCheck: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Disables full type checking." })),
  composite: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Enables constraints for referenced composite projects."
    })
  ),
  incremental: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Stores incremental compilation information." })
  ),
  disableSourceOfProjectReferenceRedirect: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses referenced declaration files instead of project sources."
    })
  ),
  disableSolutionSearching: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Disables automatic solution-project searching."
    })
  ),
  disableReferencedProjectLoad: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Disables automatic loading of referenced projects."
    })
  ),
  assumeChangesOnlyAffectDirectDependencies: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Limits incremental checking to direct dependencies."
    })
  ),
  noErrorTruncation: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Prevents truncation of diagnostic messages."
    })
  ),
  noLib: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Disables automatic inclusion of library files." })
  ),
  noResolve: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Disables adding imported files to the compilation." })
  ),
  skipDefaultLibCheck: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Skips checking bundled declaration libraries."
    })
  ),
  skipLibCheck: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Skips checking declaration files." })),
  diagnostics: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Reports compiler performance diagnostics." })
  ),
  extendedDiagnostics: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Reports detailed compiler performance diagnostics."
    })
  ),
  listFiles: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Lists files included in compilation." })),
  listFilesOnly: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Lists compilation files without further processing."
    })
  ),
  listEmittedFiles: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Lists generated output files." })),
  explainFiles: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Explains why files are included in compilation." })
  ),
  traceResolution: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({ description: "Reports module-resolution decisions." })
  ),
  preserveWatchOutput: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Preserves terminal output between watch compilations."
    })
  ),
  pretty: S.optionalKey(S.Boolean).pipe(S.annotateKey({ description: "Formats diagnostics with color and context." })),
  disableSizeLimit: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Disables the language-service source size limit."
    })
  ),
  libReplacement: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Enables replacement of bundled libraries through packages."
    })
  ),
  stableTypeOrdering: S.optionalKey(S.Boolean).pipe(
    S.annotateKey({
      description: "Uses stable ordering when serializing types."
    })
  ),

  outFile: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "The combined JavaScript output file. Deprecated in TypeScript 6.0."
    })
  ),
  outDir: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The directory for emitted files." })),
  rootDir: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The root directory of compilation sources." })),
  declarationDir: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The directory for emitted declaration files." })
  ),
  sourceRoot: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The source root recorded in source maps." })),
  mapRoot: S.optionalKey(S.String).pipe(S.annotateKey({ description: "The location of emitted source maps." })),
  tsBuildInfoFile: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The incremental compilation state file." })
  ),
  baseUrl: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "The base directory for non-relative module resolution. Deprecated in TypeScript 6.0."
    })
  ),
  generateCpuProfile: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "The output file for the compiler CPU profile."
    })
  ),
  generateTrace: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The directory for compiler tracing output." })
  ),

  typeRoots: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The directories searched for type packages." })
  ),
  rootDirs: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The source directories treated as one virtual root." })
  ),

  jsxFactory: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The factory used for classic JSX elements." })
  ),
  jsxFragmentFactory: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "The factory used for classic JSX fragments."
    })
  ),
  jsxImportSource: S.optionalKey(S.String).pipe(
    S.annotateKey({
      description: "The module providing the automatic JSX runtime."
    })
  ),
  reactNamespace: S.optionalKey(S.String).pipe(
    S.annotateKey({ description: "The namespace used for legacy React JSX." })
  ),

  types: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "The type packages included in the global scope." })
  ),
  customConditions: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({
      description: "Additional package export conditions for resolution."
    })
  ),
  moduleSuffixes: S.String.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({
      description: "Filename suffixes tried during module resolution."
    })
  ),

  paths: S.optionalKey(S.Record(S.String, S.Array(S.String))).pipe(
    S.annotateKey({ description: "Module specifiers mapped to candidate path patterns." })
  ),

  plugins: PluginEntry.pipe(
    S.Array,
    S.optionalKey,
    S.annotateKey({ description: "Language-service plugins and their configuration." })
  ),

  maxNodeModuleJsDepth: S.optionalKey(S.Finite).pipe(
    S.annotateKey({
      description: "The maximum dependency depth for JavaScript files."
    })
  )
}

/**
 * Optional typed compiler options with unknown and removed options preserved.
 *
 * **Details**
 *
 * Every live boolean, string, path, array, record, number, and enum field is an `optionalKey`, intersected with a
 * passthrough record so unknown and removed keys survive decode and re-encode untouched, keeping the schema tolerant
 * of newer compiler options.
 *
 * **Example** (Preserve unknown options through a round trip)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { CompilerOptions } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(CompilerOptions)({ target: "ESNext", strict: true, futureOption: "kept" })
 * ```
 *
 * @see {@link CompilerOptions.Encoded} for the compiler options with additional string keys
 * @category models
 */
export const CompilerOptions = S.StructWithRest(S.Struct(compilerOptionsFields), [S.Record(S.String, S.Unknown)]).pipe(
  $I.annotate("CompilerOptions", {
    description: "Optional typed compiler options with unknown and removed options preserved."
  })
)

export type CompilerOptions = typeof CompilerOptions.Type
export declare namespace CompilerOptions {
  /**
   * The decoded `compilerOptions` shape: every typed field optional, plus passthrough for unknown keys.
   *
   * @category models
   */
  export type Type = CompilerOptions
  /**
   * The encoded (on-disk JSON) `compilerOptions` shape.
   *
   * @see {@link CompilerOptions} for the schema that checks the compiler options with additional string keys
   * @category models
   */
  export type Encoded = Types.Simplify<ClosedCompilerOptions.Encoded & { readonly [x: string]: unknown }>
}

/**
 * The typed compiler options with no passthrough: an unknown option is an excess property.
 *
 * **Details**
 *
 * The key universe is the one object the passthrough schema is built from, so the two never drift. Decoding with
 * `onExcessProperty: "error"` rejects an unknown option; the default `"ignore"` drops it.
 *
 * **Example** (Reject an unknown compiler option)
 *
 * ```ts
 * import * as S from "effect/Schema"
 * import { ClosedCompilerOptions } from "@beep/tsconfig/CompilerOptions"
 *
 * S.decodeResult(ClosedCompilerOptions)({ strict: true }, { onExcessProperty: "error" })
 * ```
 *
 * @see {@link ClosedCompilerOptions.Encoded} for fields such as `target` and `module`
 * @see {@link CompilerOptions} for the schema that preserves unknown options
 * @category models
 */
export class ClosedCompilerOptions extends S.Opaque<ClosedCompilerOptions, { readonly brand: unique symbol }>()(
  S.Struct(compilerOptionsFields).pipe(
    $I.annotate("ClosedCompilerOptions", {
      description: "The typed compiler options with no passthrough: an unknown option is an excess property."
    })
  )
) {}

export declare namespace ClosedCompilerOptions {
  /**
   * The decoded closed `compilerOptions` shape: every typed field optional, no index signature.
   *
   * @category models
   */
  export type Type = ClosedCompilerOptions
  /**
   * The encoded (on-disk JSON) closed `compilerOptions` shape.
   *
   * @see {@link ClosedCompilerOptions} for the schema that checks fields such as `target` and `module`
   * @category models
   */
  export interface Encoded {
    readonly target?: string
    readonly module?: string
    readonly moduleResolution?: string
    readonly jsx?: string
    readonly newLine?: string
    readonly moduleDetection?: string
    readonly lib?: ReadonlyArray<string>
    readonly ignoreDeprecations?: "5.0" | "6.0"
    readonly strict?: boolean
    readonly noImplicitAny?: boolean
    readonly strictNullChecks?: boolean
    readonly strictFunctionTypes?: boolean
    readonly strictBindCallApply?: boolean
    readonly strictPropertyInitialization?: boolean
    readonly strictBuiltinIteratorReturn?: boolean
    readonly noImplicitThis?: boolean
    readonly useUnknownInCatchVariables?: boolean
    readonly alwaysStrict?: boolean
    readonly noUnusedLocals?: boolean
    readonly noUnusedParameters?: boolean
    readonly exactOptionalPropertyTypes?: boolean
    readonly noImplicitReturns?: boolean
    readonly noFallthroughCasesInSwitch?: boolean
    readonly noUncheckedIndexedAccess?: boolean
    readonly noImplicitOverride?: boolean
    readonly noPropertyAccessFromIndexSignature?: boolean
    readonly allowUnusedLabels?: boolean
    readonly allowUnreachableCode?: boolean
    readonly noUncheckedSideEffectImports?: boolean
    readonly allowJs?: boolean
    readonly checkJs?: boolean
    readonly resolveJsonModule?: boolean
    readonly allowArbitraryExtensions?: boolean
    readonly allowImportingTsExtensions?: boolean
    readonly rewriteRelativeImportExtensions?: boolean
    readonly resolvePackageJsonExports?: boolean
    readonly resolvePackageJsonImports?: boolean
    readonly allowSyntheticDefaultImports?: boolean
    readonly esModuleInterop?: boolean
    readonly preserveSymlinks?: boolean
    readonly allowUmdGlobalAccess?: boolean
    readonly verbatimModuleSyntax?: boolean
    readonly isolatedModules?: boolean
    readonly isolatedDeclarations?: boolean
    readonly erasableSyntaxOnly?: boolean
    readonly forceConsistentCasingInFileNames?: boolean
    readonly declaration?: boolean
    readonly declarationMap?: boolean
    readonly emitDeclarationOnly?: boolean
    readonly sourceMap?: boolean
    readonly inlineSourceMap?: boolean
    readonly inlineSources?: boolean
    readonly removeComments?: boolean
    readonly importHelpers?: boolean
    readonly downlevelIteration?: boolean
    readonly emitBOM?: boolean
    readonly noEmit?: boolean
    readonly noEmitHelpers?: boolean
    readonly noEmitOnError?: boolean
    readonly preserveConstEnums?: boolean
    readonly stripInternal?: boolean
    readonly experimentalDecorators?: boolean
    readonly emitDecoratorMetadata?: boolean
    readonly useDefineForClassFields?: boolean
    readonly noCheck?: boolean
    readonly composite?: boolean
    readonly incremental?: boolean
    readonly disableSourceOfProjectReferenceRedirect?: boolean
    readonly disableSolutionSearching?: boolean
    readonly disableReferencedProjectLoad?: boolean
    readonly assumeChangesOnlyAffectDirectDependencies?: boolean
    readonly noErrorTruncation?: boolean
    readonly noLib?: boolean
    readonly noResolve?: boolean
    readonly skipDefaultLibCheck?: boolean
    readonly skipLibCheck?: boolean
    readonly diagnostics?: boolean
    readonly extendedDiagnostics?: boolean
    readonly listFiles?: boolean
    readonly listFilesOnly?: boolean
    readonly listEmittedFiles?: boolean
    readonly explainFiles?: boolean
    readonly traceResolution?: boolean
    readonly preserveWatchOutput?: boolean
    readonly pretty?: boolean
    readonly disableSizeLimit?: boolean
    readonly libReplacement?: boolean
    readonly stableTypeOrdering?: boolean
    readonly outFile?: string
    readonly outDir?: string
    readonly rootDir?: string
    readonly declarationDir?: string
    readonly sourceRoot?: string
    readonly mapRoot?: string
    readonly tsBuildInfoFile?: string
    readonly baseUrl?: string
    readonly generateCpuProfile?: string
    readonly generateTrace?: string
    readonly typeRoots?: ReadonlyArray<string>
    readonly rootDirs?: ReadonlyArray<string>
    readonly jsxFactory?: string
    readonly jsxFragmentFactory?: string
    readonly jsxImportSource?: string
    readonly reactNamespace?: string
    readonly types?: ReadonlyArray<string>
    readonly customConditions?: ReadonlyArray<string>
    readonly moduleSuffixes?: ReadonlyArray<string>
    readonly paths?: { readonly [x: string]: ReadonlyArray<string> }
    readonly plugins?: ReadonlyArray<{ readonly name: string; readonly [x: string]: unknown }>
    readonly maxNodeModuleJsDepth?: number
  }
}

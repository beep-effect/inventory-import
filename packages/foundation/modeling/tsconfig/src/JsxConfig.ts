/**
 * Pure projection from decoded compiler options to the two JSX transform modes a bundler can configure.
 *
 * **Details**
 *
 * `"react-jsx"` and `"react-jsxdev"` select the automatic runtime with `jsxImportSource` defaulting to `"react"`;
 * `"react"` selects the classic runtime. `"preserve"`, `"react-native"`, and an absent `jsx` project to `Option.none()`.
 *
 * @packageDocumentation
 */

import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as SchemaParser from "effect/SchemaParser"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { CompilerOptions } from "./CompilerOptions.ts"
import { $I } from "./internal/identity.ts"

// literal-case: React and bundler JSX runtime mode names
const JsxRuntime = LiteralKit(["automatic", "classic"]).pipe(
  $I.annotate("JsxRuntime", { description: "The automatic or classic JSX transform runtime." })
)

/**
 * The JSX transform configuration, with a required import source only for the automatic runtime.
 *
 * **Details**
 *
 * Represents which runtime (`"automatic"` for `react-jsx` and `react-jsxdev`, `"classic"` for `react`) and, for the
 * automatic runtime, the import source the transform emits (`jsxImportSource`, defaulting to `"react"`).
 *
 * **Example** (Construct an automatic JSX runtime)
 *
 * ```ts
 * import { JsxConfig } from "@beep/tsconfig/JsxConfig"
 *
 * JsxConfig.make({ runtime: "automatic", importSource: "react" })
 * ```
 *
 * @see {@link JsxConfig.Encoded} for the input fields `runtime` and `importSource`
 * @category models
 */
export const JsxConfig = JsxRuntime.toTaggedUnion("runtime")({
  automatic: {
    importSource: S.String.pipe(
      S.annotateKey({
        description: "The automatic runtime's required import source."
      })
    )
  },
  classic: {}
}).pipe(
  $I.annotate("JsxConfig", {
    description: "The JSX transform configuration, with a required import source only for the automatic runtime."
  }),
  withStatics((schema) => {
    const make = SchemaParser.make(schema)
    const decodeOption = S.decodeOption(schema)
    return {
      make,
      /**
       * Project decoded compiler options to their implied JSX transform configuration.
       *
       * **Details**
       *
       * `"react-jsx"` and `"react-jsxdev"` yield the automatic runtime with `importSource` taken from
       * `jsxImportSource` (defaulting to `"react"`); `"react"` yields the classic runtime. `"preserve"`,
       * `"react-native"`, and an absent `jsx` yield `Option.none()`.
       *
       * **Example** (Project transformed and preserved JSX)
       *
       * ```ts
       * import { JsxConfig } from "@beep/tsconfig/JsxConfig"
       *
       * JsxConfig.fromCompilerOptions({ jsx: "react-jsx" })
       * JsxConfig.fromCompilerOptions({ jsx: "preserve" })
       * ```
       *
       * @category constructors
       */
      fromCompilerOptions: (options: CompilerOptions.Type): O.Option<JsxConfig> =>
        Match.value(options.jsx).pipe(
          Match.whenOr("react-jsx", "react-jsxdev", () =>
            decodeOption({
              runtime: "automatic",
              importSource: P.isUndefined(options.jsxImportSource) ? "react" : options.jsxImportSource
            })
          ),
          Match.when("react", () => decodeOption({ runtime: "classic" })),
          Match.orElse(O.none<JsxConfig>)
        )
    }
  })
)

export type JsxConfig = typeof JsxConfig.Type
export declare namespace JsxConfig {
  /**
   * `JsxConfig` as it is encoded.
   *
   * @see {@link JsxConfig} for the schema that checks the input fields `runtime` and `importSource`
   * @category models
   */
  export type Encoded =
    | { readonly runtime: "automatic"; readonly importSource: string }
    | { readonly runtime: "classic" }
}

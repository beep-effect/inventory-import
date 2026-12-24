/**
 * Four-hint annotation helper.
 *
 * **Details**
 *
 * A terse combinator applying the four MCP tool-behavior hints —
 * `readOnlyHint`/`destructiveHint`/`idempotentHint`/`openWorldHint`, emitted
 * from `Tool.Readonly`/`Tool.Destructive`/`Tool.Idempotent`/`Tool.OpenWorld` —
 * in one call, in place of four chained `.annotate(...)` calls.
 *
 * @packageDocumentation
 */

import { dual } from "effect/Function"
import * as S from "effect/Schema"
import * as Tool from "effect/ai/Tool"

import { $I } from "./internal/identity.ts"

/**
 * The four MCP tool-behavior hints as a single record.
 *
 * **Example** (Make four-hint annotations)
 *
 * ```ts
 * import { FourHintAnnotations } from "@beep/mcp-kit/ToolAnnotations"
 *
 * const hints = FourHintAnnotations.make({
 *   destructive: false,
 *   idempotent: true,
 *   openWorld: true,
 *   readOnly: true
 * })
 * hints.readOnly // => true
 * ```
 *
 * @see {@link FourHintAnnotations.Encoded} for fields such as `destructive` and `idempotent`
 * @category models
 */
export class FourHintAnnotations extends S.Opaque<FourHintAnnotations, { readonly brand: unique symbol }>()(
  S.Struct({
    destructive: S.Boolean.pipe(
      S.annotateKey({
        description: "Emitted as the MCP destructiveHint."
      })
    ),
    idempotent: S.Boolean.pipe(
      S.annotateKey({
        description: "Emitted as the MCP idempotentHint."
      })
    ),
    openWorld: S.Boolean.pipe(
      S.annotateKey({
        description: "Emitted as the MCP openWorldHint."
      })
    ),
    readOnly: S.Boolean.pipe(
      S.annotateKey({
        description: "Emitted as the MCP readOnlyHint."
      })
    )
  }).pipe(
    $I.annotate("FourHintAnnotations", {
      description: "The four MCP tool-behavior hints as a single record."
    })
  )
) {
  static readonly readOnly: FourHintAnnotations = FourHintAnnotations.make({
    readOnly: true,
    destructive: false,
    idempotent: true,
    openWorld: true
  })

  static readonly destructiveWrite: FourHintAnnotations = FourHintAnnotations.make({
    readOnly: false,
    destructive: true,
    idempotent: false,
    openWorld: true
  })
}

export declare namespace FourHintAnnotations {
  /**
   * Encoded representation of {@link FourHintAnnotations}.
   *
   * @see {@link FourHintAnnotations} for the schema that checks fields such as `destructive` and `idempotent`
   * @category models
   */
  export interface Encoded {
    readonly destructive: boolean
    readonly idempotent: boolean
    readonly openWorld: boolean
    readonly readOnly: boolean
  }
}

/**
 * The tool a hint combinator hands back: the caller's own tool type, kept
 * deferred rather than widened.
 *
 * **Details**
 *
 * `Tool#annotate` returns the widened `Tool<Name, Config, Requirements>`
 * shape rather than the specific tool it was called on, so every annotation
 * combinator in this kit re-narrows to the caller's `T`. Spelling that
 * result through this alias keeps a combinator's pipeable and data-first
 * overloads relatable to one another while preserving the caller's exact
 * tool type at both call sites.
 *
 * **Example** (Reference the AnnotatedTool alias)
 *
 * ```ts
 * import * as Tool from "effect/ai/Tool"
 *
 * import type { AnnotatedTool } from "@beep/mcp-kit/ToolAnnotations"
 *
 * const search = Tool.make("search")
 * const annotated: AnnotatedTool<typeof search> = search
 * annotated.name // => "search"
 * ```
 *
 * @category models
 */
export type AnnotatedTool<T extends Tool.Any> = T extends unknown ? T : never

/**
 * Applies all four MCP tool-behavior hints to a tool in one call.
 *
 * **Details**
 *
 * `Tool#annotate` returns a tool of the same kind it was called on, typed as
 * the widened tool; the overloads below keep the caller's own tool type.
 *
 * @category combinators
 */
export const annotateFourHints: {
  /**
   * Data-last: the hints first, giving a function over a tool.
   *
   * **Example** (Annotate a tool in a pipe)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   * import { pipe } from "effect/Function"
   *
   * import { annotateFourHints, readOnlyToolHints } from "@beep/mcp-kit/ToolAnnotations"
   *
   * const searchTool = pipe(Tool.make("search_patents"), annotateFourHints(readOnlyToolHints))
   * searchTool.name // => "search_patents"
   * ```
   */
  (hints: FourHintAnnotations): <T extends Tool.Any>(tool: T) => AnnotatedTool<T>
  /**
   * Data-first: the tool and its hints in one call.
   *
   * **Example** (Annotate a tool with four hints)
   *
   * ```ts
   * import * as Tool from "effect/ai/Tool"
   *
   * import { annotateFourHints, readOnlyToolHints } from "@beep/mcp-kit/ToolAnnotations"
   *
   * const searchTool = annotateFourHints(Tool.make("search_patents"), readOnlyToolHints)
   * searchTool.name // => "search_patents"
   * ```
   */
  <T extends Tool.Any>(tool: T, hints: FourHintAnnotations): AnnotatedTool<T>
} = dual(2, (tool: Tool.Any, hints: FourHintAnnotations): Tool.Any =>
  tool
    .annotate(Tool.Readonly, hints.readOnly)
    .annotate(Tool.Destructive, hints.destructive)
    .annotate(Tool.Idempotent, hints.idempotent)
    .annotate(Tool.OpenWorld, hints.openWorld)
)

/**
 * Hints for a safe, read-only, idempotent tool that may reach external data,
 * the common case for read-side MCP tools.
 *
 * **Example** (Read the read-only tool hints)
 *
 * ```ts
 * import { readOnlyToolHints } from "@beep/mcp-kit/ToolAnnotations"
 *
 * readOnlyToolHints.readOnly // => true
 * readOnlyToolHints.destructive // => false
 * ```
 *
 * @category constants
 */
export const readOnlyToolHints: FourHintAnnotations = FourHintAnnotations.readOnly

/**
 * Hints for a destructive, non-idempotent write tool that may reach external
 * systems.
 *
 * **Example** (Read the destructive write hints)
 *
 * ```ts
 * import { destructiveWriteToolHints } from "@beep/mcp-kit/ToolAnnotations"
 *
 * destructiveWriteToolHints.destructive // => true
 * destructiveWriteToolHints.idempotent // => false
 * ```
 *
 * @category constants
 */
export const destructiveWriteToolHints: FourHintAnnotations = FourHintAnnotations.destructiveWrite

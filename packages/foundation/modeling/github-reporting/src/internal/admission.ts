/**
 * Single admission door for nodes built by `GitHubMarkdown`.
 *
 * **Details**
 *
 * A node `make` validates and copies its whole input subtree, so the writer's
 * admission work is the summed subtree sizes of its `make` calls. A schema's
 * `make` memoizes itself as a non-configurable own property on first read, so
 * tests cannot wrap it once any worker has built a node; routing every node
 * through this plain object lets tests spy on `admit` and restore it.
 *
 * @packageDocumentation
 */

import type * as S from "effect/Schema"

/**
 * Admit a writer node through its schema's `make`.
 *
 * **Example** (Admit a raw HTML node)
 *
 * ```ts
 * import { Html } from "@beep/markdown/MarkdownNode"
 *
 * import { admission } from "./admission.ts"
 *
 * const node = admission.admit({ schema: Html, input: { value: "<b>Hi</b>" } })
 * node.value // => "<b>Hi</b>"
 * ```
 *
 * @category constructors
 */
export const admission = {
  admit: <Self extends S.Top>(params: { readonly schema: Self; readonly input: Self["~type.make.in"] }): Self["Type"] =>
    params.schema.make(params.input)
}

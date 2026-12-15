/**
 * Normalizing GitHub resource ids to the `number` this package's records use.
 *
 * **Details**
 *
 * A leaf module with no imports, shared by every resource that projects an id from an `@octokit/types` payload.
 *
 * @packageDocumentation
 */

/**
 * Narrows the `number | bigint` resource ids `@octokit/types` declares back to `number`.
 *
 * **Details**
 *
 * GitHub's REST payloads arrive through a JSON parse, which never produces a bigint, so at runtime the value is
 * always a number today: the union is upstream future-proofing for ids beyond 2^53. If GitHub ever crosses that line,
 * the `id: number` fields on this package's public records have to be redesigned; a runtime coercion here could not
 * paper over it.
 *
 * **Example** (Normalize a resource identifier)
 *
 * ```ts
 * import { numericId } from "./ids.ts"
 *
 * numericId(42) // => 42
 * numericId(42n) // => 42
 * ```
 *
 * @category converting
 */
export const numericId = (id: number | bigint): number => Number(id)

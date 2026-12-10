/**
 * The ignored outputs `bun run beep purge` removes: what a build, a check or an install writes and makes again. An
 * orphaned package folder that holds nothing else is a leftover `leftovers folders` may remove.
 *
 * @packageDocumentation
 */

/**
 * The outputs of the root and of each workspace, each a path from its folder.
 *
 * @category constants
 */
export const outputs: ReadonlyArray<string> = ["dist", "dist-ssr", ".turbo", "node_modules", ".data/docs"]

/**
 * The outputs of a workspace: the root's, and the tests a check writes into its `test` folder.
 *
 * @category constants
 */
export const workspaceOutputs: ReadonlyArray<string> = [...outputs, "test/doc-examples", "test/Encoded.types.test.ts"]

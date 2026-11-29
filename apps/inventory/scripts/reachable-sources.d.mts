/**
 * Types for the import walk that tells Tailwind which browser sources to scan.
 * The one thing a reader must not break: resolve workspace imports through their exact package exports.
 *
 * @packageDocumentation
 */

/**
 * Every file under `root`, or inside one of the workspace `packages` (name to folder), reachable from `entry` by
 * static or dynamic imports, `@/` meaning `alias` and a package specifier meaning the file its exact export names: the
 * files, sorted, or the first import that could not be followed (`problem`), with no files.
 */
export declare function reachableSources(input: {
  readonly entry: string
  readonly root: string
  readonly alias: string
  readonly packages?: Readonly<Record<string, string>>
  /** Files that are not followed: pages only a development build shows. */
  readonly except?: ReadonlyArray<string>
}):
  | { readonly files: ReadonlyArray<string>; readonly problem: undefined }
  | { readonly files: ReadonlyArray<string>; readonly problem: string }

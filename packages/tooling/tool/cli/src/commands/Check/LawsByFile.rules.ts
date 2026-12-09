/**
 * Whether a change lets a law with a by-file mode be run by file: only when every path it changed is a file the law
 * judges alone, or one the law does not read. A change to anything else the law reads (its ledger, its own code or
 * the code it runs, what lists the files or routes a file to a part of its ledger) is not held to one file, so the law
 * runs whole and the reason is said. When in doubt the law runs whole: one skipped wrongly is the error that matters.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

/** The last part of a path. */
const nameOf = (path: string): string => O.getOrElse(A.last(Str.split("/")(path)), () => path)

/** Whether `path` is `folder` or lies under it; the root's folder (empty or `.`) holds every path. */
const isUnder = (at: { readonly path: string; readonly folder: string }): boolean =>
  Str.isEmpty(at.folder) || at.folder === "." || at.path === at.folder || Str.startsWith(`${at.folder}/`)(at.path)

/** Whether `path` is a part of the ledger `shard` (`ledgerShard`'s name for it), at the root or a package, or its marker. */
const isLedgerPart = (at: { readonly path: string; readonly shard: string }): boolean => {
  const marker = Str.replace(/\.json$/, ".reads.json")(at.shard)
  return A.some([at.shard, marker], (part) => at.path === part || Str.endsWith(`/${part}`)(at.path))
}

/**
 * Why a change cannot be judged file by file for a law whose ledger is `ledgers` (its shards, as `ledgerShard` names them)
 * and whose code is in `own` (the folders of the CLI and of every workspace it imports, from the root), or none when
 * it can. `changed` is every path changed since main's commit, from the root.
 *
 * @category predicates
 */
export const wholeReason = (input: {
  readonly changed: ReadonlyArray<string>
  readonly ledgers: ReadonlyArray<string>
  readonly own: ReadonlyArray<string>
}): O.Option<string> => {
  const reasons: ReadonlyArray<readonly [test: (path: string) => boolean, why: (path: string) => string]> = [
    [
      (path) => A.some(input.ledgers, (shard) => isLedgerPart({ path, shard })),
      (path) => `its ledger changed (${path})`
    ],
    [
      (path) => A.some(input.own, (folder) => isUnder({ path, folder })),
      (path) => `its own code, or code it runs, changed (${path})`
    ],
    [
      (path) => nameOf(path) === "package.json",
      (path) => `a manifest changed (${path}): which part of a ledger lists a file is read from where they are`
    ],
    [(path) => nameOf(path) === ".gitignore", (path) => `an ignore file changed (${path}): it decides what is read`],
    [(path) => nameOf(path) === "vendor.json", (path) => `a kit's manifest changed (${path}): it decides what is read`],
    [(path) => path === "bun.lock", () => "bun.lock changed: what is installed parses the code"]
  ]
  return A.findFirst(input.changed, (path) =>
    O.map(
      A.findFirst(reasons, ([test]) => test(path)),
      ([, why]) => why(path)
    )
  )
}

// What decision 25b would do to a package's `exports`, as data: each hand-written key read for its file's kind, one
// pattern key for each kind a file outside the package reads, and each import's new name. Nothing here writes a file;
// `apply.ts` writes the plan onto a checkout, and the test beside this counts it on the catalog's model and contract.
import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Str from "effect/String"

/** One hand-written export key, with the path under `src` it names and its kind where the file has an ending. */
export interface Exported {
  readonly key: string
  readonly target: string
  /** The file under `src`, without `.ts`: `Import/events/ActCounted.event`. */
  readonly path: O.Option<string>
  readonly kind: O.Option<string>
}

/** Reads one entry of `exports`. A target outside `src`, or one with no ending, has no kind. */
const exported = (key: string, target: string): Exported => {
  const found = O.fromNullishOr(/^\.\/src\/(.+\.([a-z-]+))\.tsx?$/.exec(target))
  return {
    key,
    target,
    path: O.flatMap(found, (m) => O.fromNullishOr(m[1])),
    kind: O.flatMap(found, (m) => O.fromNullishOr(m[2]))
  }
}

/** A package as the plan reads it. */
export interface Package {
  readonly name: string
  /** Its folder from the root: `packages/catalog/model`. */
  readonly dir: string
  readonly exports: Readonly<Record<string, string>>
  /** Every code file under its `src`, from `src`: `Import/Import.read.ts`. */
  readonly files: ReadonlyArray<string>
}

/** One import of a package by an export key, wherever it was found. */
export interface Reading {
  readonly file: string
  readonly name: string
  /** The key as `exports` writes it: `./Spreadsheet`. */
  readonly key: string
}

/** What becomes of one package. */
export interface Plan {
  readonly name: string
  readonly dir: string
  /** Kinds a file outside the package's `src` reads, its own tests among them: each gets one pattern key. */
  readonly open: ReadonlyArray<string>
  /** Kinds with a hand-written key that nothing outside its `src` reads: no key. */
  readonly closed: ReadonlyArray<string>
  /** Keys a pattern cannot say: `./package.json`, and a file with no ending. */
  readonly kept: Readonly<Record<string, string>>
  /** The new `exports`. */
  readonly exports: Readonly<Record<string, string>>
  /** Old specifier to new: `@inventory/catalog-model/Spreadsheet` to `@inventory/catalog-model/Reading/Spreadsheet.rules`. */
  readonly renames: Readonly<Record<string, string>>
  /** Files a pattern key opens that no hand-written key named. */
  readonly newlyOpen: ReadonlyArray<string>
  /** Files a hand-written key named whose kind gets no pattern key. */
  readonly newlyClosed: ReadonlyArray<string>
  /** Imports of a closed kind by the package's name from inside its own `src`: no key would resolve them. */
  readonly stranded: ReadonlyArray<string>
  /** Keys already written as a pattern: the plan was applied here once, and a second run would read it wrongly. */
  readonly patterned: ReadonlyArray<string>
}

/** The pattern key of a kind, as decision 25b writes it. */
export const patternOf = (kind: string): readonly [string, string] => [`./*.${kind}`, `./src/*.${kind}.ts`]

const kindOfFile = (file: string): O.Option<string> =>
  O.flatMap(O.fromNullishOr(/\.([a-z-]+)\.tsx?$/.exec(file)), (m) => O.fromNullishOr(m[1]))

const inside = (dir: string, file: string): boolean => Str.startsWith(`${dir}/`)(file)

/** The plan for one package, from its manifest, its files and every import of it. */
export const plan: {
  (readings: ReadonlyArray<Reading>): (pkg: Package) => Plan
  (pkg: Package, readings: ReadonlyArray<Reading>): Plan
} = dual(2, (pkg: Package, readings: ReadonlyArray<Reading>): Plan => {
  const entries = A.map(R.toEntries(pkg.exports), ([key, target]) => exported(key, target))
  const kinded = A.filter(entries, (entry) => O.isSome(entry.kind))
  const kindOfKey = (key: string): O.Option<string> =>
    O.flatMap(A.findFirst(kinded, (entry) => entry.key === key), (entry) => entry.kind)
  const mine = A.filter(readings, (reading) => reading.name === pkg.name)
  const sorted = (kinds: ReadonlyArray<string>): ReadonlyArray<string> => A.sort(A.dedupe(kinds), Order.String)
  const open = sorted(
    A.flatMap(
      A.filter(mine, (reading) => !inside(`${pkg.dir}/src`, reading.file)),
      (reading: Reading) => A.fromOption(kindOfKey(reading.key))
    )
  )
  const all = sorted(A.flatMap(kinded, (entry) => A.fromOption(entry.kind)))
  const closed = A.filter(all, (kind) => !A.contains(open, kind))
  const kept = R.fromEntries(
    A.map(A.filter(entries, (entry) => O.isNone(entry.kind)), (entry): readonly [string, string] => [entry.key, entry.target])
  )
  const isOpen = (kind: O.Option<string>): boolean => O.exists(kind, (k) => A.contains(open, k))
  const named = A.flatMap(kinded, (entry) => A.fromOption(O.map(entry.path, (path) => `${path}.ts`)))
  return {
    name: pkg.name,
    dir: pkg.dir,
    open,
    closed,
    kept,
    exports: { ...kept, ...R.fromEntries(A.map(open, patternOf)) },
    renames: R.fromEntries(
      A.flatMap(kinded, (entry) =>
        A.fromOption(
          O.map(entry.path, (path): readonly [string, string] => [
            `${pkg.name}/${Str.slice(2)(entry.key)}`,
            `${pkg.name}/${path}`
          ])
        )
      )
    ),
    newlyOpen: A.filter(pkg.files, (file) => isOpen(kindOfFile(file)) && !A.contains(named, file)),
    newlyClosed: A.filter(named, (file) => !isOpen(kindOfFile(file))),
    stranded: A.flatMap(
      A.filter(mine, (reading) => inside(`${pkg.dir}/src`, reading.file)),
      (reading: Reading) =>
        O.exists(kindOfKey(reading.key), (kind) => A.contains(closed, kind)) ? [`${reading.file}: ${reading.key}`] : []
    ),
    patterned: A.filter(R.keys(pkg.exports), Str.includes("*"))
  }
})

/** Every string shaped like an import of one of the named packages, in one source text. */
export const readingsOf = (given: {
  readonly file: string
  readonly source: string
  readonly names: ReadonlyArray<string>
}): ReadonlyArray<Reading> =>
  A.flatMap(A.fromIterable(Str.matchAll(/"(@inventory\/[a-z-]+)\/([A-Za-z0-9./-]+)"/g)(given.source)), (found) => {
    const name = found[1] ?? ""
    return A.contains(given.names, name) ? [{ file: given.file, name, key: `./${found[2] ?? ""}` }] : []
  })

/** A source text with every old specifier written as its new one. */
export const rewrite: {
  (renames: Readonly<Record<string, string>>): (source: string) => string
  (source: string, renames: Readonly<Record<string, string>>): string
} = dual(2, (source: string, renames: Readonly<Record<string, string>>): string =>
  A.reduce(R.toEntries(renames), source, (text, [from, to]) => Str.replaceAll(`"${from}"`, `"${to}"`)(text))
)

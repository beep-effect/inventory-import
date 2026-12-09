/**
 * Which path reaches which file, and how React is imported (`docs/standards/imports.md`, IM-4, IM-5, IM-7 and IM-8),
 * read from one file's syntax tree: what is wrong, and the file written the house way.
 *
 * **Details**
 *
 * - IM-4: a test reaches a file its package exports by the package's name, not by `../src/`;
 * - IM-5: a package's `src` reaches its own files by a relative path, not by its own name (the shadcn components of
 *   `@inventory/ui` keep their aliases);
 * - IM-7: `react` and `react-dom` are imported whole, under one name each;
 * - IM-8: in the app's web code, an import that leaves its folder is written from `@/` without its extension, and a
 *   file beside it from `./` with its extension.
 *
 * Paths here are from the repository's root, with `/` between their parts.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { resolveExport } from "../Boundaries.check.ts"
import { ImportFault, RepairLeft } from "../EffectImports.schema.ts"
import {
  childOf as child,
  isDeclaration as declares,
  editedText,
  isPropertyName as isName,
  parseFile as parse,
  sourceOf,
  specifiersOf,
  walkEntries
} from "./effectImportsCode.ts"
import type { Hit } from "./effectImportsJudge.ts"
import { BoundName } from "./effectImportsJudge.ts"
import type { Node } from "./tryCode.ts"
import { nameOf, nodes, syntaxNodeTypes, typeIs } from "./tryCode.ts"

/**
 * One workspace package: its name, its folder from the root, and its `exports`.
 *
 * @category models
 */
export interface Owner {
  readonly name: string
  readonly dir: string
  readonly exports: Readonly<Record<string, unknown>>
}

/**
 * A workspace as an `Owner`, when its `package.json` names it: its folder from the root (`dir`, as given) and its
 * exports. One with no name owns its files but no name to be imported by.
 *
 * @category converting
 */
export const asOwner = (workspace: {
  readonly dir: string
  readonly manifest: { readonly name: O.Option<string>; readonly exports: Readonly<Record<string, unknown>> }
}): ReadonlyArray<Owner> =>
  workspace.manifest.name.pipe(
    O.toArray,
    A.map((name) => ({
      name,
      dir: workspace.dir,
      exports: workspace.manifest.exports
    }))
  )

/**
 * What the rules read besides the file: the packages, the files there are, and the app's web code.
 *
 * @category models
 */
export interface Layout {
  readonly packages: ReadonlyArray<Owner>
  readonly files: HashSet.HashSet<string>
  /** The folder `@/` names, from the root (`apps/inventory/src/web`). */
  readonly web: string
  /** Folders whose files keep the aliases their generator writes (the shadcn components), each ending in `/`. */
  readonly aliased: ReadonlyArray<string>
}

/**
 * The name each React module is imported under.
 *
 * @category constants
 */
export const reactNames: Readonly<Record<string, string>> = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/client": "ReactDOMClient",
  "react-dom/server": "ReactDOMServer",
  "react-dom/static": "ReactDOMStatic"
}

// literal-case: file extensions
const codeEndings = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"] as const

/**
 * `a/b/../c/./d` as `a/c/d`.
 *
 * @category converting
 */
export const normalize = (path: string): string =>
  A.reduce(Str.split("/")(path), Chunk.empty<string>(), (so, part) =>
    part === "." || Str.isEmpty(part) ? so : part === ".." ? Chunk.drop(so, 1) : Chunk.prepend(so, part)
  ).pipe(Chunk.reverse, A.join("/"))

const dirOf = (file: string): string => {
  const at = Str.lastIndexOf("/")(file)
  return O.isSome(at) ? Str.slice(0, at.value)(file) : ""
}

const isRelative = (specifier: string): boolean =>
  specifier === "." || Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

/** The path from folder `from` to `to`, starting `./` or `../`. */
const relativeTo: {
  (to: string): (from: string) => string
  (from: string, to: string): string
} = dual(2, (from: string, to: string): string => {
  const a = A.filter(Str.split("/")(from), Str.isNonEmpty)
  const b = Str.split("/")(to)
  const shared = A.takeWhile(A.zip(a, A.dropRight(b, 1)), ([x, y]) => x === y).length
  const climbs = A.map(A.drop(a, shared), () => "..")
  const rest = A.join(A.appendAll(climbs, A.drop(b, shared)), "/")
  return A.isReadonlyArrayEmpty(climbs) ? `./${rest}` : rest
})

/** The file a relative specifier names, from the files there are: as written, then with a code ending or an index. */
const fileOf: {
  (layout: Layout, from: string): (specifier: string) => O.Option<string>
  (specifier: string, layout: Layout, from: string): O.Option<string>
} = dual(3, (specifier: string, layout: Layout, from: string): O.Option<string> => {
  const joined = normalize(`${dirOf(from)}/${Str.replace(/\?.*$/, "")(specifier)}`)
  const stem = Str.replace(/\.(m?js|jsx)$/, "")(joined)
  const candidates = A.flatten([
    [joined],
    A.map(codeEndings, (ending) => `${stem}${ending}`),
    A.map(codeEndings, (ending) => `${joined}/index${ending}`)
  ])
  return A.findFirst(candidates, (candidate) => HashSet.has(layout.files, candidate))
})

/** The package a file belongs to: the deepest whose folder holds it. */
const ownerOf: {
  (layout: Layout): (file: string) => O.Option<Owner>
  (file: string, layout: Layout): O.Option<Owner>
} = dual(2, (file: string, layout: Layout): O.Option<Owner> =>
  A.head(
    A.sort(
      A.filter(layout.packages, (owner) => Str.startsWith(`${owner.dir}/`)(file)),
      (a: Owner, b: Owner) => (a.dir.length > b.dir.length ? -1 : a.dir.length < b.dir.length ? 1 : 0)
    )
  )
)

/** The path an export's target gives, when it names one: a string, or the first string among its conditions. */
const targetPath = (target: unknown): O.Option<string> =>
  P.isString(target) ? O.some(target) : P.isObject(target) ? A.findFirst(R.values(target), P.isString) : O.none()

/** The name a pattern key gives a file its one `*` matches, ranked after an exact key's. */
const patternNamed = ({
  parts,
  file,
  key
}: {
  readonly parts: ReadonlyArray<string>
  readonly file: string
  readonly key: string
}): ReadonlyArray<readonly [number, string]> => {
  const [prefix = "", suffix = ""] = parts
  if (parts.length !== 2 || !Str.startsWith(prefix)(file) || !Str.endsWith(suffix)(file)) return []
  if (file.length <= prefix.length + suffix.length) return []
  const middle = Str.slice(prefix.length, file.length - suffix.length)(file)
  return Str.includes("*")(key) ? [[1, Str.replace("*", middle)(key)] as const] : []
}

/**
 * The name a consumer imports one file of a package by, when the package exports it: an exact key first, then a
 * pattern, the shortest name first, and only a name that resolves back to the same file.
 */
const exportedAs: {
  (file: string): (owner: Owner) => O.Option<string>
  (owner: Owner, file: string): O.Option<string>
} = dual(2, (owner: Owner, file: string): O.Option<string> => {
  const names = A.flatMap(R.toEntries(owner.exports), ([key, target]): ReadonlyArray<readonly [number, string]> => {
    if (key === "./package.json") return []
    return O.match(targetPath(target), {
      onNone: () => [],
      onSome: (written) => {
        const full = normalize(`${owner.dir}/${written}`)
        const parts = Str.split("*")(full)
        if (parts.length === 1) return full === file ? [[0, key] as const] : []
        return patternNamed({ parts, file, key })
      }
    })
  })
  const backToFile = (key: string) =>
    resolveExport({ exports: owner.exports, subpath: key }).pipe(
      O.flatMap(targetPath),
      O.exists((written) => normalize(`${owner.dir}/${written}`) === file)
    )
  return O.map(
    A.head(
      A.sort(
        A.filter(names, ([, key]) => backToFile(key)),
        (a: readonly [number, string], b: readonly [number, string]) =>
          a[0] !== b[0]
            ? a[0] < b[0]
              ? -1
              : 1
            : a[1].length !== b[1].length
              ? a[1].length < b[1].length
                ? -1
                : 1
              : 0
      )
    ),
    ([, key]) => (key === "." ? owner.name : `${owner.name}${Str.slice(1)(key)}`)
  )
})

/**
 * The name a consumer imports a package's file by, when the package exports it (IM-4).
 *
 * **Example** (Resolving the published name of a review atom)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { exportName } from "./importPathsCode.ts"
 *
 * const owner = { name: "@inventory/review", dir: "packages/review", exports: { "./*.atoms": "./src/*.atoms.ts" } }
 * exportName({ owner, file: "packages/review/src/Kept/Kept.atoms.ts" }) // => O.some("@inventory/review/Kept/Kept.atoms")
 * ```
 *
 * @category getters
 */
export const exportName = (input: { readonly owner: Owner; readonly file: string }): O.Option<string> =>
  exportedAs(input.owner, input.file)

/** The file a package's own name resolves to, through its `exports`. */
const fileOfName: {
  (specifier: string): (owner: Owner) => O.Option<string>
  (owner: Owner, specifier: string): O.Option<string>
} = dual(2, (owner: Owner, specifier: string): O.Option<string> =>
  resolveExport({ exports: owner.exports, subpath: `.${Str.slice(owner.name.length)(specifier)}` }).pipe(
    O.flatMap(targetPath),
    O.map((written) => normalize(`${owner.dir}/${written}`))
  )
)

const isOwnName: {
  (specifier: string): (owner: Owner) => boolean
  (owner: Owner, specifier: string): boolean
} = dual(
  2,
  (owner: Owner, specifier: string): boolean => specifier === owner.name || Str.startsWith(`${owner.name}/`)(specifier)
)

type PathFault = O.Option<readonly [ImportFault, string]>

/** IM-4: a package's test into its own src, at a file the package exports, by the name it exports it under. */
const testFault: {
  (layout: Layout, owner: Owner, specifier: string): (file: string) => PathFault
  (file: string, layout: Layout, owner: Owner, specifier: string): PathFault
} = dual(4, (file: string, layout: Layout, owner: Owner, specifier: string): PathFault =>
  Str.startsWith(`${owner.dir}/test/`)(file) && isRelative(specifier)
    ? fileOf(specifier, layout, file).pipe(
        O.filter(Str.startsWith(`${owner.dir}/src/`)),
        O.flatMap((target) =>
          O.map(
            exportedAs(owner, target),
            (name) => [ImportFault.cases.TestRelative.make({ source: specifier, write: name }), name] as const
          )
        )
      )
    : O.none()
)

/** IM-5: a package's src by the package's own name, outside the shadcn components' aliased folders. */
const ownNameFault: {
  (owner: Owner, file: string, specifier: string): (layout: Layout) => PathFault
  (layout: Layout, owner: Owner, file: string, specifier: string): PathFault
} = dual(4, (layout: Layout, owner: Owner, file: string, specifier: string): PathFault => {
  if (!Str.startsWith(`${owner.dir}/src/`)(file) || !isOwnName(owner, specifier)) return O.none()
  if (A.some(layout.aliased, (folder) => Str.startsWith(folder)(file))) return O.none()
  const write = fileOfName(owner, specifier).pipe(
    O.map((target) => relativeTo(dirOf(file), target)),
    O.getOrElse(() => "")
  )
  return O.some([ImportFault.cases.OwnName.make({ source: specifier, write }), write] as const)
})

/** The file an import of the app's web code reaches inside that code, by `@/` or by a relative path. */
const webTarget: {
  (file: string, specifier: string): (layout: Layout) => O.Option<string>
  (layout: Layout, file: string, specifier: string): O.Option<string>
} = dual(3, (layout: Layout, file: string, specifier: string): O.Option<string> =>
  O.filter(
    Str.startsWith("@/")(specifier)
      ? fileOf(`./${Str.slice(2)(specifier)}`, layout, `${layout.web}/x`)
      : isRelative(specifier)
        ? fileOf(specifier, layout, file)
        : O.none(),
    Str.startsWith(`${layout.web}/`)
  )
)

/** What IM-8 writes for an import of `found`: `./` with the extension beside, else `@/` without it. */
const webWrite: {
  (file: string, specifier: string, found: string): (layout: Layout) => string
  (layout: Layout, file: string, specifier: string, found: string): string
} = dual(4, (layout: Layout, file: string, specifier: string, found: string): string => {
  if (dirOf(found) === dirOf(file)) return `./${Str.slice(dirOf(found).length + 1)(found)}`
  const leaves = Str.startsWith("../")(specifier) || Str.startsWith("@/")(specifier)
  return leaves ? `@/${Str.replace(/\.(m?ts|tsx)$/, "")(Str.slice(layout.web.length + 1)(found))}` : specifier
})

/** IM-8: the app's web code, `@/` without the extension when an import leaves its folder, `./` with it beside. */
const appFault: {
  (file: string, specifier: string): (layout: Layout) => PathFault
  (layout: Layout, file: string, specifier: string): PathFault
} = dual(3, (layout: Layout, file: string, specifier: string): PathFault => {
  if (!Str.startsWith(`${layout.web}/`)(file)) return O.none()
  return O.flatMap(webTarget(layout, file, specifier), (found): PathFault => {
    const write = webWrite(layout, file, specifier, found)
    return write === specifier
      ? O.none()
      : O.some([ImportFault.cases.AppPath.make({ source: specifier, write }), write] as const)
  })
})

/**
 * The specifier one import should name instead, by IM-4, IM-5 or IM-8, as a fault and its replacement. An app's files
 * are reached by their paths: what it exports is for other apps' tests and builds, so IM-4 and IM-5 read packages only.
 */
const pathFault: {
  (file: string, specifier: string): (layout: Layout) => PathFault
  (layout: Layout, file: string, specifier: string): PathFault
} = dual(3, (layout: Layout, file: string, specifier: string): PathFault =>
  O.match(ownerOf(file, layout), {
    onNone: () => O.none(),
    onSome: (owner) =>
      Str.startsWith("packages/")(owner.dir)
        ? O.orElse(testFault(file, layout, owner, specifier), () =>
            O.orElse(ownNameFault(layout, owner, file, specifier), () => appFault(layout, file, specifier))
          )
        : appFault(layout, file, specifier)
  })
)

/** The string node each import, re-export or `import(…)` of the file names its module by. */
const specifierNodes = (program: Node): ReadonlyArray<Node> =>
  A.fromIterable(
    Iterable.filterMap(
      walkEntries(program),
      Filter.fromPredicateOption(({ node }) =>
        typeIs(node, ["ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression"])
          ? O.filter(
              child(node, "source"),
              (source) => source.type === syntaxNodeTypes.Literal && P.isString(source["value"])
            )
          : O.none()
      )
    )
  )

const valueOf = (literal: Node): string => (P.isString(literal["value"]) ? literal["value"] : "")

const reactLine: {
  (source: string, type: boolean): (name: string) => string
  (name: string, source: string, type: boolean): string
} = dual(
  3,
  (name: string, source: string, type: boolean): string => `import ${type ? "type " : ""}* as ${name} from "${source}"`
)

/** The React imports of a file that are not whole under the module's name. */
const reactFaults = (program: Node): ReadonlyArray<Hit> =>
  A.flatMap(nodes(program["body"]), (node): ReadonlyArray<Hit> => {
    if (node.type !== "ImportDeclaration") return []
    const source = O.getOrElse(sourceOf(node), () => "")
    const name = reactNames[source]
    if (name === undefined) return []
    const specifiers = specifiersOf(node)
    const type = A.every(specifiers, (specifier) => specifier.type)
    const write = reactLine(name, source, type)
    return A.flatMap(specifiers, (specifier): ReadonlyArray<Hit> => {
      if (BoundName.guards.Namespace(specifier)) {
        return specifier.local === name
          ? []
          : [
              {
                offset: node.start,
                inComment: false,
                fault: ImportFault.cases.Alias.make({ source, local: specifier.local, write, others: [] })
              }
            ]
      }
      const picked = A.filter(
        specifiers,
        (one): one is BoundName.Default | BoundName.Named => !BoundName.guards.Namespace(one)
      )
      return A.isReadonlyArrayNonEmpty(picked) && O.contains(A.head(picked), specifier)
        ? [
            {
              offset: node.start,
              inComment: false,
              fault: ImportFault.cases.ReactNamed.make({
                imported: A.map(picked, (one) => (BoundName.guards.Default(one) ? "default" : one.imported)),
                source,
                write,
                name
              })
            }
          ]
        : []
    })
  })

/**
 * What is wrong with the paths and the React imports of one file (`file` from the root).
 *
 * **Example** (Detecting a named React import in a test file)
 *
 * ```ts
 * import * as A from "effect/Array"
import * as HashSet from "effect/HashSet"
 * import { judgePaths } from "./importPathsCode.ts"
 *
 * const layout = { packages: [], files: HashSet.empty<string>(), web: "apps/sample/src/web", aliased: [] }
 * const source = 'import { Fragment } from "react"'
 * const hits = judgePaths(layout)("packages/review/test/Kept.test.ts", source)
 * A.map(hits, (hit) => hit.fault._tag) // => ["ReactNamed"]
 * ```
 *
 * @category converting
 */
export const judgePaths =
  (layout: Layout) =>
  (file: string, source: string): ReadonlyArray<Hit> => {
    const parsed = parse(file, source)
    if (O.isNone(parsed.program)) return []
    const program = parsed.program.value
    const paths = A.flatMap(specifierNodes(program), (literal): ReadonlyArray<Hit> =>
      O.match(pathFault(layout, file, valueOf(literal)), {
        onNone: () => [],
        onSome: ([fault]) => [{ offset: literal.start, inComment: false, fault }]
      })
    )
    return A.appendAll(paths, reactFaults(program))
  }

interface Edit {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

/**
 * What one identifier is to the React repair: a module's name bound by something other than its own imports
 * (`Clash`), a picked name declared again (`Shadowed`), a use to write through the module (`Reference`), or none.
 */
type Seen = "Clash" | "Shadowed" | "Reference" | "None"

/** A picked name met under a parent: its own name in a property is none, a declaration of it is shadowed. */
const renamedAs: {
  (above: Node): (node: Node) => Seen
  (node: Node, above: Node): Seen
} = dual(2, (node: Node, above: Node): Seen => {
  if (isName(node, above)) return "None"
  return declares(node, above) || above.type === "ExportSpecifier" ? "Shadowed" : "Reference"
})

/** A name an import binds: a clash when it is a module's name and the import is not one the repair rewrites. */
const importedAs: {
  (
    name: string,
    specifier: Node
  ): (scope: { readonly declarations: ReadonlyArray<Node>; readonly used: ReadonlyArray<string> }) => Seen
  (
    scope: { readonly declarations: ReadonlyArray<Node>; readonly used: ReadonlyArray<string> },
    name: string,
    specifier: Node
  ): Seen
} = dual(
  3,
  (
    scope: { readonly declarations: ReadonlyArray<Node>; readonly used: ReadonlyArray<string> },
    name: string,
    specifier: Node
  ): Seen =>
    A.contains(scope.used, name) &&
    !A.some(scope.declarations, (one) => A.contains(nodes(one["specifiers"]), specifier))
      ? "Clash"
      : "None"
)

const seenAs: {
  (
    scope: {
      readonly declarations: ReadonlyArray<Node>
      readonly used: ReadonlyArray<string>
      readonly renames: Readonly<Record<string, string>>
    },
    above: Node | undefined
  ): (node: Node) => Seen
  (
    node: Node,
    scope: {
      readonly declarations: ReadonlyArray<Node>
      readonly used: ReadonlyArray<string>
      readonly renames: Readonly<Record<string, string>>
    },
    above: Node | undefined
  ): Seen
} = dual(
  3,
  (
    node: Node,
    scope: {
      readonly declarations: ReadonlyArray<Node>
      readonly used: ReadonlyArray<string>
      readonly renames: Readonly<Record<string, string>>
    },
    above: Node | undefined
  ): Seen => {
    const name = nameOf(node)
    if (above === undefined) return R.has(scope.renames, name) ? "Reference" : "None"
    if (typeIs(above, ["ImportSpecifier", "ImportDefaultSpecifier", "ImportNamespaceSpecifier"])) {
      return importedAs(scope, name, above)
    }
    if (A.contains(scope.used, name) && declares(node, above)) return "Clash"
    return R.has(scope.renames, name) ? renamedAs(node, above) : "None"
  }
)

/** Each React import made whole, and each name it brought written through the module's name. */
const reactEdits: {
  (source: string): (program: Node) => { readonly edits: ReadonlyArray<Edit>; readonly left: ReadonlyArray<RepairLeft> }
  (program: Node, source: string): { readonly edits: ReadonlyArray<Edit>; readonly left: ReadonlyArray<RepairLeft> }
} = dual(
  2,
  (
    program: Node,
    source: string
  ): { readonly edits: ReadonlyArray<Edit>; readonly left: ReadonlyArray<RepairLeft> } => {
    const declarations = A.filter(
      nodes(program["body"]),
      (node) => node.type === "ImportDeclaration" && O.exists(sourceOf(node), (from) => R.has(reactNames, from))
    )
    const wrong = A.filter(declarations, (declaration) => {
      const from = O.getOrElse(sourceOf(declaration), () => "")
      return A.some(
        specifiersOf(declaration),
        (specifier) => !BoundName.guards.Namespace(specifier) || specifier.local !== reactNames[from]
      )
    })
    if (A.isReadonlyArrayEmpty(wrong)) return { edits: [], left: [] }
    // A comment inside an import (an exception to a lint, with its reason) has no place to go: a person moves it.
    const commented = A.some(wrong, (declaration) =>
      /\/\/|\/\*/.test(Str.replace(/"[^"]*"/g, "")(Str.slice(declaration.start, declaration.end)(source)))
    )
    if (commented) return { edits: [], left: [RepairLeft.cases.Commented.make({})] }
    // What every name a React import binds becomes.
    const renames = R.fromEntries(
      A.flatMap(wrong, (declaration) => {
        const from = O.getOrElse(sourceOf(declaration), () => "")
        const name = reactNames[from] ?? ""
        return A.flatMap(specifiersOf(declaration), (specifier) =>
          BoundName.guards.Named(specifier)
            ? [[specifier.local, `${name}.${specifier.imported}`] as const]
            : specifier.local !== name
              ? [[specifier.local, name] as const]
              : []
        )
      })
    )
    // A module's name must be free: bound by nothing but its own imports.
    const used = A.dedupe(A.map(wrong, (declaration) => reactNames[O.getOrElse(sourceOf(declaration), () => "")] ?? ""))
    const seen = A.fromIterable(
      Iterable.filterMap(
        walkEntries(program),
        Filter.fromPredicateOption(({ node, parent }) =>
          typeIs(node, ["Identifier", "JSXIdentifier"])
            ? O.some({ node, parent, as: seenAs(node, { declarations, used, renames }, O.getOrUndefined(parent)) })
            : O.none()
        )
      )
    )
    const clash = A.some(seen, (one) => one.as === "Clash")
    const shadowed = A.map(
      A.filter(seen, (one) => one.as === "Shadowed"),
      (one) => nameOf(one.node)
    )
    const references = A.filter(seen, (one) => one.as === "Reference")
    if (clash) return { edits: [], left: [RepairLeft.cases.SharedName.make({})] }
    if (A.isReadonlyArrayNonEmpty(shadowed)) {
      return {
        edits: [],
        left: A.map(A.dedupe(shadowed), (name) =>
          RepairLeft.cases.DeclaredAgain.make({ name, to: renames[name] ?? name })
        )
      }
    }
    // One whole import per module, where its first import was, a type import only when every import of it is one.
    const bySource = A.dedupe(A.map(declarations, (declaration) => O.getOrElse(sourceOf(declaration), () => "")))
    const importEdits = A.flatMap(bySource, (from): ReadonlyArray<Edit> => {
      const all = A.filter(declarations, (declaration) => O.contains(sourceOf(declaration), from))
      if (!A.some(all, (declaration) => A.contains(wrong, declaration))) return []
      const type = A.every(all, (declaration) => A.every(specifiersOf(declaration), (specifier) => specifier.type))
      return A.map(all, (declaration, index): Edit => {
        if (index === 0) {
          const original = Str.slice(declaration.start, declaration.end)(source)
          const semicolon = Str.endsWith(";")(Str.trimEnd(original)) ? ";" : ""
          return {
            start: declaration.start,
            end: declaration.end,
            replacement: reactLine(reactNames[from] ?? "", from, type) + semicolon
          }
        }
        const end = source[declaration.end] === "\n" ? declaration.end + 1 : declaration.end
        return { start: declaration.start, end, replacement: "" }
      })
    })
    // A shorthand property's key and value are one identifier in the text, met twice.
    const referenceEdits = A.map(
      A.dedupeWith(references, (a, b) => a.node.start === b.node.start),
      ({ node, parent }): Edit => {
        const name = nameOf(node)
        const next = renames[name] ?? name
        const shorthand = O.exists(
          parent,
          (above) => above.type === syntaxNodeTypes.Property && above["shorthand"] === true
        )
        return { start: node.start, end: node.end, replacement: shorthand ? `${name}: ${next}` : next }
      }
    )
    return { edits: A.appendAll(importEdits, referenceEdits), left: [] }
  }
)

/**
 * One file written the house way: each path IM-4, IM-5 or IM-8 refuses replaced by the one it gives, and each React
 * import made whole with the names it brought written through the module. Returns the new text, and what it left.
 *
 * @category converting
 */
export const repairPaths =
  (layout: Layout) =>
  (file: string, source: string): { readonly text: string; readonly left: ReadonlyArray<RepairLeft> } => {
    const parsed = parse(file, source)
    if (O.isNone(parsed.program)) return { text: source, left: [] }
    const program = parsed.program.value
    const pathEdits = A.flatMap(specifierNodes(program), (literal): ReadonlyArray<Edit> =>
      O.match(pathFault(layout, file, valueOf(literal)), {
        onNone: () => [],
        onSome: ([, write]) => {
          if (Str.isEmpty(write)) return []
          const quote = source[literal.start] ?? '"'
          return [{ start: literal.start, end: literal.end, replacement: `${quote}${write}${quote}` }]
        }
      })
    )
    const react = reactEdits(program, source)
    return O.match(editedText(source, A.appendAll(pathEdits, react.edits)), {
      onNone: () => ({ text: source, left: [RepairLeft.cases.Overlap.make({})] }),
      onSome: (text) => ({ text, left: react.left })
    })
  }

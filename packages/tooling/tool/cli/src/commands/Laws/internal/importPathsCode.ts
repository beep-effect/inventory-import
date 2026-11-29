/**
 * Which path reaches which file, and how React is imported (`docs/standards/imports.md`, IM-4, IM-5, IM-7 and IM-8),
 * read from one file's syntax tree: what is wrong, and the file written the house way.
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
import * as HashSet from "effect/HashSet"
import * as Order from "effect/Order"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"
import { ImportFault, RepairLeft } from "../EffectImports.schema.ts"
import { resolveExport } from "../Boundaries.check.ts"
import {
  childOf as child,
  isDeclaration as declares,
  isPropertyName as isName,
  nameOf,
  nodes,
  parseFile as parse,
  sourceOf,
  specifiersOf,
  typeIs,
  walkTree as walk
} from "./effectImportsCode.ts"
import type { Node } from "./effectImportsCode.ts"
import type { Hit } from "./effectImportsJudge.ts"

/** One workspace package: its name, its folder from the root, and its `exports`. */
export interface Owner {
  readonly name: string
  readonly dir: string
  readonly exports: Readonly<Record<string, unknown>>
}

/** What the rules read besides the file: the packages, the files there are, and the app's web code. */
export interface Layout {
  readonly packages: ReadonlyArray<Owner>
  readonly files: HashSet.HashSet<string>
  /** The folder `@/` names, from the root (`apps/inventory/src/web`). */
  readonly web: string
  /** Folders whose files keep the aliases their generator writes (the shadcn components), each ending in `/`. */
  readonly aliased: ReadonlyArray<string>
}

/** The name each React module is imported under. */
export const reactNames: Readonly<Record<string, string>> = {
  react: "React",
  "react-dom": "ReactDOM",
  "react-dom/client": "ReactDOMClient",
  "react-dom/server": "ReactDOMServer",
  "react-dom/static": "ReactDOMStatic"
}

const codeEndings = [".ts", ".tsx", ".mts", ".js", ".jsx", ".mjs"] as const

/** `a/b/../c/./d` as `a/c/d`. */
export const normalize = (path: string): string =>
  A.join(
    A.reduce(Str.split("/")(path), A.empty<string>(), (so, part) =>
      part === "." || Str.isEmpty(part) ? so : part === ".." ? A.dropRight(so, 1) : A.append(so, part)
    ),
    "/"
  )

const dirOf = (file: string): string => {
  const at = Str.lastIndexOf("/")(file)
  return O.isSome(at) ? Str.slice(0, at.value)(file) : ""
}

const isRelative = (specifier: string): boolean =>
  specifier === "." || Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

/** The path from folder `from` to `to`, starting `./` or `../`. */
const relativeTo = (from: string, to: string): string => {
  const a = A.filter(Str.split("/")(from), Str.isNonEmpty)
  const b = Str.split("/")(to)
  const shared = A.takeWhile(A.zip(a, A.dropRight(b, 1)), ([x, y]) => x === y).length
  const climbs = A.map(A.drop(a, shared), () => "..")
  const rest = A.join(A.appendAll(climbs, A.drop(b, shared)), "/")
  return A.isReadonlyArrayEmpty(climbs) ? `./${rest}` : rest
}

/** The file a relative specifier names, from the files there are: as written, then with a code ending or an index. */
const fileOf = (layout: Layout, from: string, specifier: string): O.Option<string> => {
  const joined = normalize(`${dirOf(from)}/${Str.replace(/\?.*$/, "")(specifier)}`)
  const stem = Str.replace(/\.(m?js|jsx)$/, "")(joined)
  const candidates = A.flatten([
    [joined],
    A.map(codeEndings, (ending) => `${stem}${ending}`),
    A.map(codeEndings, (ending) => `${joined}/index${ending}`)
  ])
  return A.findFirst(candidates, (candidate) => HashSet.has(layout.files, candidate))
}

/** The package a file belongs to: the deepest whose folder holds it. */
const ownerOf = (layout: Layout, file: string): O.Option<Owner> =>
  A.head(
    A.sort(
      A.filter(layout.packages, (owner) => Str.startsWith(`${owner.dir}/`)(file)),
      (a: Owner, b: Owner) => (a.dir.length > b.dir.length ? -1 : a.dir.length < b.dir.length ? 1 : 0)
    )
  )

/** The path an export's target gives, when it names one: a string, or the first string among its conditions. */
const targetPath = (target: unknown): O.Option<string> =>
  P.isString(target) ? O.some(target) : P.isObject(target) ? A.findFirst(R.values(target), P.isString) : O.none()

/**
 * The name a consumer imports one file of a package by, when the package exports it: an exact key first, then a
 * pattern, the shortest name first, and only a name that resolves back to the same file.
 */
const exportedAs = (owner: Owner, file: string): O.Option<string> => {
  const names = A.flatMap(R.toEntries(owner.exports), ([key, target]): ReadonlyArray<readonly [number, string]> => {
    if (key === "./package.json") return []
    return O.match(targetPath(target), {
      onNone: () => [],
      onSome: (written) => {
        const full = normalize(`${owner.dir}/${written}`)
        const parts = Str.split("*")(full)
        if (parts.length === 1) return full === file ? [[0, key] as const] : []
        const [prefix = "", suffix = ""] = parts
        if (parts.length !== 2 || !Str.startsWith(prefix)(file) || !Str.endsWith(suffix)(file)) return []
        if (file.length <= prefix.length + suffix.length) return []
        const middle = Str.slice(prefix.length, file.length - suffix.length)(file)
        return Str.includes("*")(key) ? [[1, Str.replace("*", middle)(key)] as const] : []
      }
    })
  })
  const backToFile = (key: string) =>
    O.exists(
      O.flatMap(resolveExport({ exports: owner.exports, subpath: key }), targetPath),
      (written) => normalize(`${owner.dir}/${written}`) === file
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
}

/**
 * The name a consumer imports a package's file by, when the package exports it (IM-4).
 *
 * @example exportName({ owner, file: "packages/review/src/Kept.atoms.ts" }) // O.some("@inventory/review/Kept")
 */
export const exportName = (input: { readonly owner: Owner; readonly file: string }): O.Option<string> =>
  exportedAs(input.owner, input.file)

/** The file a package's own name resolves to, through its `exports`. */
const fileOfName = (owner: Owner, specifier: string): O.Option<string> =>
  O.map(
    O.flatMap(
      resolveExport({ exports: owner.exports, subpath: `.${Str.slice(owner.name.length)(specifier)}` }),
      targetPath
    ),
    (written) => normalize(`${owner.dir}/${written}`)
  )

const isOwnName = (owner: Owner, specifier: string): boolean =>
  specifier === owner.name || Str.startsWith(`${owner.name}/`)(specifier)

/** The specifier one import should name instead, by IM-4, IM-5 or IM-8, as a fault and its replacement. */
const pathFault = (layout: Layout, file: string, specifier: string): O.Option<readonly [ImportFault, string]> => {
  const owner = ownerOf(layout, file)
  if (O.isNone(owner)) return O.none()
  const { dir } = owner.value
  // An app's files are reached by their paths: what it exports is for other apps' tests and builds (IM-4, IM-5).
  const aPackage = Str.startsWith("packages/")(dir)
  // IM-4: a test into its package's src, at a file the package exports.
  if (aPackage && Str.startsWith(`${dir}/test/`)(file) && isRelative(specifier)) {
    return O.flatMap(O.filter(fileOf(layout, file, specifier), Str.startsWith(`${dir}/src/`)), (target) =>
      O.map(
        exportedAs(owner.value, target),
        (name) => [ImportFault.cases.TestRelative.make({ source: specifier, write: name }), name] as const
      )
    )
  }
  // IM-5: the package's src by its own name.
  if (
    aPackage &&
    Str.startsWith(`${dir}/src/`)(file) &&
    isOwnName(owner.value, specifier) &&
    !A.some(layout.aliased, (folder) => Str.startsWith(folder)(file))
  ) {
    const write = O.getOrElse(
      O.map(fileOfName(owner.value, specifier), (target) => relativeTo(dirOf(file), target)),
      () => ""
    )
    return O.some([ImportFault.cases.OwnName.make({ source: specifier, write }), write] as const)
  }
  // IM-8: the app's web code.
  if (Str.startsWith(`${layout.web}/`)(file)) {
    const target = Str.startsWith("@/")(specifier)
      ? fileOf(layout, `${layout.web}/x`, `./${Str.slice(2)(specifier)}`)
      : isRelative(specifier)
        ? fileOf(layout, file, specifier)
        : O.none()
    return O.flatMap(
      O.filter(target, Str.startsWith(`${layout.web}/`)),
      (found): O.Option<readonly [ImportFault, string]> => {
        const write =
          dirOf(found) === dirOf(file)
            ? `./${Str.slice(dirOf(found).length + 1)(found)}`
            : Str.startsWith("../")(specifier) || Str.startsWith("@/")(specifier)
              ? `@/${Str.replace(/\.(m?ts|tsx)$/, "")(Str.slice(layout.web.length + 1)(found))}`
              : specifier
        return write === specifier
          ? O.none()
          : O.some([ImportFault.cases.AppPath.make({ source: specifier, write }), write] as const)
      }
    )
  }
  return O.none()
}

/** The string node each import, re-export or `import(…)` of the file names its module by. */
const specifierNodes = (program: Node): ReadonlyArray<Node> => {
  let found: ReadonlyArray<Node> = []
  walk(program, O.none(), (node) => {
    if (!typeIs(node, "ImportDeclaration", "ExportNamedDeclaration", "ExportAllDeclaration", "ImportExpression")) return
    const literal = O.filter(
      child(node, "source"),
      (source) => source.type === "Literal" && P.isString(source["value"])
    )
    if (O.isSome(literal)) found = A.append(found, literal.value)
  })
  return found
}

const valueOf = (literal: Node): string => (P.isString(literal["value"]) ? literal["value"] : "")

const reactLine = (name: string, source: string, type: boolean): string =>
  `import ${type ? "type " : ""}* as ${name} from "${source}"`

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
      if (specifier.kind === "namespace") {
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
      return O.contains(
        A.findFirst(specifiers, (one) => one.kind !== "namespace"),
        specifier
      )
        ? [
            {
              offset: node.start,
              inComment: false,
              fault: ImportFault.cases.ReactNamed.make({
                imported: A.map(
                  A.filter(specifiers, (one) => one.kind !== "namespace"),
                  (one) => (one.kind === "default" ? "default" : one.imported)
                ),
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
 * @example judgePaths(layout)("packages/review/test/Kept.test.ts", source) // the test-relative and React faults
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

const latestFirst = Order.mapInput(Order.flip(Order.Number), (edit: { readonly start: number }) => edit.start)

interface Edit {
  readonly start: number
  readonly end: number
  readonly replacement: string
}

/** Each React import made whole, and each name it brought written through the module's name. */
const reactEdits = (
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
      (specifier) => specifier.kind !== "namespace" || specifier.local !== reactNames[from]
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
        specifier.kind === "named"
          ? [[specifier.local, `${name}.${specifier.imported}`] as const]
          : specifier.local !== name
            ? [[specifier.local, name] as const]
            : []
      )
    })
  )
  // A module's name must be free: bound by nothing but its own imports.
  const used = A.dedupe(A.map(wrong, (declaration) => reactNames[O.getOrElse(sourceOf(declaration), () => "")] ?? ""))
  let clash = false
  let shadowed: ReadonlyArray<string> = []
  let references: ReadonlyArray<{ readonly node: Node; readonly parent: O.Option<Node> }> = []
  walk(program, O.none(), (node, parent) => {
    const above = O.getOrUndefined(parent)
    if (!typeIs(node, "Identifier", "JSXIdentifier")) return
    if (above !== undefined && typeIs(above, "ImportSpecifier", "ImportDefaultSpecifier", "ImportNamespaceSpecifier")) {
      const declaration = A.findFirst(declarations, (one) => A.contains(nodes(one["specifiers"]), above))
      if (A.contains(used, nameOf(node)) && O.isNone(declaration)) clash = true
      return
    }
    if (above !== undefined && A.contains(used, nameOf(node)) && declares(node, above)) clash = true
    if (!R.has(renames, nameOf(node))) return
    if (above !== undefined && isName(node, above)) return
    if (above !== undefined && (declares(node, above) || above.type === "ExportSpecifier")) {
      shadowed = A.append(shadowed, nameOf(node))
    } else references = A.append(references, { node, parent })
  })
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
      const shorthand = O.exists(parent, (above) => above.type === "Property" && above["shorthand"] === true)
      return { start: node.start, end: node.end, replacement: shorthand ? `${name}: ${next}` : next }
    }
  )
  return { edits: A.appendAll(importEdits, referenceEdits), left: [] }
}

/**
 * One file written the house way: each path IM-4, IM-5 or IM-8 refuses replaced by the one it gives, and each React
 * import made whole with the names it brought written through the module. Returns the new text, and what it left.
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
    const sorted = A.sort(A.appendAll(pathEdits, react.edits), latestFirst)
    const overlapping = A.some(sorted, (edit, index) => {
      const before = sorted[index - 1]
      return index > 0 && before !== undefined && edit.end > before.start
    })
    if (overlapping) return { text: source, left: [RepairLeft.cases.Overlap.make({})] }
    const text = A.reduce(
      sorted,
      source,
      (so, edit) => Str.slice(0, edit.start)(so) + edit.replacement + Str.slice(edit.end)(so)
    )
    return { text, left: react.left }
  }

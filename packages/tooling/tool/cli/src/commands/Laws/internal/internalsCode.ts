/**
 * The judging half of `laws internals`: one workspace as it was read (its `exports`, its files and what each
 * imports), and every place in it that breaks a rule of docs/standards/internals.md. Nothing here reads a file, so
 * a test gives it a workspace written out.
 *
 * An export key is resolved as Node resolves it: an exact key first, then the pattern key with the longest text
 * before its `*`, whose `*` matches across `/`; a `null` target opens nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import type { FileClass, InternalsRule } from "../Internals.schema.ts"
import { Break } from "../Internals.schema.ts"
import type { Layer } from "../Kinds.schema.ts"
import { normalize } from "./importPathsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, children, isNode, nameOf, nodes, specifierName, stringValueOf } from "./tryCode.ts"

/** One import or re-export of a file, as written. */
export interface Link {
  readonly specifier: string
  readonly line: number
  /** `export … from`: the file passes the module's names on. */
  readonly reexport: boolean
  /** `export * from`. */
  readonly all: boolean
  /** The whole statement is `import type` or `export type`: nothing is loaded. */
  readonly typeOnly: boolean
  /** The names it takes as types, as written: `A`, `* as B`. */
  readonly typeNames: ReadonlyArray<string>
}

/** One file under a workspace's `src/` or `test/`. */
export interface FileRead {
  /** From the root. */
  readonly path: string
  /** From the workspace's folder: `src/internal/x.ts`. */
  readonly within: string
  readonly is: FileClass
  readonly code: boolean
  readonly vendored: boolean
  readonly links: ReadonlyArray<Link>
}

/** One workspace as the law read it. */
export interface PackageRead {
  /** Its folder, from the root. */
  readonly dir: string
  readonly name: O.Option<string>
  /** Its `exports`; none when its `package.json` has no such field. */
  readonly exports: O.Option<Readonly<Record<string, unknown>>>
  /** The text of its `package.json`, for the line of a key. */
  readonly manifest: string
  readonly layer: O.Option<Layer>
  /** A UI package, where private means "not in `exports`". */
  readonly ui: boolean
  /** A package vendored whole: it has a `vendor.json`. */
  readonly vendored: boolean
  /** The exact keys whose target is no file. */
  readonly missing: ReadonlyArray<string>
  readonly files: ReadonlyArray<FileRead>
}

/** A workspace's name and exports, for an import that names it. */
export interface Offered {
  readonly name: string
  readonly exports: O.Option<Readonly<Record<string, unknown>>>
}

const isPattern = (key: string): boolean => Str.includes("*")(key)

const isRelative = (specifier: string): boolean => Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

const withoutQuery = (specifier: string): string => Str.replace(/\?.*$/, "")(specifier)

const segmentsOf = (path: string): ReadonlyArray<string> => Str.split("/")(path)

const dirOf = (path: string): string => A.join(A.dropRight(segmentsOf(path), 1), "/")

const baseOf = (path: string): string => O.getOrElse(A.last(segmentsOf(path)), () => "")

/** The first part of a file's name: `Thing` of `Thing.schema.ts`. */
const stemOf = (path: string): string => O.getOrElse(A.head(Str.split(".")(baseOf(path))), () => "")

/**
 * Whether a path from a workspace's folder is under an `internal/` folder of its `src/`.
 *
 * @example isInternalPath("src/Review/internal/rows.ts") // true
 */
export const isInternalPath = (within: string): boolean =>
  Str.startsWith("src/")(within) && A.contains(A.dropRight(segmentsOf(within), 1), "internal")

/** The `internal/` folder a file is under, from the workspace's folder: `src/Review/internal`. */
const internalFolderOf = (within: string): string => {
  const parts = segmentsOf(within)
  const at = O.getOrElse(
    A.findFirstIndex(parts, (part) => part === "internal"),
    () => 0
  )
  return A.join(A.take(parts, at + 1), "/")
}

/**
 * What a pattern's `*` stands for in a text, when the pattern fits it. The `*` takes at least one character and may
 * take a `/`.
 *
 * @example captureOf({ pattern: "./*.value", text: "./Review/Row.value" }) // O.some("Review/Row")
 */
export const captureOf = (input: { readonly pattern: string; readonly text: string }): O.Option<string> =>
  O.flatMap(Str.indexOf("*")(input.pattern), (at) => {
    const head = Str.slice(0, at)(input.pattern)
    const tail = Str.slice(at + 1)(input.pattern)
    return input.text.length > head.length + tail.length &&
      Str.startsWith(head)(input.text) &&
      Str.endsWith(tail)(input.text)
      ? O.some(Str.slice(head.length, input.text.length - tail.length)(input.text))
      : O.none()
  })

/**
 * The files a key's value names: the text itself, or every text under its conditions. `null` names none.
 *
 * @example targetsOf({ types: "./a.d.ts", default: "./a.js" }) // ["./a.d.ts", "./a.js"]
 */
export const targetsOf = (value: unknown): ReadonlyArray<string> =>
  P.isString(value)
    ? [value]
    : A.isArray(value)
      ? A.flatMap(value, targetsOf)
      : P.isObject(value)
        ? A.flatMap(R.toEntries(value), ([, inner]) => targetsOf(inner))
        : []

interface Fit {
  readonly key: string
  readonly value: unknown
  readonly taken: string
}

/** Node's order of pattern keys: the longest text before the `*` first, then the longest key. */
const bySpecificity: Order.Order<Fit> = Order.mapInput(
  Order.Number,
  (fit: Fit) => -(O.getOrElse(Str.indexOf("*")(fit.key), () => 0) * 10_000 + fit.key.length)
)

/**
 * The files a subpath of a package opens, as Node resolves `exports`; none when no key fits it or the key that fits
 * is `null`.
 *
 * @example openedBy({ exports: { "./*.value": "./src/*.value.ts", "./internal/*": null }, subpath: "./internal/a.value" }) // O.none()
 */
export const openedBy = (input: {
  readonly exports: Readonly<Record<string, unknown>>
  readonly subpath: string
}): O.Option<ReadonlyArray<string>> => {
  const exact = isPattern(input.subpath) ? O.none() : R.get(input.exports, input.subpath)
  if (O.isSome(exact)) return O.liftPredicate(targetsOf(exact.value), A.isReadonlyArrayNonEmpty)
  const fits = A.getSomes(
    A.map(R.toEntries(input.exports), ([key, value]) =>
      isPattern(key)
        ? O.map(captureOf({ pattern: key, text: input.subpath }), (taken): Fit => ({ key, value, taken }))
        : O.none()
    )
  )
  return O.flatMap(A.head(A.sort(fits, bySpecificity)), (fit) =>
    O.liftPredicate(
      A.map(targetsOf(fit.value), (target) => Str.replace("*", fit.taken)(target)),
      A.isReadonlyArrayNonEmpty
    )
  )
}

/** One way into a file: the key that opens it and the subpath an import would write. */
export interface Way {
  readonly key: string
  readonly subpath: string
}

/**
 * Every way `exports` opens a file of the package (a path from its folder), each resolved as Node would, so a key
 * a `null` entry overrules is no way in.
 *
 * @example waysInto({ exports: { "./*.value": "./src/*.value.ts" }, within: "src/internal/a.value.ts" }) // [{ key: "./*.value", subpath: "./internal/a.value" }]
 */
export const waysInto = (input: {
  readonly exports: Readonly<Record<string, unknown>>
  readonly within: string
}): ReadonlyArray<Way> => {
  const file = `./${input.within}`
  const candidates = A.flatMap(R.toEntries(input.exports), ([key, value]) =>
    A.getSomes(
      A.map(targetsOf(value), (target) =>
        isPattern(key)
          ? O.map(captureOf({ pattern: target, text: file }), (taken): Way => ({
              key,
              subpath: Str.replace("*", taken)(key)
            }))
          : target === file
            ? O.some<Way>({ key, subpath: key })
            : O.none()
      )
    )
  )
  return A.filter(candidates, (way) =>
    O.exists(openedBy({ exports: input.exports, subpath: way.subpath }), A.contains(file))
  )
}

/**
 * What the name of a file under `internal/` is, when it is not one camelCase word: PascalCase, or a name with a kind
 * ending. An index file is the barrel rule's.
 *
 * @example nameFormOf("src/internal/People.atoms.ts") // O.some("a kind ending (.atoms)")
 */
export const nameFormOf = (within: string): O.Option<string> => {
  const parts = Str.split(".")(baseOf(within))
  const stem = stemOf(within)
  if (stem === "index") return O.none()
  if (parts.length > 2) return O.some(`a kind ending (.${A.join(A.dropRight(A.drop(parts, 1), 1), ".")})`)
  if (/^[A-Z]/.test(stem)) return O.some("PascalCase")
  return /^[a-z][A-Za-z0-9]*$/.test(stem) ? O.none() : O.some("neither camelCase nor PascalCase")
}

/** Whether a statement or one of its names is marked `type`, as an import or as an export. */
const isTyped = (node: Node): boolean => node["importKind"] === "type" || node["exportKind"] === "type"

const linking = [
  "ImportDeclaration",
  "ExportNamedDeclaration",
  "ExportAllDeclaration",
  "ImportExpression",
  "TSImportType"
]

/** The names a statement takes, each with whether it is taken as a type. */
const namesOf = (node: Node): ReadonlyArray<{ readonly name: string; readonly typed: boolean }> => {
  const whole = isTyped(node)
  return A.map(nodes(node["specifiers"]), (specifier) => ({
    name:
      specifier.type === "ImportNamespaceSpecifier"
        ? `* as ${specifierName(child(specifier, "local"))}`
        : specifier.type === "ImportDefaultSpecifier"
          ? specifierName(child(specifier, "local"))
          : specifier.type === "ExportSpecifier"
            ? specifierName(child(specifier, "local"))
            : specifierName(child(specifier, "imported")),
    typed: whole || isTyped(specifier)
  }))
}

/**
 * Every import and re-export of a file with a written-out module name, in the order written, each with its line.
 *
 * @example readLinks({ file: "a.ts", source: 'export * from "./internal/b.ts"' }) // one link: reexport, all, line 1
 */
export const readLinks = (input: { readonly file: string; readonly source: string }): ReadonlyArray<Link> => {
  const { program } = parseSync(input.file, input.source)
  if (!isNode(program)) return []
  const lineAt = linesOf(input.source)
  const found: Array<Link> = []
  const walk = (node: Node): void => {
    if (A.contains(linking, node.type)) {
      const specifier = O.flatMap(child(node, "source"), stringValueOf)
      if (O.isSome(specifier)) {
        const names = namesOf(node)
        const exported =
          node.type === "ExportAllDeclaration" ? nameOf(O.getOrElse(child(node, "exported"), () => node)) : ""
        found.push({
          specifier: specifier.value,
          line: lineAt(node.start),
          reexport: node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration",
          all: node.type === "ExportAllDeclaration" && Str.isEmpty(exported),
          typeOnly: node.type === "TSImportType" || isTyped(node),
          typeNames: A.map(
            A.filter(names, (named) => named.typed),
            (named) => named.name
          )
        })
      }
    }
    for (const next of children(node)) walk(next)
  }
  walk(program)
  return found
}

/** The layers whose packages export by pattern key (docs/standards/internals.md, PS-4). */
const patternLayers: ReadonlyArray<Layer> = ["contract", "domain", "web", "client", "review"]

const keyLine = (input: { readonly manifest: string; readonly key: string }): number =>
  O.match(Str.indexOf(`"${input.key}"`)(input.manifest), {
    onNone: () => 1,
    onSome: (at) => linesOf(input.manifest)(at)
  })

/** Whether a key opens an index: `./index`, a folder's `/index`, or `.` on an index file. */
const isIndexKey = (input: { readonly key: string; readonly targets: ReadonlyArray<string> }): boolean =>
  input.key === "./index" || Str.endsWith("/index")(input.key)
    ? A.isReadonlyArrayNonEmpty(input.targets)
    : input.key === "." && A.some(input.targets, (target) => stemOf(target) === "index")

/** The breaks of the rules read from a workspace's `exports`. */
const keyBreaks = (pkg: PackageRead): ReadonlyArray<Break> => {
  const file = `${pkg.dir}/package.json`
  const at = (found: { readonly rule: InternalsRule; readonly key: string; readonly detail: string }): Break =>
    Break.make({
      rule: found.rule,
      dir: pkg.dir,
      file,
      line: keyLine({ manifest: pkg.manifest, key: found.key }),
      detail: found.detail,
      vendored: pkg.vendored
    })
  if (O.isNone(pkg.exports))
    return [
      Break.make({
        rule: "no-exports",
        dir: pkg.dir,
        file,
        line: 1,
        detail: "no exports field",
        vendored: pkg.vendored
      })
    ]
  const takesPatterns = pkg.ui || O.exists(pkg.layer, (layer) => A.contains(patternLayers, layer))
  return A.flatMap(R.toEntries(pkg.exports.value), ([key, value]) => {
    const targets = targetsOf(value)
    const inside = A.filter(targets, (target) => isInternalPath(Str.replace(/^\.\//, "")(target)))
    return A.flatten([
      A.map(inside, (target) => at({ rule: "exported-internal", key, detail: `${key} opens ${target}` })),
      isIndexKey({ key, targets })
        ? [at({ rule: "index-key", key, detail: `${key} opens ${A.join(targets, ", ")}` })]
        : [],
      A.contains(pkg.missing, key)
        ? [at({ rule: "dead-key", key, detail: `${key} names no file: ${A.join(targets, ", ")}` })]
        : [],
      isPattern(key) && A.isReadonlyArrayNonEmpty(targets) && !takesPatterns
        ? [at({ rule: "stray-wildcard", key, detail: `${key} is a pattern key, and no law reads this package's keys` })]
        : []
    ])
  })
}

/** The `internal/` folders of a workspace, each from its folder. */
const internalFolders = (pkg: PackageRead): ReadonlyArray<string> =>
  A.dedupe(
    A.map(
      A.filter(pkg.files, (file) => isInternalPath(file.within)),
      (file) => internalFolderOf(file.within)
    )
  )

/** The key that would close a folder to one pattern key, when the key's target can reach the folder. */
const denyKeyOf = (input: {
  readonly key: string
  readonly target: string
  readonly folder: string
}): O.Option<string> =>
  O.flatMap(Str.indexOf("*")(input.target), (at) => {
    const reach = Str.replace(/^\.\//, "")(Str.slice(0, at)(input.target))
    const before = O.getOrElse(
      O.map(Str.indexOf("*")(input.key), (star) => Str.slice(0, star)(input.key)),
      () => "./"
    )
    return Str.startsWith(reach)(input.folder)
      ? O.some(`${before}${Str.slice(reach.length)(input.folder)}/*`)
      : O.none()
  })

/** The breaks of the rules read from where a workspace's `internal/` folders are. */
const folderBreaks = (pkg: PackageRead): ReadonlyArray<Break> => {
  const exported = O.getOrElse(pkg.exports, (): Readonly<Record<string, unknown>> => ({}))
  return A.flatMap(internalFolders(pkg), (folder) => {
    const home = dirOf(folder)
    const module = baseOf(home)
    const beside = A.some(pkg.files, (file) => Str.startsWith(`${home}.`)(file.within))
    const within = A.some(pkg.files, (file) => Str.startsWith(`${home}/${module}.`)(file.within))
    const needed = A.dedupe(
      A.flatMap(R.toEntries(exported), ([key, value]) =>
        isPattern(key)
          ? A.getSomes(A.map(targetsOf(value), (target) => denyKeyOf({ key, target, folder })))
          : A.empty<string>()
      )
    )
    const open = A.filter(needed, (key) => !O.exists(R.get(exported, key), P.isNull))
    return A.flatten([
      folder === "src/internal"
        ? []
        : [
            Break.make({
              rule: "nested-internal",
              dir: pkg.dir,
              file: `${pkg.dir}/${folder}`,
              line: 1,
              detail: beside
                ? `beside its module's file, ${module}.*`
                : within
                  ? `its module is a folder: ${module}/${module}.*`
                  : `no file named for ${module} is beside it`,
              vendored: pkg.vendored
            })
          ],
      A.map(open, (key) =>
        Break.make({
          rule: "undenied-internal",
          dir: pkg.dir,
          file: `${pkg.dir}/package.json`,
          line: 1,
          detail: `a pattern key can reach ${folder}/: no "${key}": null`,
          vendored: pkg.vendored
        })
      )
    ])
  })
}

/** The file of a workspace a relative specifier names: as written, then with an ending, then its index. */
const fileNamed = (input: {
  readonly files: HashMap.HashMap<string, FileRead>
  readonly from: string
  readonly specifier: string
}): O.Option<FileRead> => {
  const joined = normalize(`${dirOf(input.from)}/${withoutQuery(input.specifier)}`)
  return A.head(
    A.getSomes(
      A.map([joined, `${joined}.ts`, `${joined}.tsx`, `${joined}/index.ts`, `${joined}/index.tsx`], (candidate) =>
        HashMap.get(input.files, candidate)
      )
    )
  )
}

/** The workspace an import names, and the subpath of it: none for a relative path or another package. */
const offeredBy = (input: {
  readonly offered: ReadonlyArray<Offered>
  readonly specifier: string
}): O.Option<{ readonly owner: Offered; readonly subpath: string }> => {
  const written = withoutQuery(input.specifier)
  return O.map(
    A.findFirst(input.offered, (owner) => written === owner.name || Str.startsWith(`${owner.name}/`)(written)),
    (owner) => ({ owner, subpath: `.${Str.slice(owner.name.length)(written)}` })
  )
}

/** The breaks of the rules read from one file. */
const fileBreaks = (input: {
  readonly pkg: PackageRead
  readonly file: FileRead
  readonly files: HashMap.HashMap<string, FileRead>
  readonly offered: ReadonlyArray<Offered>
}): ReadonlyArray<Break> => {
  const { pkg, file } = input
  const at = (found: { readonly rule: InternalsRule; readonly line: number; readonly detail: string }): Break =>
    Break.make({
      rule: found.rule,
      dir: pkg.dir,
      file: file.path,
      line: found.line,
      detail: found.detail,
      vendored: file.vendored || pkg.vendored
    })
  const source = Str.startsWith("src/")(file.within) && file.is !== "test"
  const inside = isInternalPath(file.within)
  const exported = pkg.exports
  const ways = O.match(exported, {
    onNone: () => A.empty<Way>(),
    onSome: (exports) => waysInto({ exports, within: file.within })
  })
  const targetOf = (link: Link): O.Option<string> =>
    isRelative(link.specifier) ? O.some(normalize(`${dirOf(file.within)}/${withoutQuery(link.specifier)}`)) : O.none()
  const intoInternal = (link: Link): boolean => O.exists(targetOf(link), isInternalPath)
  const comesBack = (link: Link): boolean =>
    O.exists(
      fileNamed({ files: input.files, from: file.within, specifier: link.specifier }),
      (other) =>
        !isInternalPath(other.within) &&
        A.some(
          other.links,
          (back) =>
            !back.typeOnly &&
            isRelative(back.specifier) &&
            O.exists(
              fileNamed({ files: input.files, from: other.within, specifier: back.specifier }),
              (named) => named.within === file.within
            )
        )
    )
  const ofFile = source
    ? A.flatten([
        stemOf(file.within) === "index" && file.code ? [at({ rule: "barrel", line: 1, detail: "an index file" })] : [],
        inside && file.code && file.is !== "generated"
          ? A.map(O.toArray(nameFormOf(file.within)), (form) => at({ rule: "internal-name", line: 1, detail: form }))
          : [],
        inside
          ? A.map(
              A.filter(ways, (way) => isPattern(way.key)),
              (way) => at({ rule: "reachable-internal", line: 1, detail: `${way.key} opens it as ${way.subpath}` })
            )
          : [],
        !inside &&
        file.code &&
        file.is !== "generated" &&
        O.isSome(exported) &&
        !pkg.ui &&
        !O.contains(pkg.layer, "app") &&
        A.isReadonlyArrayEmpty(ways)
          ? [at({ rule: "unexported-public", line: 1, detail: "outside internal/, and no key opens it" })]
          : []
      ])
    : []
  const ofLinks = A.flatMap(file.links, (link) =>
    A.flatten([
      source && link.all && stemOf(file.within) !== "index"
        ? [at({ rule: "barrel", line: link.line, detail: `export * from "${link.specifier}"` })]
        : [],
      source && !inside && link.reexport && intoInternal(link)
        ? [at({ rule: "reexported-internal", line: link.line, detail: `re-exports from "${link.specifier}"` })]
        : [],
      source && !inside && !link.reexport && intoInternal(link) && A.isReadonlyArrayNonEmpty(link.typeNames)
        ? [
            at({
              rule: "internal-type-import",
              line: link.line,
              detail: `the type ${A.join(link.typeNames, ", ")} from "${link.specifier}"`
            })
          ]
        : [],
      source && inside && !link.typeOnly && isRelative(link.specifier) && comesBack(link)
        ? [at({ rule: "internal-cycle", line: link.line, detail: `"${link.specifier}" imports this file back` })]
        : [],
      source && O.exists(pkg.name, (name) => link.specifier === name || Str.startsWith(`${name}/`)(link.specifier))
        ? [at({ rule: "self-import", line: link.line, detail: `"${link.specifier}"` })]
        : [],
      O.exists(offeredBy({ offered: input.offered, specifier: link.specifier }), ({ owner, subpath }) =>
        O.exists(owner.exports, (exports) => O.isNone(openedBy({ exports, subpath })))
      )
        ? [at({ rule: "unexported-import", line: link.line, detail: `"${link.specifier}" is not exported` })]
        : []
    ])
  )
  return A.appendAll(ofFile, ofLinks)
}

/**
 * Every place in one workspace that breaks a rule, in no order.
 *
 * @category rules
 */
export const judgePackage = (input: {
  readonly pkg: PackageRead
  readonly offered: ReadonlyArray<Offered>
}): ReadonlyArray<Break> => {
  const { pkg } = input
  const files = HashMap.fromIterable(A.map(pkg.files, (file) => [file.within, file] as const))
  const hasSource = A.some(pkg.files, (file) => file.code && Str.startsWith("src/")(file.within))
  const identity = "src/internal/identity.ts"
  return A.flatten([
    keyBreaks(pkg),
    folderBreaks(pkg),
    hasSource && !HashMap.has(files, identity)
      ? [
          Break.make({
            rule: "no-identity",
            dir: pkg.dir,
            file: `${pkg.dir}/${identity}`,
            line: 1,
            detail: "the file is not there",
            vendored: pkg.vendored
          })
        ]
      : [],
    A.flatMap(pkg.files, (file) => fileBreaks({ pkg, file, files, offered: input.offered }))
  ])
}

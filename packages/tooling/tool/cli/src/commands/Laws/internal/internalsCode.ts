/**
 * The judging half of `laws internals`: one workspace as it was read (its `exports`, its files and what each
 * imports), and every place in it that breaks a rule of the standard "Public surface and internals". Nothing here reads a file, so
 * a test gives it a workspace written out.
 *
 * **Details**
 *
 * A public signature is read as written (the standard "Public surface and internals", PS-7): what an exported declaration states,
 * and for a class what it extends. A type that is only inferred is not read.
 *
 * An export key is resolved as Node resolves it: an exact key first, then the pattern key with the longest text
 * before its `*`, whose `*` matches across `/`; a `null` target opens nothing.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { normalizedPath } from "../../../Specifier.schema.ts"
import type { InternalsRule } from "../Internals.schema.ts"
import { Break, FileClass } from "../Internals.schema.ts"
import type { Layer } from "../Kinds.schema.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, children, isNode, nameOf, nodes, specifierName, stringValueOf, syntaxNodeTypes } from "./tryCode.ts"

/**
 * One import or re-export of a file, as written.
 *
 * @category models
 */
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
  /** The names the file knows what it takes by: `B` of `* as B` and of `A as B`. */
  readonly locals: ReadonlyArray<string>
}

/**
 * One exported declaration of a file and the names its written signature refers to.
 *
 * @category models
 */
export interface Signature {
  readonly exported: string
  readonly line: number
  readonly names: ReadonlyArray<string>
}

/**
 * One file under a workspace's `src/` or `test/`.
 *
 * @category models
 */
export interface FileRead {
  /** From the root. */
  readonly path: string
  /** From the workspace's folder, as its `src` then `internal` then `x.ts`. */
  readonly within: string
  readonly is: FileClass
  readonly code: boolean
  readonly vendored: boolean
  readonly links: ReadonlyArray<Link>
  readonly signatures: ReadonlyArray<Signature>
}

/**
 * One workspace as the law read it.
 *
 * @category models
 */
export interface PackageRead {
  /** Its folder, from the root. */
  readonly dir: string
  readonly name: O.Option<string>
  /** Its `exports`; none when its `package.json` has no such field. */
  readonly exports: O.Option<R.ReadonlyRecord<string, unknown>>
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

/**
 * A workspace's name and exports, for an import that names it.
 *
 * @category models
 */
export interface Offered {
  readonly name: string
  readonly exports: O.Option<R.ReadonlyRecord<string, unknown>>
}

const isPattern = (key: string): boolean => Str.includes("*")(key)

const isRelative = (specifier: string): boolean => Str.startsWith("./")(specifier) || Str.startsWith("../")(specifier)

const withoutQuery = (specifier: string): string => Str.replace(/\?.*$/, "")(specifier)

const segmentsOf = (path: string): ReadonlyArray<string> => Str.split("/")(path)

const dirOf = (path: string): string => A.join(A.dropRight(segmentsOf(path), 1), "/")

const baseOf = (path: string): string => O.getOrElse(A.last(segmentsOf(path)), () => "")

/** The first part of a file's name: `Thing` of `Thing.schema.ts`. */
const stemOf = (path: string): string => O.getOrElse(A.head(Str.split(".")(baseOf(path))), () => "")

const internalAt = (within: string): O.Option<number> =>
  Str.startsWith("src/")(within) ? Str.indexOf("/internal/")(within) : O.none()

/**
 * Whether a path from a workspace's folder is under an `internal/` folder of its `src/`.
 *
 * **Example** (Whether a path from a workspace's folder is under an internal/ folder of its src/)
 *
 * ```ts
 * import { isInternalPath } from "./internalsCode.ts"
 *
 * isInternalPath("src/Review/internal/rows.ts") // => true
 * ```
 *
 * @category predicates
 */
export const isInternalPath = (within: string): boolean => O.isSome(internalAt(within))

/**
 * What a pattern's `*` stands for in a text, when the pattern fits it. The `*` takes at least one character and may
 * take a `/`.
 *
 * **Example** (What a pattern's  stands for in a text, when the pattern fits it)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { captureOf } from "./internalsCode.ts"
 *
 * captureOf({ pattern: "./*.value", text: "./Review/Row.value" }) // => O.some("Review/Row")
 * ```
 *
 * @category getters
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
 * **Example** (The files a key's value names: the text itself, or every text under its conditions)
 *
 * ```ts
 * import { targetsOf } from "./internalsCode.ts"
 *
 * targetsOf({ types: "./a.d.ts", default: "./a.js" }) // => ["./a.d.ts", "./a.js"]
 * ```
 *
 * @category getters
 */
export const targetsOf = (value: unknown): ReadonlyArray<string> =>
  P.isString(value)
    ? [value]
    : A.isArray(value)
      ? A.flatMap(value, targetsOf)
      : P.isObject(value)
        ? A.flatMap(R.values(value), targetsOf)
        : []

interface Fit {
  readonly key: string
  readonly value: unknown
  readonly taken: string
}

/** Node's order of pattern keys: the longest text before the `*` first, then the longest key. */
const bySpecificity: Order.Order<Fit> = Order.flip(
  Order.combine(
    Order.mapInput(Order.Number, (fit: Fit) => O.getOrElse(Str.indexOf("*")(fit.key), () => 0)),
    Order.mapInput(Order.Number, (fit: Fit) => fit.key.length)
  )
)

/**
 * The winning export key, keeping null and conditional targets visible to manifest editors.
 *
 * @category getters
 */
export const matchingExport = (input: {
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly subpath: string
}): O.Option<Fit> => {
  const exact = isPattern(input.subpath) ? O.none() : R.get(input.exports, input.subpath)
  if (O.isSome(exact)) return O.some({ key: input.subpath, value: exact.value, taken: "" })
  const fits = A.filterMap(
    R.toEntries(input.exports),
    Filter.fromPredicateOption(([key, value]) =>
      isPattern(key)
        ? O.map(captureOf({ pattern: key, text: input.subpath }), (taken): Fit => ({ key, value, taken }))
        : O.none()
    )
  )
  return A.head(A.sort(fits, bySpecificity))
}

/**
 * The files a subpath of a package opens, as Node resolves `exports`; none when no key fits it or the key that fits
 * is `null`.
 *
 * **Example** (Keeping an explicitly blocked subpath private)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { openedBy } from "./internalsCode.ts"
 *
 * openedBy({ exports: { "./*.value": "./src/*.value.ts", "./internal/*": null }, subpath: "./internal/a.value" }) // => O.none()
 * ```
 *
 * @category getters
 */
export const openedBy = (input: {
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly subpath: string
}): O.Option<ReadonlyArray<string>> =>
  O.flatMap(matchingExport(input), (fit) =>
    O.liftPredicate(
      isPattern(fit.key)
        ? A.map(targetsOf(fit.value), (target) => A.join(Str.split("*")(target), fit.taken))
        : targetsOf(fit.value),
      A.isReadonlyArrayNonEmpty
    )
  )

/**
 * One way into a file: the key that opens it and the subpath an import would write.
 *
 * @category models
 */
export interface Way {
  readonly key: string
  readonly subpath: string
}

/**
 * Every way `exports` opens a file of the package (a path from its folder), each resolved as Node would, so a key
 * a `null` entry overrules is no way in.
 *
 * **Example** (Finding wildcard exports that reach a source file)
 *
 * ```ts
 * import { waysInto } from "./internalsCode.ts"
 *
 * waysInto({ exports: { "./*.value": "./src/*.value.ts" }, within: "src/internal/a.value.ts" }) // => [{ key: "./*.value", subpath: "./internal/a.value" }]
 * ```
 *
 * @category getters
 */
export const waysInto = (input: {
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly within: string
}): ReadonlyArray<Way> => {
  const file = `./${input.within}`
  const candidates = A.flatMap(R.toEntries(input.exports), ([key, value]) =>
    A.filterMap(
      targetsOf(value),
      Filter.fromPredicateOption((target) =>
        isPattern(key)
          ? O.map(captureOf({ pattern: target, text: file }), (taken): Way => ({
              key,
              subpath: A.join(Str.split("*")(key), taken)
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
 * **Example** (Naming the kind suffix of an atoms file)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { nameFormOf } from "./internalsCode.ts"
 *
 * nameFormOf("src/internal/People.atoms.ts") // => O.some("a kind ending (.atoms)")
 * ```
 *
 * @category getters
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
const namesOf = (
  node: Node
): ReadonlyArray<{ readonly name: string; readonly local: string; readonly typed: boolean }> => {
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
    local: specifierName(child(specifier, "local")),
    typed: whole || isTyped(specifier)
  }))
}

/**
 * Every import and re-export of a file with a written-out module name, in the order written, each with its line.
 *
 * **Example** (Finding a wildcard re-export of an internal module)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readLinks } from "./internalsCode.ts"
 *
 * const links = readLinks({ file: "main.ts", source: 'export * from "./internal/b.ts"' })
 * A.map(links, (link) => [link.specifier, link.line, link.reexport]) // => [["./internal/b.ts", 1, true]]
 * ```
 *
 * @category getters
 */
export const readLinks = (input: { readonly file: string; readonly source: string }): ReadonlyArray<Link> => {
  const { program } = parseSync(input.file, input.source)
  if (!isNode(program)) return []
  const lineAt = linesOf(input.source)
  const walk = function* (): IterableIterator<Node> {
    yield program
    const pending = [children(program)[Symbol.iterator]()]
    while (A.isArrayNonEmpty(pending)) {
      const next = A.lastNonEmpty(pending).next()
      if (next.done === true) {
        pending.pop()
      } else {
        yield next.value
        pending.push(children(next.value)[Symbol.iterator]())
      }
    }
  }
  return A.fromIterable(
    Iterable.filterMap(
      walk(),
      Filter.fromPredicateOption((node: Node): O.Option<Link> => {
        if (!A.contains(linking, node.type)) return O.none()
        return child(node, "source").pipe(
          O.flatMap(stringValueOf),
          O.map((specifier) => {
            const names = namesOf(node)
            const exported =
              node.type === "ExportAllDeclaration"
                ? child(node, "exported").pipe(
                    O.getOrElse(() => node),
                    nameOf
                  )
                : ""
            return {
              specifier,
              line: lineAt(node.start),
              reexport: node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration",
              all: node.type === "ExportAllDeclaration" && Str.isEmpty(exported),
              typeOnly: node.type === "TSImportType" || isTyped(node),
              typeNames: A.map(
                A.filter(names, (named) => named.typed),
                (named) => named.name
              ),
              locals: node.type === "ImportDeclaration" ? A.map(names, (named) => named.local) : []
            }
          })
        )
      })
    )
  )
}

/** The name a reference starts with: `A` of `A`, of `A.B` and of `A.B.C`. */
const rootOf = (node: Node): O.Option<string> =>
  node.type === syntaxNodeTypes.Identifier
    ? O.liftPredicate(nameOf(node), Str.isNonEmpty)
    : node.type === "TSQualifiedName"
      ? O.flatMap(child(node, "left"), rootOf)
      : node.type === "MemberExpression"
        ? O.flatMap(child(node, "object"), rootOf)
        : O.none()

/** The keys under which a node holds what a type refers to. */
const referring: R.ReadonlyRecord<string, string> = {
  TSTypeReference: "typeName",
  TSTypeQuery: "exprName",
  TSInterfaceHeritage: "expression",
  TSClassImplements: "expression",
  TSExpressionWithTypeArguments: "expression"
}

/** Every name the types written anywhere under a node refer to. */
const typeNamesUnder = (node: Node): ReadonlyArray<string> =>
  A.appendAll(
    R.get(referring, node.type).pipe(
      O.flatMap((key) => O.flatMap(child(node, key), rootOf)),
      O.toArray
    ),
    A.flatMap(children(node), typeNamesUnder)
  )

/**
 * The values a class is built from, read from the expression it extends: each name given as an argument or as a
 * field of an argument. A name that is only called (`make` of `make(…)`, `$I` of a tagged template) is left out.
 */
const valuesGiven = (node: Node): ReadonlyArray<string> =>
  A.flatMap(O.toArray(R.get(valuesGivenBy, node.type)), (read) => read(node))

/** The values a call is given: those of what it is called on, or of the call it is, and of its arguments. */
const calledValues = (node: Node): ReadonlyArray<string> =>
  A.appendAll(
    O.match(child(node, "callee"), {
      onNone: () => A.empty<string>(),
      onSome: (callee) =>
        callee.type === "MemberExpression"
          ? A.flatMap(O.toArray(child(callee, "object")), valuesGiven)
          : callee.type === "CallExpression"
            ? valuesGiven(callee)
            : A.empty<string>()
    }),
    A.flatMap(nodes(node["arguments"]), valuesGiven)
  )

/** The values each kind of expression is built from, by its type. */
const valuesGivenBy: R.ReadonlyRecord<string, (node: Node) => ReadonlyArray<string>> = {
  [syntaxNodeTypes.Identifier]: (node) => O.toArray(rootOf(node)),
  MemberExpression: (node) => O.toArray(rootOf(node)),
  CallExpression: calledValues,
  ObjectExpression: (node) =>
    A.flatMap(nodes(node["properties"]), (property) =>
      A.flatMap(O.toArray(child(property, property.type === "SpreadElement" ? "argument" : "value")), valuesGiven)
    ),
  ArrayExpression: (node) => A.flatMap(nodes(node["elements"]), valuesGiven),
  SpreadElement: (node) => A.flatMap(O.toArray(child(node, "argument")), valuesGiven)
}

/** What the types written under some keys of a node refer to. */
const under = (input: { readonly node: Node; readonly keys: ReadonlyArray<string> }): ReadonlyArray<string> =>
  A.flatMap(input.keys, (key) =>
    A.flatMap(A.appendAll(O.toArray(child(input.node, key)), nodes(input.node[key])), typeNamesUnder)
  )

const functionKeys = ["params", "returnType", "typeParameters"]

const isFunction = (node: Node): boolean =>
  A.contains(["ArrowFunctionExpression", "FunctionExpression", "FunctionDeclaration", "TSDeclareFunction"], node.type)

/** What the written signature of one class member refers to: a field's stated type, a method's parameters and result. */
const memberNames = (member: Node): ReadonlyArray<string> =>
  A.appendAll(
    under({ node: member, keys: ["typeAnnotation"] }),
    A.flatMap(child(member, "value").pipe(O.toArray, A.filter(isFunction)), (made: Node) =>
      under({ node: made, keys: functionKeys })
    )
  )

/** The declarations a statement makes, each with its name and what its written signature refers to. */
const declared = (statement: Node): ReadonlyArray<{ readonly name: string; readonly names: ReadonlyArray<string> }> => {
  const named = specifierName(child(statement, "id"))
  if (statement.type === "VariableDeclaration")
    return A.map(nodes(statement["declarations"]), (declarator) => ({
      name: specifierName(child(declarator, "id")),
      names: A.appendAll(
        A.flatMap(O.toArray(child(declarator, "id")), (id) => under({ node: id, keys: ["typeAnnotation"] })),
        A.flatMap(child(declarator, "init").pipe(O.toArray, A.filter(isFunction)), (made: Node) =>
          under({ node: made, keys: functionKeys })
        )
      )
    }))
  if (isFunction(statement)) return [{ name: named, names: under({ node: statement, keys: functionKeys }) }]
  if (statement.type === "ClassDeclaration")
    return [
      {
        name: named,
        names: A.flatten([
          under({
            node: statement,
            keys: ["superClass", "superTypeArguments", "superTypeParameters", "implements", "typeParameters"]
          }),
          A.flatMap(O.toArray(child(statement, "superClass")), valuesGiven),
          A.flatMap(O.toArray(child(statement, "body")), (body) => A.flatMap(nodes(body["body"]), memberNames))
        ])
      }
    ]
  return A.contains(
    ["TSTypeAliasDeclaration", "TSInterfaceDeclaration", "TSModuleDeclaration", "TSEnumDeclaration"],
    statement.type
  )
    ? [{ name: named, names: typeNamesUnder(statement) }]
    : []
}

/**
 * Every exported declaration of a file, with the names its written signature refers to: a stated type, a function's
 * parameters and result, the whole of a type, an interface and a namespace, and for a class what it extends, the
 * values that expression is given and its members' stated types. A type that is inferred is not written, so it is
 * not here.
 *
 * **Example** (Reading the named types in a function signature)
 *
 * ```ts
 * import { readSignatures } from "./internalsCode.ts"
 *
 * readSignatures({ file: "a.ts", source: "export const f = (x: A): B => x" }) // => [{ exported: "f", line: 1, names: ["A", "B"] }]
 * ```
 *
 * @category converting
 */
export const readSignatures = (input: { readonly file: string; readonly source: string }): ReadonlyArray<Signature> => {
  const { program } = parseSync(input.file, input.source)
  if (!isNode(program)) return []
  const lineAt = linesOf(input.source)
  const body = nodes(program["body"])
  const passedOn = A.flatMap(body, (statement) =>
    statement.type === "ExportNamedDeclaration" && O.isNone(child(statement, "source"))
      ? A.map(nodes(statement["specifiers"]), (specifier) => specifierName(child(specifier, "local")))
      : A.empty<string>()
  )
  return A.flatMap(body, (statement) => {
    const exporting = statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    const inner = exporting ? O.getOrElse(child(statement, "declaration"), () => statement) : statement
    return A.map(
      A.filter(
        declared(inner),
        (one) => A.isReadonlyArrayNonEmpty(one.names) && (exporting || A.contains(passedOn, one.name))
      ),
      (one) => ({ exported: one.name, line: lineAt(statement.start), names: A.dedupe(one.names) })
    )
  })
}

/** The layers whose packages export by pattern key (the standard "Public surface and internals", PS-4). */
const patternLayers: ReadonlyArray<Layer> = ["contract", "domain", "web", "client", "review"]

const keyLine = (input: { readonly manifest: string; readonly key: string }): number =>
  O.match(Str.indexOf(`"${input.key}"`)(input.manifest), {
    onNone: () => 1,
    onSome: (at) => linesOf(input.manifest)(at)
  })

/** Whether a key opens an index: the root's index key, a folder's `/index`, or any key whose target is an index file. */
const isIndexKey = (input: { readonly key: string; readonly targets: ReadonlyArray<string> }): boolean =>
  input.key === "./index" || Str.endsWith("/index")(input.key)
    ? A.isReadonlyArrayNonEmpty(input.targets)
    : A.some(input.targets, (target) => stemOf(target) === "index")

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
const internalFolders = (files: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.dedupe(
    A.filterMap(
      files,
      Filter.fromPredicateOption((within) =>
        O.map(internalAt(within), (at) => Str.slice(0, at + "/internal".length)(within))
      )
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
    const before = Str.indexOf("*")(input.key).pipe(
      O.map((star) => Str.slice(0, star)(input.key)),
      O.getOrElse(() => "./")
    )
    return Str.startsWith(reach)(input.folder)
      ? O.some(`${before}${Str.slice(reach.length)(input.folder)}/*`)
      : O.none()
  })

/**
 * Every missing null key needed to close an internal folder against the export patterns.
 *
 * @category getters
 */
export const missingInternalDenials = (input: {
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly files: ReadonlyArray<string>
}): ReadonlyArray<{ readonly key: string; readonly folder: string }> =>
  A.flatMap(internalFolders(input.files), (folder) => {
    const needed = A.dedupe(
      A.flatMap(R.toEntries(input.exports), ([key, value]) =>
        isPattern(key)
          ? A.filterMap(
              targetsOf(value),
              Filter.fromPredicateOption((target) => denyKeyOf({ key, target, folder }))
            )
          : A.empty<string>()
      )
    )
    return A.map(
      A.filter(needed, (key) => !O.exists(R.get(input.exports, key), P.isNull)),
      (key) => ({ key, folder })
    )
  })

/** The breaks of the rules read from where a workspace's `internal/` folders are. */
const folderBreaks = (pkg: PackageRead): ReadonlyArray<Break> =>
  A.map(
    missingInternalDenials({
      exports: O.getOrElse(pkg.exports, (): R.ReadonlyRecord<string, unknown> => R.empty()),
      files: A.map(pkg.files, ({ within }) => within)
    }),
    ({ key, folder }) =>
      Break.make({
        rule: "undenied-internal",
        dir: pkg.dir,
        file: `${pkg.dir}/package.json`,
        line: 1,
        detail: `a pattern key can reach ${folder}/: no "${key}": null`,
        vendored: pkg.vendored
      })
  )

/** The file of a workspace a relative specifier names: as written, then with an ending, then its index. */
const fileNamed = (input: {
  readonly files: HashMap.HashMap<string, FileRead>
  readonly from: string
  readonly specifier: string
}): O.Option<FileRead> => {
  const joined = normalizedPath(`${dirOf(input.from)}/${withoutQuery(input.specifier)}`)
  return A.head(
    A.filterMap(
      [joined, `${joined}.ts`, `${joined}.tsx`, `${joined}/index.ts`, `${joined}/index.tsx`],
      Filter.fromPredicateOption((candidate) => HashMap.get(input.files, candidate))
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

/** The layers that are run and not imported (the standard "Public surface and internals", "The words"). */
const programLayers: ReadonlyArray<Layer> = ["app", "tool", "ontology"]

/**
 * A library whose keys are all exact: the one family PS-14 binds. A package whose keys open no module is a program
 * whatever its layer (a host with a `bin`): nothing is imported from it.
 */
const exactLibrary = (pkg: PackageRead): boolean =>
  !pkg.ui &&
  !O.exists(pkg.layer, (layer) => A.contains(programLayers, layer)) &&
  O.exists(
    pkg.exports,
    (exports) =>
      // The manifest's own key opens no code anything imports.
      R.some(exports, (value, key) =>
        A.some(targetsOf(value), (target) => key !== "./package.json" || target !== "./package.json")
      ) && R.every(exports, (value, key) => !isPattern(key) || A.isReadonlyArrayEmpty(targetsOf(value)))
  )

/**
 * The files that may forward another module whole, with why: the restore rehearsal's source overlay forwards every
 * export of the operator-supplied Worker artifact, whose names it cannot know.
 */
const barrelExceptions: R.ReadonlyRecord<string, string> = R.singleton(
  "apps/model/src/internal/rehearsalSource.ts",
  "forwards the operator-supplied Worker artifact's exports, which it cannot list"
)

/** One file as its rules read it: its package, the files beside it, the ways into it, and how a break is placed. */
interface FileContext {
  readonly pkg: PackageRead
  readonly file: FileRead
  readonly files: HashMap.HashMap<string, FileRead>
  readonly offered: ReadonlyArray<Offered>
  readonly at: (found: { readonly rule: InternalsRule; readonly line: number; readonly detail: string }) => Break
  readonly source: boolean
  readonly inside: boolean
  readonly ways: ReadonlyArray<Way>
}

/** A link as a rule of one file reads it. */
interface LinkRead {
  readonly context: FileContext
  readonly link: Link
}

/** The file a relative link names, from the root of its package. */
const targetOf = ({ context, link }: LinkRead): O.Option<string> =>
  isRelative(link.specifier)
    ? O.some(normalizedPath(`${dirOf(context.file.within)}/${withoutQuery(link.specifier)}`))
    : O.none()

/** Whether a link reaches into `internal/`. */
const intoInternal = (read: LinkRead): boolean => O.exists(targetOf(read), isInternalPath)

/** Whether the file a link names, outside `internal/`, imports this file back for its values. */
const comesBack = ({ context, link }: LinkRead): boolean =>
  O.exists(
    fileNamed({ files: context.files, from: context.file.within, specifier: link.specifier }),
    (other) =>
      !isInternalPath(other.within) &&
      A.some(
        other.links,
        (back) =>
          !back.typeOnly &&
          isRelative(back.specifier) &&
          O.exists(
            fileNamed({ files: context.files, from: other.within, specifier: back.specifier }),
            (named) => named.within === context.file.within
          )
      )
  )

/** A source file that is an index file: a barrel. */
const indexBreaks = ({ file, at }: FileContext): ReadonlyArray<Break> =>
  stemOf(file.within) === "index" && file.code ? [at({ rule: "barrel", line: 1, detail: "an index file" })] : []

/** A file inside `internal/` whose name has a form of its own. */
const internalNameBreaks = ({ file, inside, at }: FileContext): ReadonlyArray<Break> =>
  inside && file.code && !FileClass.is.Generated(file.is)
    ? nameFormOf(file.within).pipe(
        O.toArray,
        A.map((form) => at({ rule: "internal-name", line: 1, detail: form }))
      )
    : []

/** A file inside `internal/` that a pattern key opens. */
const reachableBreaks = ({ inside, ways, at }: FileContext): ReadonlyArray<Break> =>
  inside
    ? A.map(
        A.filter(ways, (way) => isPattern(way.key)),
        (way) => at({ rule: "reachable-internal", line: 1, detail: `${way.key} opens it as ${way.subpath}` })
      )
    : []

/** A file a package runs and nothing imports: its CLI's entry or one of its commands. */
const isProgramFile = (within: string): boolean => /\.(?:main|command)\.ts$/.test(within)

/** A public file of an exact library that no key opens, other than the CLI it runs. */
const unexportedBreaks = ({ pkg, file, inside, ways, at }: FileContext): ReadonlyArray<Break> =>
  !inside &&
  file.code &&
  !FileClass.is.Generated(file.is) &&
  !isProgramFile(file.within) &&
  exactLibrary(pkg) &&
  A.isReadonlyArrayEmpty(ways)
    ? [at({ rule: "unexported-public", line: 1, detail: "outside internal/, and no key opens it" })]
    : []

/** A source file's own breaks, read from its name and the keys that open it. */
const ownBreaks = (context: FileContext): ReadonlyArray<Break> =>
  A.flatten([indexBreaks(context), internalNameBreaks(context), reachableBreaks(context), unexportedBreaks(context)])

/** How a link's rule says a break of the file it reads. */
const breakAt = ({ at }: FileContext): FileContext["at"] => at

/** An `export *` in a source file that is not an index file or a listed exception. */
const barrelLink = ({ context, link }: LinkRead): ReadonlyArray<Break> =>
  context.source && link.all && stemOf(context.file.within) !== "index" && !R.has(barrelExceptions, context.file.path)
    ? [breakAt(context)({ rule: "barrel", line: link.line, detail: `export * from "${link.specifier}"` })]
    : []

/** A public source file that re-exports from `internal/`. */
const reexportedLink = (read: LinkRead): ReadonlyArray<Break> => {
  const { context, link } = read
  return context.source && !context.inside && link.reexport && intoInternal(read)
    ? [
        breakAt(context)({
          rule: "reexported-internal",
          line: link.line,
          detail: `re-exports from "${link.specifier}"`
        })
      ]
    : []
}

/** A file inside `internal/` that imports a file which imports it back. */
const cycleLink = (read: LinkRead): ReadonlyArray<Break> => {
  const { context, link } = read
  return context.source && context.inside && !link.typeOnly && isRelative(link.specifier) && comesBack(read)
    ? [
        breakAt(context)({
          rule: "internal-cycle",
          line: link.line,
          detail: `"${link.specifier}" imports this file back`
        })
      ]
    : []
}

/** A source file that imports its own package by name. */
const selfLink = ({ context, link }: LinkRead): ReadonlyArray<Break> =>
  context.source &&
  O.exists(context.pkg.name, (name) => link.specifier === name || Str.startsWith(`${name}/`)(link.specifier))
    ? [breakAt(context)({ rule: "self-import", line: link.line, detail: `"${link.specifier}"` })]
    : []

/** An import of another workspace's subpath that its exports do not open. */
const unexportedLink = ({ context, link }: LinkRead): ReadonlyArray<Break> =>
  O.exists(offeredBy({ offered: context.offered, specifier: link.specifier }), ({ owner, subpath }) =>
    O.exists(owner.exports, (exports) => O.isNone(openedBy({ exports, subpath })))
  )
    ? [breakAt(context)({ rule: "unexported-import", line: link.line, detail: `"${link.specifier}" is not exported` })]
    : []

/** The rules each link of a file is read by, in order. */
const linkRules: ReadonlyArray<(read: LinkRead) => ReadonlyArray<Break>> = [
  barrelLink,
  reexportedLink,
  cycleLink,
  selfLink,
  unexportedLink
]

/** Where a public file's exported signature names a value it took from `internal/`. */
const signatureBreaks = (context: FileContext): ReadonlyArray<Break> => {
  const { file, at } = context
  const taken = A.flatMap(
    A.filter(
      file.links,
      (link) =>
        !link.reexport &&
        intoInternal({ context, link }) &&
        !O.exists(targetOf({ context, link }), (target) => stemOf(target) === "identity")
    ),
    (link: Link) => A.map(link.locals, (local) => ({ local, specifier: link.specifier }))
  )
  return context.source && !context.inside && A.isReadonlyArrayNonEmpty(context.ways)
    ? A.flatMap(file.signatures, (signature) =>
        A.map(
          A.filter(taken, ({ local }) => A.contains(signature.names, local)),
          ({ local, specifier }) =>
            at({
              rule: "internal-signature",
              line: signature.line,
              detail: `${signature.exported} names ${local} of "${specifier}"`
            })
        )
      )
    : []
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
  const source = Str.startsWith("src/")(file.within) && !FileClass.is.Test(file.is)
  const inside = isInternalPath(file.within)
  const ways = O.match(pkg.exports, {
    onNone: () => A.empty<Way>(),
    onSome: (exports) => waysInto({ exports, within: file.within })
  })
  const context: FileContext = { ...input, at, source, inside, ways }
  const ofFile = source ? ownBreaks(context) : []
  const ofLinks = A.flatMap(file.links, (link) => A.flatMap(linkRules, (rule) => rule({ context, link })))
  return A.flatten<ReadonlyArray<ReadonlyArray<Break>>>([ofFile, ofLinks, signatureBreaks(context)])
}

/**
 * Every place in one workspace that breaks a rule, in no order.
 *
 * @category getters
 */
export const judgePackage = (input: {
  readonly pkg: PackageRead
  readonly offered: ReadonlyArray<Offered>
}): ReadonlyArray<Break> => {
  const { pkg } = input
  const files = HashMap.fromIterable(A.map(pkg.files, (file) => [file.within, file] as const))
  return A.flatten([
    keyBreaks(pkg),
    folderBreaks(pkg),
    A.flatMap(pkg.files, (file) => fileBreaks({ pkg, file, files, offered: input.offered }))
  ])
}

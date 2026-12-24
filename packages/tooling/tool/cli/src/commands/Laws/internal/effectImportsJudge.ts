/**
 * What is wrong with one Effect import, and the import statements found by pattern in prose and comments. Pure: what
 * the installed packages hold is read once, by the rule, and handed in as `Installed`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"

import type { PackageSpecifier } from "../../../Specifier.schema.ts"
import { ModuleSpecifierParts, readModuleSpecifier } from "../../../Specifier.schema.ts"
import { $I } from "../../../internal/identity.ts"
import { BarrelKind, ImportFault } from "../EffectImports.schema.ts"

/** The modules whose namespace name is not the module's own. beep-effect: effect-laws-v1 law 1, EF-4. */
const aliases: R.ReadonlyRecord<string, ReadonlyArray<string>> = {
  "effect/Array": ["A"],
  "effect/Option": ["O"],
  "effect/Predicate": ["P"],
  "effect/Record": ["R"],
  "effect/Schema": ["S"],
  "effect/String": ["Str"],
  "effect/Equal": ["Eq"],
  "effect/Boolean": ["Bool"],
  "effect/Function": ["F"],
  "effect/BigInt": ["BI"],
  "effect/RegExp": ["Regex"],
  // beep-effect writes both Num and N; this repository writes Num alone.
  "effect/Number": ["Num"]
}
/**
 * Packages whose root is imported by name, as beep-effect does: the test runner's `describe`, `it`, `layer`.
 *
 * @category constants
 */
export const namedRoots: ReadonlyArray<string> = ["@effect/vitest", "@effect/atom-react"]
/** Modules a value may be picked from by name. */
const namedLeaves: ReadonlyArray<string> = ["effect/Function", "@effect/vitest/utils"]

/** Whether an import may pick names: a type-only one, one of a leaf picked by name, or one of no Effect module. */
const keepsNames = ({ type, source }: { readonly type: boolean; readonly source: string }): boolean =>
  type || A.contains(namedLeaves, source) || !Str.startsWith("effect/")(source)

/** A specifier read into its package and the path inside it, when the package is Effect's: `effect` or `@effect/…`. */
const effectPackageOf = (source: string): O.Option<PackageSpecifier> =>
  readModuleSpecifier(source).pipe(
    O.filter(ModuleSpecifierParts.guards.Package),
    O.filter(({ name }) => name === "effect" || Str.startsWith("@effect/")(name))
  )

/**
 * Whether a specifier is an Effect package's.
 *
 * @category predicates
 */
export const isEffect = (source: string): boolean => O.isSome(effectPackageOf(source))

/**
 * What the installed Effect packages hold: for each package found, the files under its `dist`; and the names of the
 * flat functions `effect/Function` exports.
 *
 * @category models
 */
export interface Installed {
  readonly dist: R.ReadonlyRecord<string, HashSet.HashSet<string>>
  readonly functionNames: ReadonlyArray<string>
}

const local = S.String.pipe(S.annotateKey({ description: "The name the import binds in the file" }))
const type = S.Boolean.pipe(S.annotateKey({ description: "Whether the name is imported as a type only" }))

/**
 * One name an import statement binds
 *
 * **Details**
 *
 * One name an import statement binds: a whole module under a name, its default export, or one export by its name.
 *
 * @see {@link BoundName.Encoded} for the input alternatives including `Namespace.Encoded` and `Default.Encoded`
 * @category models
 */
export const BoundName = S.TaggedUnion({
  Namespace: { local, type },
  Default: { local, type },
  Named: { imported: S.String.pipe(S.annotateKey({ description: "The export's own name" })), local, type }
}).pipe($I.annotate("BoundName", { description: "One name an import statement binds" }))

export type BoundName = typeof BoundName.Type

export declare namespace BoundName {
  /**
   * Narrows `BoundName` to records whose `_tag` is `"Namespace"`.
   *
   * @category models
   */
  export type Namespace = Extract<BoundName, { readonly _tag: "Namespace" }>
  /**
   * The wire representation of the `Namespace` case of `BoundName` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Namespace {
    /**
     * The `Namespace` case of `BoundName` in its serialized form, with `local`, `type`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Namespace"
      readonly local: string
      readonly type: boolean
    }
  }
  /**
   * Narrows `BoundName` to records whose `_tag` is `"Default"`.
   *
   * @category models
   */
  export type Default = Extract<BoundName, { readonly _tag: "Default" }>
  /**
   * The wire representation of the `Default` case of `BoundName` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Default {
    /**
     * The `Default` case of `BoundName` in its serialized form, with `local`, `type`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Default"
      readonly local: string
      readonly type: boolean
    }
  }
  /**
   * Narrows `BoundName` to records whose `_tag` is `"Named"`.
   *
   * @category models
   */
  export type Named = Extract<BoundName, { readonly _tag: "Named" }>
  /**
   * The wire representation of the `Named` case of `BoundName` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Named {
    /**
     * The `Named` case of `BoundName` in its serialized form, with `imported`, `local`, `type`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Named"
      readonly imported: string
      readonly local: string
      readonly type: boolean
    }
  }
  /**
   * The encoded form accepted by the `BoundName` schema.
   *
   * @see {@link BoundName} for the schema that distinguishes the cases including `Namespace.Encoded` and `Default.Encoded`
   * @category models
   */
  export type Encoded = Namespace.Encoded | Default.Encoded | Named.Encoded
}

/**
 * A wrong import: where it starts, what is wrong with it, and whether it is an example in a comment.
 *
 * @category models
 */
export interface Hit {
  readonly offset: number
  readonly fault: ImportFault
  readonly inComment: boolean
}

/**
 * What a specifier names in its installed package
 *
 * **Details**
 *
 * What a specifier names in its installed package: a barrel (the package's root or a folder of modules), a leaf (one
 * module), or nothing that is there.
 *
 * @see {@link ModuleShape.Encoded} for the input alternatives including `"Barrel"` and `"Leaf"`
 * @category models
 */
export const ModuleShape = LiteralKit(["Barrel", "Leaf", "Missing"]).pipe(
  $I.annotate("ModuleShape", { description: "What a specifier names in its installed package" })
)

export type ModuleShape = typeof ModuleShape.Type

export declare namespace ModuleShape {
  /**
   * The encoded value of `ModuleShape`, written out.
   *
   * @see {@link ModuleShape} for the schema that distinguishes the cases including `"Barrel"` and `"Leaf"`
   * @category models
   */
  export type Encoded = "Barrel" | "Leaf" | "Missing"
}

/**
 * What a specifier names in its installed package; one this rule cannot see is a leaf, not its business.
 *
 * @category getters
 */
export const shapeOf =
  (installed: Installed) =>
  (source: string): ModuleShape => {
    const found = effectPackageOf(source)
    if (O.isNone(found)) return ModuleShape.Enum.Leaf
    const files = R.get(installed.dist, found.value.name)
    if (O.isNone(files)) return ModuleShape.Enum.Leaf // not installed where this rule can see it
    if (O.isNone(found.value.subpath)) return ModuleShape.Enum.Barrel
    const subpath = found.value.subpath.value
    if (HashSet.has(files.value, `${subpath}/index.js`)) return ModuleShape.Enum.Barrel
    return HashSet.has(files.value, `${subpath}.js`) ? ModuleShape.Enum.Leaf : ModuleShape.Enum.Missing
  }

/**
 * The names a module may take: its listed one, or the last part of its path.
 *
 * @category getters
 */
export const canonicalOf = (source: string): readonly [string, ...Array<string>] => {
  const listed = aliases[source]
  return listed !== undefined && A.isReadonlyArrayNonEmpty(listed) ? listed : [A.lastNonEmpty(Str.split("/")(source))]
}

/**
 * The flat functions "effect" re-exports from "effect/Function": `pipe`, `flow`, `identity`, `dual`.
 *
 * @category predicates
 */
export const isFunctionExport =
  (installed: Installed) =>
  (name: string): boolean =>
    A.contains(installed.functionNames, name)

/**
 * One import line, the house way.
 *
 * @category formatting
 */
export const importLine = (line: { readonly local: string; readonly source: string; readonly type: boolean }): string =>
  `import ${line.type ? "type " : ""}* as ${line.local} from "${line.source}"`

/**
 * What is wrong with one import. `taken` says whether a name is bound by something else in the file.
 *
 * @category converting
 */
export const judge =
  (installed: Installed) =>
  (
    source: string,
    specifiers: ReadonlyArray<BoundName>,
    taken: (name: string) => boolean
  ): ReadonlyArray<ImportFault> =>
    ModuleShape.match(shapeOf(installed)(source), {
      Missing: () => [
        ImportFault.cases.UnknownPath.make({
          source,
          package: O.match(effectPackageOf(source), { onNone: () => source, onSome: ({ name }) => name })
        })
      ],
      Barrel: (): ReadonlyArray<ImportFault> => {
        if (A.contains(namedRoots, source)) return []
        const kind = source === "effect" ? BarrelKind.Enum.RootBarrel : BarrelKind.Enum.NestedBarrel
        if (A.isReadonlyArrayEmpty(specifiers)) return [ImportFault.cases.BarrelBare.make({ kind, source })]
        return A.map(specifiers, (specifier): ImportFault => {
          if (!BoundName.guards.Named(specifier)) return ImportFault.cases.BarrelWhole.make({ kind, source })
          const imported = specifier.imported
          const leaf = `${source}/${imported}`
          if (ModuleShape.is.Leaf(shapeOf(installed)(leaf))) {
            const write = importLine({ local: canonicalOf(leaf)[0], source: leaf, type: specifier.type })
            return ImportFault.cases.BarrelModule.make({ kind, imported, source, write })
          }
          if (source === "effect" && isFunctionExport(installed)(imported))
            return ImportFault.cases.BarrelFunction.make({ kind, imported })
          return ImportFault.cases.BarrelNoModule.make({ kind, imported, source, leaf })
        })
      },
      Leaf: () =>
        A.flatMap(specifiers, (specifier): ReadonlyArray<ImportFault> => {
          const names = canonicalOf(source)
          if (BoundName.guards.Namespace(specifier)) {
            if (A.contains(names, specifier.local) || A.every(names, taken)) return []
            return [
              ImportFault.cases.Alias.make({
                source,
                local: specifier.local,
                write: importLine({ local: names[0], source, type: specifier.type }),
                others: A.drop(names, 1)
              })
            ]
          }
          if (keepsNames({ type: specifier.type, source })) return []
          return [
            ImportFault.cases.NamedImport.make({
              // A default import names no export: the sentence says the module, as it always has.
              imported: BoundName.guards.Named(specifier) ? specifier.imported : "",
              source,
              write: importLine({ local: names[0], source, type: false }),
              name: names[0]
            })
          ]
        })
    })

// ---------------------------------------------------------------------------------------------------------------
// Examples in comments and documents: import statements found by pattern

const statement =
  /import\s+(type\s+)?(\{[^}]*\}|\*\s+as\s+\w+)\s+from\s+(["'])((?:effect|@effect\/[\w-]+)(?:\/[\w-]+)*)\3/g

const readClause: {
  (declaredType: boolean): (clause: string) => ReadonlyArray<BoundName>
  (clause: string, declaredType: boolean): ReadonlyArray<BoundName>
} = dual(2, (clause: string, declaredType: boolean): ReadonlyArray<BoundName> =>
  Str.startsWith("*")(clause)
    ? [BoundName.cases.Namespace.make({ local: Str.replace(/^\*\s+as\s+/, "")(clause), type: declaredType })]
    : A.flatMap(Str.split(",")(Str.slice(1, -1)(clause)), (raw) => {
        const part = Str.trim(Str.replace(/[\s*]+/g, " ")(raw))
        const match = /^(type )?(\w+)(?: as (\w+))?$/.exec(part)
        const imported = match?.[2]
        if (Str.isEmpty(part) || match === null || imported === undefined) return A.empty<BoundName>()
        return A.of<BoundName>(
          BoundName.cases.Named.make({
            imported,
            local: match[3] ?? imported,
            type: declaredType || match[1] !== undefined
          })
        )
      })
)

interface Found {
  readonly offset: number
  readonly whole: string
  readonly source: string
  readonly specifiers: ReadonlyArray<BoundName>
}

const statementsIn = (text: string): ReadonlyArray<Found> =>
  A.map(A.fromIterable(Str.matchAll(statement)(text)), (match) => ({
    offset: match.index ?? 0,
    whole: match[0],
    source: match[4] ?? "",
    specifiers: readClause(match[2] ?? "", match[1] !== undefined)
  }))

/**
 * The wrong import statements in a stretch of prose or comment, each with the offset it starts at.
 *
 * @category getters
 */
export const judgeText =
  (installed: Installed) =>
  (text: string): ReadonlyArray<Hit> =>
    A.flatMap(statementsIn(text), (found) =>
      A.map(
        judge(installed)(found.source, found.specifiers, () => false),
        (fault) => ({ offset: found.offset, fault, inComment: false })
      )
    )

/**
 * The same stretch with every import statement that can be repaired written the house way.
 *
 * @category converting
 */
export const repairText =
  (installed: Installed) =>
  (text: string): string => {
    const shape = shapeOf(installed)
    const pieces = A.reduce(statementsIn(text), { done: "", at: 0 }, (so, found) => {
      const end = found.offset + found.whole.length
      const keep = { done: so.done + Str.slice(so.at, end)(text), at: end }
      if (A.isReadonlyArrayEmpty(judge(installed)(found.source, found.specifiers, () => false))) return keep
      const lineStart = O.getOrElse(Str.lastIndexOf("\n")(Str.slice(0, found.offset)(text)), () => -1) + 1
      const lead = Str.slice(lineStart, found.offset)(text)
      const lines = A.map(
        found.specifiers,
        BoundName.match({
          Namespace: (specifier): O.Option<string> =>
            ModuleShape.is.Leaf(shape(found.source))
              ? O.some(importLine({ local: canonicalOf(found.source)[0], source: found.source, type: specifier.type }))
              : O.none(),
          // A statement found in prose binds no default: its clause is braces or `* as`.
          Default: (): O.Option<string> => O.none(),
          Named: (specifier): O.Option<string> => {
            const leaf = `${found.source}/${specifier.imported}`
            if (ModuleShape.is.Barrel(shape(found.source)) && ModuleShape.is.Leaf(shape(leaf))) {
              return O.some(importLine({ local: canonicalOf(leaf)[0], source: leaf, type: specifier.type }))
            }
            if (found.source === "effect" && isFunctionExport(installed)(specifier.imported)) {
              return O.some(`import { ${specifier.imported} } from "effect/Function"`)
            }
            return O.none()
          }
        })
      )
      if (A.some(lines, O.isNone)) return keep
      return {
        done: so.done + Str.slice(so.at, found.offset)(text) + A.join(A.getSomes(lines), `\n${lead}`),
        at: end
      }
    })
    return pieces.done + Str.slice(pieces.at)(text)
  }

/**
 * What `laws block-files`' rule `state` reads (explorations/module-taxonomy, decisions of 2026-11-29, "a web state
 * file has one shape", and 2026-11-30, "the web state shape is a law from step 6"): a web `.state.ts` is one machine,
 * exporting `State`, `Message`, `Intent`, `initial` and `update` at least, the state's own cases and guards beside
 * them, and it is read whole, as `<Stem>State` (`import * as DraftState from "./Draft.state.ts"`, then
 * `DraftState.State`), the way the domain reads `ImportState`.
 *
 * **Details**
 *
 * From one file's syntax tree alone, every module it reads at its top and how: whole under one name
 * (`import * as X`, `import type * as X`, `export * as X from`), by its names (`import { A }`, `import type { A }`, a
 * default import, read as the name `default`), handed on by its names (`export { A } from`, `export type { A }
 * from`), or handed on flat (`export * from "x"`, every name, so a reader of the barrel picks them by name). Each
 * hand-on counts as a named pick (Benjamin, 2026-11-30: explorations/module-taxonomy, "a hand-on of a web state file
 * counts as a named pick"). A side-effect import (`import "x"`) names nothing and is not read, nor are a dynamic `import("x")` and a type's
 * `import("x")`. Which file a specifier opens is resolved without the disk: a relative one
 * from the importer's folder, a package's name through that package's `exports` as node reads it with `resolveExport`.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { $I } from "../../../internal/identity.ts"
import { resolveExport } from "../Boundaries.check.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nodes } from "./tryCode.ts"

/**
 * The names a web state file exports at least, in the order the decision gives them: one machine.
 *
 * @category constants
 */
export const machineNames: A.NonEmptyReadonlyArray<string> = ["State", "Message", "Intent", "initial", "update"]

/**
 * How one import or re-export reads a module
 *
 * **Details**
 *
 * How one statement reads a module: whole under one name, by its names, handing its names on, or handing every name
 * on flat (`export * from`), which lets a reader of the barrel pick them by name. Rule `state` counts both hand-ons as
 * it counts a pick (the decision of 2026-11-30, "a hand-on of a web state file counts as a named pick").
 *
 * @category models
 */
export const ModuleRead = S.TaggedUnion({
  Whole: { name: S.String.pipe(S.annotateKey({ description: "The name the module is read under" })) },
  Picked: {
    names: S.NonEmptyArray(S.String).pipe(S.annotateKey({ description: "The names picked out of it, as exported" }))
  },
  HandedOn: {
    names: S.NonEmptyArray(S.String).pipe(S.annotateKey({ description: "The names re-exported from it, as exported" }))
  },
  Spread: {}
}).pipe($I.annotate("ModuleRead", { description: "How one import or re-export reads a module" }))

export type ModuleRead = typeof ModuleRead.Type

export declare namespace ModuleRead {
  /**
   * Narrows `ModuleRead` to records whose `_tag` is `"Whole"`. Read the decoded payload from `name`.
   *
   * @category models
   */
  export type Whole = Extract<ModuleRead, { readonly _tag: "Whole" }>
  /**
   * The wire representation of the `Whole` case of `ModuleRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Whole {
    /**
     * The `Whole` case of `ModuleRead` in its serialized form, with `name`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Whole"
      readonly name: string
    }
  }
  /**
   * Narrows `ModuleRead` to records whose `_tag` is `"Picked"`. Read the decoded payload from `names`.
   *
   * @category models
   */
  export type Picked = Extract<ModuleRead, { readonly _tag: "Picked" }>
  /**
   * The wire representation of the `Picked` case of `ModuleRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Picked {
    /**
     * The `Picked` case of `ModuleRead` in its serialized form, with `names`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Picked"
      readonly names: A.NonEmptyReadonlyArray<string>
    }
  }
  /**
   * Narrows `ModuleRead` to records whose `_tag` is `"HandedOn"`. Read the decoded payload from `names`.
   *
   * @category models
   */
  export type HandedOn = Extract<ModuleRead, { readonly _tag: "HandedOn" }>
  /**
   * The wire representation of the `HandedOn` case of `ModuleRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace HandedOn {
    /**
     * The `HandedOn` case of `ModuleRead` in its serialized form, with `names`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "HandedOn"
      readonly names: A.NonEmptyReadonlyArray<string>
    }
  }
  /**
   * Narrows `ModuleRead` to records whose `_tag` is `"Spread"`.
   *
   * @category models
   */
  export type Spread = Extract<ModuleRead, { readonly _tag: "Spread" }>
  /**
   * The wire representation of the `Spread` case of `ModuleRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Spread {
    /**
     * The `Spread` case of `ModuleRead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Spread"
    }
  }
  /**
   * The encoded form accepted by the `ModuleRead` schema.
   *
   * @category models
   */
  export type Encoded = Whole.Encoded | Picked.Encoded | HandedOn.Encoded | Spread.Encoded
}

/**
 * One module a file reads, and how
 *
 * **Details**
 *
 * One module a file reads at its top: the specifier as written, the statement's line, whether it is types only, and
 * how it reads the module.
 *
 * @category models
 */
export class ModuleImport extends S.Opaque<ModuleImport, { readonly brand: unique symbol }>()(
  S.Struct({
    from: S.String.pipe(S.annotateKey({ description: "The specifier as written" })),
    line: S.Int.pipe(S.annotateKey({ description: "The statement's line, from one" })),
    typeOnly: S.Boolean.pipe(S.annotateKey({ description: "Whether it is `import type` or `export type`" })),
    read: ModuleRead.pipe(S.annotateKey({ description: "How it reads the module" }))
  }).pipe($I.annotate("ModuleImport", { description: "One module a file reads, and how" }))
) {}

export declare namespace ModuleImport {
  /**
   * The encoded value of `ModuleImport`, written out.
   *
   * @category models
   */
  export interface Encoded {
    readonly from: string
    readonly line: number
    readonly typeOnly: boolean
    readonly read: ModuleRead.Encoded
  }
}

/** A name a node writes under `key`: an identifier's, or a string's (`export { a as "b" }`). */
const writtenAt: {
  (key: string): (node: Node) => O.Option<string>
  (node: Node, key: string): O.Option<string>
} = dual(2, (node: Node, key: string): O.Option<string> =>
  O.flatMap(child(node, key), (found) =>
    O.orElse(O.liftPredicate(found["name"], P.isString), () => O.liftPredicate(found["value"], P.isString))
  )
)

/** How one statement at a file's top reads a module, when it names one and reads it by a name. */
const readOf = (
  statement: Node
): O.Option<{ readonly from: string; readonly typeOnly: boolean; readonly read: ModuleRead }> =>
  O.flatMap(writtenAt(statement, "source"), (from) => {
    const specifiers = nodes(statement["specifiers"])
    if (statement.type === "ImportDeclaration") {
      const typeOnly = statement["importKind"] === "type"
      const whole = A.findFirst(specifiers, (one) => one.type === "ImportNamespaceSpecifier")
      const picked = A.flatMap(specifiers, (one) =>
        one.type === "ImportDefaultSpecifier"
          ? ["default"]
          : one.type === "ImportSpecifier"
            ? O.toArray(writtenAt(one, "imported"))
            : []
      )
      return A.isReadonlyArrayNonEmpty(picked)
        ? O.some({ from, typeOnly, read: ModuleRead.cases.Picked.make({ names: picked }) })
        : O.map(
            O.flatMap(whole, (one) => writtenAt(one, "local")),
            (name) => ({
              from,
              typeOnly,
              read: ModuleRead.cases.Whole.make({ name })
            })
          )
    }
    const typeOnly = statement["exportKind"] === "type"
    if (statement.type === "ExportAllDeclaration") {
      return O.some({
        from,
        typeOnly,
        read: O.match(writtenAt(statement, "exported"), {
          onNone: () => ModuleRead.cases.Spread.make({}),
          onSome: (name) => ModuleRead.cases.Whole.make({ name })
        })
      })
    }
    const handed = A.filterMap(
      specifiers,
      Filter.fromPredicateOption((one) => writtenAt(one, "local"))
    )
    return statement.type === "ExportNamedDeclaration" && A.isReadonlyArrayNonEmpty(handed)
      ? O.some({ from, typeOnly, read: ModuleRead.cases.HandedOn.make({ names: handed }) })
      : O.none()
  })

/**
 * Every module `source` reads at its top by a name, in the order written; none when the parser could not read it.
 *
 * **Example** (Reading a state module as a whole namespace)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import * as A from "effect/Array"
 * import { readModuleImports, ModuleRead } from "./stateFilesCode.ts"
 *
 * const source = 'import * as DraftState from "./Draft.state.ts"'
 * const entries = O.getOrThrow(readModuleImports({ file: "a.ts", source }))
 * A.map(entries, (entry) => [entry.from, entry.line, entry.typeOnly, entry.read]) // => [["./Draft.state.ts", 1, false, ModuleRead.cases.Whole.make({ name: "DraftState" })]]
 * ```
 *
 * @category getters
 */
export const readModuleImports = (input: {
  readonly file: string
  readonly source: string
}): O.Option<ReadonlyArray<ModuleImport>> => {
  const parsed = parseSync(input.file, input.source)
  if (A.isReadonlyArrayNonEmpty(parsed.errors) || !isNode(parsed.program)) return O.none()
  const line = linesOf(input.source)
  return O.some(
    A.filterMap(
      nodes(parsed.program["body"]),
      Filter.fromPredicateOption((statement) =>
        O.map(readOf(statement), (found) => ModuleImport.make({ ...found, line: line(statement.start) }))
      )
    )
  )
}

/** A path from the root with each `.` and `..` worked out: `packages/x/src/a/../b.ts` is `packages/x/src/b.ts`. */
const normalised = (path: string): string =>
  A.join(
    Chunk.reverse(
      A.reduce(Str.split("/")(path), Chunk.empty<string>(), (kept, part) =>
        part === "." || Str.isEmpty(part) ? kept : part === ".." ? Chunk.drop(kept, 1) : Chunk.prepend(kept, part)
      )
    ),
    "/"
  )

/** The folder of a path from the root: `packages/x/src` of `packages/x/src/a.ts`. */
const folderOf = (path: string): string => A.join(A.dropRight(Str.split("/")(path), 1), "/")

/**
 * A package a specifier may name: its name, its folder from the root, and its `exports`.
 *
 * @category models
 */
export interface NamedPackage {
  readonly name: string
  readonly dir: string
  readonly exports: Readonly<Record<string, unknown>>
}

/**
 * The file, from the root, that `specifier` written in `importer` opens, as written (no extension is tried): a
 * relative one from the importer's folder, a package's name through its `exports`; none for any other.
 *
 * **Example** (Resolving a relative import across source folders)
 *
 * ```ts
 * import * as O from "effect/Option"
 * import { resolveModule } from "./stateFilesCode.ts"
 *
 * resolveModule({ importer: "packages/x/src/a/b.ts", specifier: "../Draft.state.ts", packages: [] }) // => O.some("packages/x/src/Draft.state.ts")
 * ```
 *
 * @category getters
 */
export const resolveModule = (input: {
  readonly importer: string
  readonly specifier: string
  readonly packages: ReadonlyArray<NamedPackage>
}): O.Option<string> =>
  Str.startsWith("./")(input.specifier) || Str.startsWith("../")(input.specifier)
    ? O.some(normalised(`${folderOf(input.importer)}/${input.specifier}`))
    : O.flatMap(
        A.findFirst(
          input.packages,
          (one) => input.specifier === one.name || Str.startsWith(`${one.name}/`)(input.specifier)
        ),
        (one) =>
          O.map(
            O.filter(
              resolveExport({
                exports: one.exports,
                subpath: `.${Str.slice(Str.length(one.name))(input.specifier)}`
              }),
              P.isString
            ),
            (target) => normalised(`${one.dir}/${target}`)
          )
      )

/**
 * The web state file `specifier` opens from `importer`, among `states` (paths from the root): the file as resolved,
 * or with `.ts` or `.tsx` after it.
 *
 * @category getters
 */
export const stateFileOf = (input: {
  readonly importer: string
  readonly specifier: string
  readonly packages: ReadonlyArray<NamedPackage>
  readonly states: ReadonlyArray<string>
}): O.Option<string> =>
  O.flatMap(resolveModule(input), (path) =>
    A.findFirst([path, `${path}.ts`, `${path}.tsx`], (candidate) => A.contains(input.states, candidate))
  )

/**
 * The name a web state file is read whole under: its stem and `State`, `DraftState` for `Draft.state.ts`.
 *
 * **Example** (Naming the whole-module import for a state file)
 *
 * ```ts
 * import { wholeNameOf } from "./stateFilesCode.ts"
 *
 * wholeNameOf("packages/x/src/Draft.state.ts") // => "DraftState"
 * ```
 *
 * @category converting
 */
export const wholeNameOf = (stateFile: string): string =>
  `${A.headNonEmpty(Str.split(".")(A.lastNonEmpty(Str.split("/")(stateFile))))}State`

/**
 * The names of the machine a web state file does not export, in the decision's order.
 *
 * **Example** (The names of the machine a web state file does not export, in the decision's order)
 *
 * ```ts
 * import { missingNames } from "./stateFilesCode.ts"
 *
 * missingNames(["State", "update", "Draft"]) // => ["Message", "Intent", "initial"]
 * ```
 *
 * @category getters
 */
export const missingNames = (exported: ReadonlyArray<string>): ReadonlyArray<string> =>
  A.filter(machineNames, (name) => !A.contains(exported, name))

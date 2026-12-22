/**
 * What `laws imports` finds, as data: each way one import is wrong, what a repair had to leave for a person,
 * and the rule's own lines around them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The root barrel, or a folder of modules
 *
 * **Details**
 *
 * Which barrel an import came through: the package's root, or a folder of modules.
 *
 * @see {@link BarrelKind.Encoded} for the input alternatives `"RootBarrel"` and `"NestedBarrel"`
 * @category models
 */
export const BarrelKind = LiteralKit(["RootBarrel", "NestedBarrel"]).pipe(
  $I.annotate("BarrelKind", { description: "The root barrel, or a folder of modules" }),
  withStatics((schema) => ({
    /** The word each kind of barrel is printed as, at the head of its finding line. */
    barrelWords: schema.match({
      RootBarrel: () => "root-barrel",
      NestedBarrel: () => "nested-barrel"
    })
  }))
)

export type BarrelKind = typeof BarrelKind.Type

export declare namespace BarrelKind {
  /**
   * The encoded value of `BarrelKind`, written out.
   *
   * @see {@link BarrelKind} for the schema that distinguishes the cases `"RootBarrel"` and `"NestedBarrel"`
   * @category models
   */
  export type Encoded = "RootBarrel" | "NestedBarrel"
}

const kind = BarrelKind.pipe(S.annotateKey({ description: "The root barrel, or a folder of modules" }))
const source = S.String.pipe(S.annotateKey({ description: "The specifier the import names" }))
const imported = S.String.pipe(S.annotateKey({ description: "The name picked out of it" }))
const write = S.String.pipe(S.annotateKey({ description: "The import line to write instead" }))

/**
 * One way an import is not the house form
 *
 * **Details**
 *
 * The cases cover unknown paths, barrel imports, aliases, named imports, re-exports, dynamic imports, and test-relative, own-name, React and app-path specifiers.
 * Most carry the line or specifier to write instead.
 *
 * @see {@link ImportFault.Encoded} for the input alternatives including `UnknownPath.Encoded` and `BarrelBare.Encoded`
 * @category models
 */
export const ImportFault = S.TaggedUnion({
  UnknownPath: {
    source,
    package: S.String.pipe(S.annotateKey({ description: "The installed package that has no such path" }))
  },
  BarrelBare: { kind, source },
  BarrelWhole: { kind, source },
  BarrelModule: { kind, imported, source, write },
  BarrelFunction: { kind, imported },
  BarrelNoModule: {
    kind,
    imported,
    source,
    leaf: S.String.pipe(S.annotateKey({ description: "The path that would be its module, and is not one" }))
  },
  Alias: {
    source,
    local: S.String.pipe(S.annotateKey({ description: "The name the file gave the module" })),
    write,
    others: S.Array(S.String).pipe(S.annotateKey({ description: "Other names the module may take" }))
  },
  NamedImport: {
    imported,
    source,
    write,
    name: S.String.pipe(S.annotateKey({ description: "The module's name, to reach the value through" }))
  },
  ReExport: { source },
  DynamicImport: { source },
  TestRelative: { source, write: S.String.pipe(S.annotateKey({ description: "The package's name for the file" })) },
  OwnName: {
    source,
    write: S.String.pipe(
      S.annotateKey({
        description: "The relative path to the file the name resolves to, empty when it resolves to none"
      })
    )
  },
  ReactNamed: {
    imported: S.NonEmptyArray(S.String).pipe(S.annotateKey({ description: "The names picked out of it" })),
    source,
    write,
    name: S.String.pipe(S.annotateKey({ description: "The module's name, to reach the values through" }))
  },
  AppPath: { source, write: S.String.pipe(S.annotateKey({ description: "The specifier to write instead" })) }
}).pipe(
  $I.annotate("ImportFault", { description: "One way an import is not the house form" }),
  withStatics((schema) => ({
    /**
     * The sentence for one fault, ending with the line to write.
     *
     * @category rendering
     */
    faultSentence: schema.match({
      UnknownPath: (fault) => `unknown-path: "${fault.source}" is not a path of the installed ${fault.package}`,
      BarrelBare: (fault) =>
        `${BarrelKind.barrelWords(fault.kind)}: "${fault.source}" is a barrel. Import each module from its own path`,
      BarrelWhole: (fault) =>
        `${BarrelKind.barrelWords(fault.kind)}: "${fault.source}" is a barrel and cannot be imported whole. Import each module from its own path`,
      BarrelModule: (fault) =>
        `${BarrelKind.barrelWords(fault.kind)}: ${fault.imported} from "${fault.source}". Write: ${fault.write}`,
      BarrelFunction: (fault) =>
        `${BarrelKind.barrelWords(fault.kind)}: ${fault.imported} from "effect". Write: import { ${fault.imported} } from "effect/Function"`,
      BarrelNoModule: (fault) =>
        `${BarrelKind.barrelWords(fault.kind)}: ${fault.imported} from "${fault.source}", and "${fault.leaf}" is not a module. Find its module and import that`,
      Alias: (fault) =>
        `alias: "${fault.source}" as ${fault.local}. Write: ${fault.write}` +
        (A.isReadonlyArrayNonEmpty(fault.others) ? ` (or ${A.join(fault.others, ", ")})` : ""),
      NamedImport: (fault) =>
        `named-import: ${fault.imported} from "${fault.source}". Write: ${fault.write} and ${fault.name}.${fault.imported}`,
      ReExport: (fault) => `re-export from "${fault.source}", a barrel. Re-export from the module's own path`,
      DynamicImport: (fault) => `import("${fault.source}") loads a barrel. Load the module's own path`,
      TestRelative: (fault) =>
        `test-relative: "${fault.source}" is a file the package exports. Write: "${fault.write}" (imports.md, IM-4)`,
      OwnName: (fault) =>
        `own-name: "${fault.source}" is this package's own name. ` +
        (Str.isEmpty(fault.write)
          ? "Write the relative path to the file (imports.md, IM-5)"
          : `Write: "${fault.write}" (imports.md, IM-5)`),
      ReactNamed: (fault) =>
        `react-named: ${A.join(fault.imported, ", ")} from "${fault.source}". Write: ${fault.write} and ${fault.name}.${A.headNonEmpty(fault.imported)} (imports.md, IM-7)`,
      AppPath: (fault) =>
        `app-path: "${fault.source}". Write: "${fault.write}": from @/ without its extension when it leaves its folder, ./ with it beside (imports.md, IM-8)`
    })
  }))
)

export type ImportFault = typeof ImportFault.Type

export declare namespace ImportFault {
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"UnknownPath"`.
   *
   * @category models
   */
  export type UnknownPath = Extract<ImportFault, { readonly _tag: "UnknownPath" }>
  /**
   * The wire representation of the `UnknownPath` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownPath {
    /**
     * The `UnknownPath` case of `ImportFault` in its serialized form, with `source`, `package`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownPath"
      readonly source: string
      readonly package: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"BarrelBare"`.
   *
   * @category models
   */
  export type BarrelBare = Extract<ImportFault, { readonly _tag: "BarrelBare" }>
  /**
   * The wire representation of the `BarrelBare` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BarrelBare {
    /**
     * The `BarrelBare` case of `ImportFault` in its serialized form, with `source`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BarrelBare"
      readonly kind: BarrelKind.Encoded
      readonly source: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"BarrelWhole"`.
   *
   * @category models
   */
  export type BarrelWhole = Extract<ImportFault, { readonly _tag: "BarrelWhole" }>
  /**
   * The wire representation of the `BarrelWhole` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BarrelWhole {
    /**
     * The `BarrelWhole` case of `ImportFault` in its serialized form, with `source`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BarrelWhole"
      readonly kind: BarrelKind.Encoded
      readonly source: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"BarrelModule"`.
   *
   * @category models
   */
  export type BarrelModule = Extract<ImportFault, { readonly _tag: "BarrelModule" }>
  /**
   * The wire representation of the `BarrelModule` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BarrelModule {
    /**
     * The `BarrelModule` case of `ImportFault` in its serialized form, with `imported`, `source`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BarrelModule"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
      readonly source: string
      readonly write: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"BarrelFunction"`.
   *
   * @category models
   */
  export type BarrelFunction = Extract<ImportFault, { readonly _tag: "BarrelFunction" }>
  /**
   * The wire representation of the `BarrelFunction` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BarrelFunction {
    /**
     * The `BarrelFunction` case of `ImportFault` in its serialized form, with `imported`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BarrelFunction"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"BarrelNoModule"`.
   *
   * @category models
   */
  export type BarrelNoModule = Extract<ImportFault, { readonly _tag: "BarrelNoModule" }>
  /**
   * The wire representation of the `BarrelNoModule` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace BarrelNoModule {
    /**
     * The `BarrelNoModule` case of `ImportFault` in its serialized form, with `imported`, `source`, `leaf`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "BarrelNoModule"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
      readonly source: string
      readonly leaf: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"Alias"`.
   *
   * @category models
   */
  export type Alias = Extract<ImportFault, { readonly _tag: "Alias" }>
  /**
   * The wire representation of the `Alias` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Alias {
    /**
     * The `Alias` case of `ImportFault` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Alias"
      readonly source: string
      readonly local: string
      readonly write: string
      readonly others: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"NamedImport"`.
   *
   * @category models
   */
  export type NamedImport = Extract<ImportFault, { readonly _tag: "NamedImport" }>
  /**
   * The wire representation of the `NamedImport` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NamedImport {
    /**
     * The `NamedImport` case of `ImportFault` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NamedImport"
      readonly imported: string
      readonly source: string
      readonly write: string
      readonly name: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"ReExport"`. Read the decoded payload from `source`.
   *
   * @category models
   */
  export type ReExport = Extract<ImportFault, { readonly _tag: "ReExport" }>
  /**
   * The wire representation of the `ReExport` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ReExport {
    /**
     * The `ReExport` case of `ImportFault` in its serialized form, with `source`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReExport"
      readonly source: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"DynamicImport"`. Read the decoded payload from `source`.
   *
   * @category models
   */
  export type DynamicImport = Extract<ImportFault, { readonly _tag: "DynamicImport" }>
  /**
   * The wire representation of the `DynamicImport` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DynamicImport {
    /**
     * The `DynamicImport` case of `ImportFault` in its serialized form, with `source`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DynamicImport"
      readonly source: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"TestRelative"`.
   *
   * @category models
   */
  export type TestRelative = Extract<ImportFault, { readonly _tag: "TestRelative" }>
  /**
   * The wire representation of the `TestRelative` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TestRelative {
    /**
     * The `TestRelative` case of `ImportFault` in its serialized form, with `source`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TestRelative"
      readonly source: string
      readonly write: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"OwnName"`.
   *
   * @category models
   */
  export type OwnName = Extract<ImportFault, { readonly _tag: "OwnName" }>
  /**
   * The wire representation of the `OwnName` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace OwnName {
    /**
     * The `OwnName` case of `ImportFault` in its serialized form, with `source`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "OwnName"
      readonly source: string
      readonly write: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"ReactNamed"`.
   *
   * @category models
   */
  export type ReactNamed = Extract<ImportFault, { readonly _tag: "ReactNamed" }>
  /**
   * The wire representation of the `ReactNamed` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ReactNamed {
    /**
     * The `ReactNamed` case of `ImportFault` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReactNamed"
      readonly imported: A.NonEmptyReadonlyArray<string>
      readonly source: string
      readonly write: string
      readonly name: string
    }
  }
  /**
   * Narrows `ImportFault` to records whose `_tag` is `"AppPath"`.
   *
   * @category models
   */
  export type AppPath = Extract<ImportFault, { readonly _tag: "AppPath" }>
  /**
   * The wire representation of the `AppPath` case of `ImportFault` is available as `Encoded`.
   *
   * @category models
   */
  export namespace AppPath {
    /**
     * The `AppPath` case of `ImportFault` in its serialized form, with `source`, `write`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "AppPath"
      readonly source: string
      readonly write: string
    }
  }
  /**
   * The encoded form accepted by the `ImportFault` schema.
   *
   * @see {@link ImportFault} for the schema that distinguishes the cases including `UnknownPath.Encoded` and `BarrelBare.Encoded`
   * @category models
   */
  export type Encoded =
    | UnknownPath.Encoded
    | BarrelBare.Encoded
    | BarrelWhole.Encoded
    | BarrelModule.Encoded
    | BarrelFunction.Encoded
    | BarrelNoModule.Encoded
    | Alias.Encoded
    | NamedImport.Encoded
    | ReExport.Encoded
    | DynamicImport.Encoded
    | TestRelative.Encoded
    | OwnName.Encoded
    | ReactNamed.Encoded
    | AppPath.Encoded
}

/**
 * What a repair left for a person, and why
 *
 * @see {@link RepairLeft.Encoded} for the input alternatives including `SharedName.Encoded` and `Overlap.Encoded`
 * @category models
 */
export const RepairLeft = S.TaggedUnion({
  SharedName: {},
  Overlap: {},
  Commented: {},
  DeclaredAgain: {
    name: S.String.pipe(S.annotateKey({ description: "The name that is declared again inside the file" })),
    to: S.String.pipe(S.annotateKey({ description: "The name its uses should take" }))
  }
}).pipe(
  $I.annotate("RepairLeft", { description: "What a repair left for a person, and why" }),
  withStatics((schema) => ({
    /**
     * The sentence for what a repair left.
     *
     * @category rendering
     */
    leftSentence: schema.match({
      SharedName: () => "two modules would share one name: repair this file by hand",
      Overlap: () => "overlapping edits: repair this file by hand",
      Commented: () => "a comment inside a React import would be lost: repair this file by hand",
      DeclaredAgain: ({ name, to }) => `${name} is declared again inside the file: rename its uses to ${to} by hand`
    })
  }))
)

export type RepairLeft = typeof RepairLeft.Type

export declare namespace RepairLeft {
  /**
   * Narrows `RepairLeft` to records whose `_tag` is `"SharedName"`.
   *
   * @category models
   */
  export type SharedName = Extract<RepairLeft, { readonly _tag: "SharedName" }>
  /**
   * The wire representation of the `SharedName` case of `RepairLeft` is available as `Encoded`.
   *
   * @category models
   */
  export namespace SharedName {
    /**
     * The `SharedName` case of `RepairLeft` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "SharedName"
    }
  }
  /**
   * Narrows `RepairLeft` to records whose `_tag` is `"Overlap"`.
   *
   * @category models
   */
  export type Overlap = Extract<RepairLeft, { readonly _tag: "Overlap" }>
  /**
   * The wire representation of the `Overlap` case of `RepairLeft` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Overlap {
    /**
     * The `Overlap` case of `RepairLeft` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Overlap"
    }
  }
  /**
   * Narrows `RepairLeft` to records whose `_tag` is `"DeclaredAgain"`.
   *
   * @category models
   */
  export type DeclaredAgain = Extract<RepairLeft, { readonly _tag: "DeclaredAgain" }>
  /**
   * The wire representation of the `DeclaredAgain` case of `RepairLeft` is available as `Encoded`.
   *
   * @category models
   */
  export namespace DeclaredAgain {
    /**
     * The `DeclaredAgain` case of `RepairLeft` in its serialized form, with `name`, `to`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "DeclaredAgain"
      readonly name: string
      readonly to: string
    }
  }
  /**
   * Narrows `RepairLeft` to records whose `_tag` is `"Commented"`.
   *
   * @category models
   */
  export type Commented = Extract<RepairLeft, { readonly _tag: "Commented" }>
  /**
   * The wire representation of the `Commented` case of `RepairLeft` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Commented {
    /**
     * The `Commented` case of `RepairLeft` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Commented"
    }
  }
  /**
   * The encoded form accepted by the `RepairLeft` schema.
   *
   * @see {@link RepairLeft} for the schema that distinguishes the cases including `SharedName.Encoded` and `Overlap.Encoded`
   * @category models
   */
  export type Encoded = SharedName.Encoded | Overlap.Encoded | DeclaredAgain.Encoded | Commented.Encoded
}

const files = S.Int.pipe(S.annotateKey({ description: "How many files were read" }))
const file = S.String.pipe(S.annotateKey({ description: "The file, from the root" }))

/**
 * Every import in the house form, or each that is not
 *
 * **Details**
 *
 * What the rule says: what it wrote, every file in order, or a refusal and each fault and leftover with its place.
 *
 * @see {@link EffectImportsFinding.Encoded} for the input alternatives including `Wrote.Encoded` and `Held.Encoded`
 * @see {@link RepairLeft} for the problem left after an attempted repair
 * @see {@link ImportFault} for the import problem and its location
 * @category models
 */
export const EffectImportsFinding = S.TaggedUnion({
  Wrote: {
    changed: S.Int.pipe(S.annotateKey({ description: "How many files the repair changed" })),
    files
  },
  Held: { files },
  Refused: {
    problems: S.Int.pipe(S.annotateKey({ description: "How many faults and leftovers were found" })),
    files
  },
  Left: {
    file,
    left: RepairLeft.pipe(S.annotateKey({ description: "What the repair left in that file" }))
  },
  Fault: {
    file,
    line: S.Int.pipe(S.annotateKey({ description: "The line the import starts on, from 1" })),
    inComment: S.Boolean.pipe(S.annotateKey({ description: "Whether the import is an example in a comment" })),
    fault: ImportFault.pipe(S.annotateKey({ description: "What is wrong with it" }))
  }
}).pipe(
  $I.annotate("EffectImportsFinding", { description: "Every import in the house form, or each that is not" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    effectImportsSentence: schema.match({
      Wrote: ({ changed, files: read }) => out(`check-imports wrote ${changed} of ${read} files`),
      Held: ({ files: read }) =>
        out(`check-imports OK  ${read} files, every import by the path and the name its standard gives it`),
      Refused: ({ problems, files: read }) =>
        err(
          `check-imports FAIL  ${problems} in ${read} files (docs/standards/effect-imports.md, docs/standards/imports.md)`
        ),
      Left: ({ file: where, left }) => err(`  ${where}  ${RepairLeft.leftSentence(left)}`),
      Fault: ({ file: where, line, inComment, fault }) =>
        err(`  ${where}:${line}  ${inComment ? "in a comment, " : ""}${ImportFault.faultSentence(fault)}`)
    })
  }))
)

export type EffectImportsFinding = typeof EffectImportsFinding.Type

export declare namespace EffectImportsFinding {
  /**
   * Narrows `EffectImportsFinding` to records whose `_tag` is `"Wrote"`.
   *
   * @category models
   */
  export type Wrote = Extract<EffectImportsFinding, { readonly _tag: "Wrote" }>
  /**
   * The wire representation of the `Wrote` case of `EffectImportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Wrote {
    /**
     * The `Wrote` case of `EffectImportsFinding` in its serialized form, with `changed`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Wrote"
      readonly changed: number
      readonly files: number
    }
  }
  /**
   * Narrows `EffectImportsFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `files`.
   *
   * @category models
   */
  export type Held = Extract<EffectImportsFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `EffectImportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `EffectImportsFinding` in its serialized form, with `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly files: number
    }
  }
  /**
   * Narrows `EffectImportsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<EffectImportsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `EffectImportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `EffectImportsFinding` in its serialized form, with `problems`, `files`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problems: number
      readonly files: number
    }
  }
  /**
   * Narrows `EffectImportsFinding` to records whose `_tag` is `"Left"`.
   *
   * @category models
   */
  export type Left = Extract<EffectImportsFinding, { readonly _tag: "Left" }>
  /**
   * The wire representation of the `Left` case of `EffectImportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Left {
    /**
     * The `Left` case of `EffectImportsFinding` in its serialized form, with `file`, `left`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Left"
      readonly file: string
      readonly left: RepairLeft.Encoded
    }
  }
  /**
   * Narrows `EffectImportsFinding` to records whose `_tag` is `"Fault"`.
   *
   * @category models
   */
  export type Fault = Extract<EffectImportsFinding, { readonly _tag: "Fault" }>
  /**
   * The wire representation of the `Fault` case of `EffectImportsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Fault {
    /**
     * The `Fault` case of `EffectImportsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Fault"
      readonly file: string
      readonly line: number
      readonly inComment: boolean
      readonly fault: ImportFault.Encoded
    }
  }
  /**
   * The encoded form accepted by the `EffectImportsFinding` schema.
   *
   * @see {@link EffectImportsFinding} for the schema that distinguishes the cases including `Wrote.Encoded` and `Held.Encoded`
   * @category models
   */
  export type Encoded = Wrote.Encoded | Held.Encoded | Refused.Encoded | Left.Encoded | Fault.Encoded
}

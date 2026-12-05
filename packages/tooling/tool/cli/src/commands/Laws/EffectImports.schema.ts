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
 * Which barrel an import came through: the package's root, or a folder of modules.
 *
 * @category schemas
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

/** The decoded value of `BarrelKind`. */
export type BarrelKind = typeof BarrelKind.Type

/** The encoded value of `BarrelKind`, written out. */
export declare namespace BarrelKind {
  export type Encoded = "RootBarrel" | "NestedBarrel"
}

const kind = BarrelKind.pipe(S.annotateKey({ description: "The root barrel, or a folder of modules" }))
const source = S.String.pipe(S.annotateKey({ description: "The specifier the import names" }))
const imported = S.String.pipe(S.annotateKey({ description: "The name picked out of it" }))
const write = S.String.pipe(S.annotateKey({ description: "The import line to write instead" }))

/**
 * One way an import is wrong.
 *
 * @category schemas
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

/**
 * The decoded value of `ImportFault`.
 *
 * @category models
 */
export type ImportFault = typeof ImportFault.Type

/** The encoded value of `ImportFault`, written out, and each of its cases. */
export declare namespace ImportFault {
  export type UnknownPath = Extract<ImportFault, { readonly _tag: "UnknownPath" }>
  export namespace UnknownPath {
    export interface Encoded {
      readonly _tag: "UnknownPath"
      readonly source: string
      readonly package: string
    }
  }
  export type BarrelBare = Extract<ImportFault, { readonly _tag: "BarrelBare" }>
  export namespace BarrelBare {
    export interface Encoded {
      readonly _tag: "BarrelBare"
      readonly kind: BarrelKind.Encoded
      readonly source: string
    }
  }
  export type BarrelWhole = Extract<ImportFault, { readonly _tag: "BarrelWhole" }>
  export namespace BarrelWhole {
    export interface Encoded {
      readonly _tag: "BarrelWhole"
      readonly kind: BarrelKind.Encoded
      readonly source: string
    }
  }
  export type BarrelModule = Extract<ImportFault, { readonly _tag: "BarrelModule" }>
  export namespace BarrelModule {
    export interface Encoded {
      readonly _tag: "BarrelModule"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
      readonly source: string
      readonly write: string
    }
  }
  export type BarrelFunction = Extract<ImportFault, { readonly _tag: "BarrelFunction" }>
  export namespace BarrelFunction {
    export interface Encoded {
      readonly _tag: "BarrelFunction"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
    }
  }
  export type BarrelNoModule = Extract<ImportFault, { readonly _tag: "BarrelNoModule" }>
  export namespace BarrelNoModule {
    export interface Encoded {
      readonly _tag: "BarrelNoModule"
      readonly kind: BarrelKind.Encoded
      readonly imported: string
      readonly source: string
      readonly leaf: string
    }
  }
  export type Alias = Extract<ImportFault, { readonly _tag: "Alias" }>
  export namespace Alias {
    export interface Encoded {
      readonly _tag: "Alias"
      readonly source: string
      readonly local: string
      readonly write: string
      readonly others: ReadonlyArray<string>
    }
  }
  export type NamedImport = Extract<ImportFault, { readonly _tag: "NamedImport" }>
  export namespace NamedImport {
    export interface Encoded {
      readonly _tag: "NamedImport"
      readonly imported: string
      readonly source: string
      readonly write: string
      readonly name: string
    }
  }
  export type ReExport = Extract<ImportFault, { readonly _tag: "ReExport" }>
  export namespace ReExport {
    export interface Encoded {
      readonly _tag: "ReExport"
      readonly source: string
    }
  }
  export type DynamicImport = Extract<ImportFault, { readonly _tag: "DynamicImport" }>
  export namespace DynamicImport {
    export interface Encoded {
      readonly _tag: "DynamicImport"
      readonly source: string
    }
  }
  export type TestRelative = Extract<ImportFault, { readonly _tag: "TestRelative" }>
  export namespace TestRelative {
    export interface Encoded {
      readonly _tag: "TestRelative"
      readonly source: string
      readonly write: string
    }
  }
  export type OwnName = Extract<ImportFault, { readonly _tag: "OwnName" }>
  export namespace OwnName {
    export interface Encoded {
      readonly _tag: "OwnName"
      readonly source: string
      readonly write: string
    }
  }
  export type ReactNamed = Extract<ImportFault, { readonly _tag: "ReactNamed" }>
  export namespace ReactNamed {
    export interface Encoded {
      readonly _tag: "ReactNamed"
      readonly imported: A.NonEmptyReadonlyArray<string>
      readonly source: string
      readonly write: string
      readonly name: string
    }
  }
  export type AppPath = Extract<ImportFault, { readonly _tag: "AppPath" }>
  export namespace AppPath {
    export interface Encoded {
      readonly _tag: "AppPath"
      readonly source: string
      readonly write: string
    }
  }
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
 * What a repair could not do and left for a person.
 *
 * @category schemas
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

/**
 * The decoded value of `RepairLeft`.
 *
 * @category models
 */
export type RepairLeft = typeof RepairLeft.Type

/** The encoded value of `RepairLeft`, written out, and each of its cases. */
export declare namespace RepairLeft {
  export type SharedName = Extract<RepairLeft, { readonly _tag: "SharedName" }>
  export namespace SharedName {
    export interface Encoded {
      readonly _tag: "SharedName"
    }
  }
  export type Overlap = Extract<RepairLeft, { readonly _tag: "Overlap" }>
  export namespace Overlap {
    export interface Encoded {
      readonly _tag: "Overlap"
    }
  }
  export type DeclaredAgain = Extract<RepairLeft, { readonly _tag: "DeclaredAgain" }>
  export namespace DeclaredAgain {
    export interface Encoded {
      readonly _tag: "DeclaredAgain"
      readonly name: string
      readonly to: string
    }
  }
  export type Commented = Extract<RepairLeft, { readonly _tag: "Commented" }>
  export namespace Commented {
    export interface Encoded {
      readonly _tag: "Commented"
    }
  }
  export type Encoded = SharedName.Encoded | Overlap.Encoded | DeclaredAgain.Encoded | Commented.Encoded
}

const files = S.Int.pipe(S.annotateKey({ description: "How many files were read" }))
const file = S.String.pipe(S.annotateKey({ description: "The file, from the root" }))

/**
 * What the rule says: what it wrote, every file in order, or a refusal and each fault and leftover with its place.
 *
 * @category schemas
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

/**
 * The decoded value of `EffectImportsFinding`.
 *
 * @category models
 */
export type EffectImportsFinding = typeof EffectImportsFinding.Type

/** The encoded value of `EffectImportsFinding`, written out, and each of its cases. */
export declare namespace EffectImportsFinding {
  export type Wrote = Extract<EffectImportsFinding, { readonly _tag: "Wrote" }>
  export namespace Wrote {
    export interface Encoded {
      readonly _tag: "Wrote"
      readonly changed: number
      readonly files: number
    }
  }
  export type Held = Extract<EffectImportsFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly files: number
    }
  }
  export type Refused = Extract<EffectImportsFinding, { readonly _tag: "Refused" }>
  export namespace Refused {
    export interface Encoded {
      readonly _tag: "Refused"
      readonly problems: number
      readonly files: number
    }
  }
  export type Left = Extract<EffectImportsFinding, { readonly _tag: "Left" }>
  export namespace Left {
    export interface Encoded {
      readonly _tag: "Left"
      readonly file: string
      readonly left: RepairLeft.Encoded
    }
  }
  export type Fault = Extract<EffectImportsFinding, { readonly _tag: "Fault" }>
  export namespace Fault {
    export interface Encoded {
      readonly _tag: "Fault"
      readonly file: string
      readonly line: number
      readonly inComment: boolean
      readonly fault: ImportFault.Encoded
    }
  }
  export type Encoded = Wrote.Encoded | Held.Encoded | Refused.Encoded | Left.Encoded | Fault.Encoded
}

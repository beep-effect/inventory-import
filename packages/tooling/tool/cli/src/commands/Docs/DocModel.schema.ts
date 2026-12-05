/**
 * The documentation model: one record for each module and one for each export, with its sections, titled examples,
 * resolved links, category, module kind and form. `bun run beep docs model` writes it, and the laws, the stale queue
 * and the reference site read it.
 *
 * **Details**
 *
 * A port of the JSON model of Effect's `@effect/jsdocs` (`JSDocModel` and `JSDocApi`), with this repository's
 * additions:
 *
 * - a module record with its doc block split into sections, where Effect keeps the raw text;
 * - a record for each overload of a dual, each with its form and its own lead and examples;
 * - a schema and its type twin as one record, the twin listed on its value;
 * - the `kind` facet (the file's kind, from the registry of kinds) and the `form` facet (the declaration's syntax);
 * - the role as a closed `category` of thirteen values, beside the tag as written;
 * - the annotation fields of a schema, the ontology pointer among them;
 * - every inline `{@link}` of a block, resolved, beside the links of its `@see` tags.
 *
 * Departures from Effect's model: Effect's record `kind` is `scope` here, since `kind` is the file's kind; the
 * description's `short` is `lead`; `@since` and `@stability` are not read, since both tags are refused until a
 * package is versioned; the files list is the modules list; an example keeps its fence's language and info string,
 * where Effect allows only a TypeScript fence; the prose keeps each inline link as written, where Effect renders it as
 * code, since the links are listed beside it; and an absent value is `null` in the JSON throughout.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import { KindEnding } from "../Laws/Kinds.schema.ts"

/**
 * The role of an export in its module: the closed list of thirteen values.
 *
 * **Details**
 *
 * `models`, `errors`, `services`, `layers` and `properties` are generated from the declaration; `programs` and
 * `constants` are generated where the initializer decides and written elsewhere; `constructors`, `getters`,
 * `predicates`, `combinators`, `converting` and `formatting` are written on functions.
 *
 * @category models
 */
// literal-case: the @category words people write in doc comments
export const DocCategory = LiteralKit([
  "models",
  "errors",
  "services",
  "layers",
  "properties",
  "programs",
  "constructors",
  "getters",
  "predicates",
  "combinators",
  "converting",
  "formatting",
  "constants"
]).pipe(
  $I.annotate("DocCategory", {
    description: "The role of an export in its module, one of the thirteen values of the closed list"
  })
)

/**
 * The decoded value of `DocCategory`.
 *
 * @category models
 */
export type DocCategory = typeof DocCategory.Type

/**
 * `DocCategory` as it is written.
 *
 * @category models
 */
export declare namespace DocCategory {
  export type Encoded =
    | "models"
    | "errors"
    | "services"
    | "layers"
    | "properties"
    | "programs"
    | "constructors"
    | "getters"
    | "predicates"
    | "combinators"
    | "converting"
    | "formatting"
    | "constants"
}

/**
 * Where a record's category comes from: generated from the declaration, or written as a `@category` tag.
 *
 * @category models
 */
export const DocCategorySource = LiteralKit(["Generated", "Written"]).pipe(
  $I.annotate("DocCategorySource", {
    description: "Whether a category was generated from the declaration or written as a `@category` tag"
  })
)

/**
 * The decoded value of `DocCategorySource`.
 *
 * @category models
 */
export type DocCategorySource = typeof DocCategorySource.Type

/**
 * `DocCategorySource` as it is written.
 *
 * @category models
 */
export declare namespace DocCategorySource {
  export type Encoded = "Generated" | "Written"
}

/**
 * The syntax of a declaration: a class, a function, a dual, a type, an interface, a namespace, a schema or a
 * constant.
 *
 * @category models
 */
export const DocForm = LiteralKit([
  "Class",
  "Function",
  "Dual",
  "Type",
  "Interface",
  "Namespace",
  "Schema",
  "Constant"
]).pipe(
  $I.annotate("DocForm", {
    description: "The syntax of a declaration: class, function, dual, type, interface, namespace, schema or constant"
  }),
  withStatics((schema) => ({
    /**
     * The word a refusal prints for a form, as it read before the members were PascalCase.
     *
     * @category models
     */
    docFormWords: schema.match({
      Class: () => "class",
      Function: () => "function",
      Dual: () => "dual",
      Type: () => "type",
      Interface: () => "interface",
      Namespace: () => "namespace",
      Schema: () => "schema",
      Constant: () => "constant"
    })
  }))
)

/**
 * The decoded value of `DocForm`.
 *
 * @category models
 */
export type DocForm = typeof DocForm.Type

/**
 * `DocForm` as it is written.
 *
 * @category models
 */
export declare namespace DocForm {
  export type Encoded = "Class" | "Function" | "Dual" | "Type" | "Interface" | "Namespace" | "Schema" | "Constant"
}

/**
 * The kind of the file a record is in: an ending the registry of kinds knows, or `module` for a library file named
 * for its module.
 *
 * @category models
 */
// literal-case: file endings, as KindEnding's are, and module
export const DocModuleKind = LiteralKit([...KindEnding.literals, "module"]).pipe(
  $I.annotate("DocModuleKind", {
    description: "The kind of a file: an ending the registry of kinds knows, or module for a library file"
  }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)

/**
 * The decoded value of `DocModuleKind`.
 *
 * @category models
 */
export type DocModuleKind = typeof DocModuleKind.Type

/**
 * `DocModuleKind` as it is written.
 *
 * @category models
 */
export declare namespace DocModuleKind {
  export type Encoded = KindEnding.Encoded | "module"
}

/**
 * Where a record sits: a declaration at the root of its module, a namespace, a declaration inside a namespace, or a
 * member of a declaration. Effect's model calls this the record's `kind`.
 *
 * @category models
 */
export const DocScope = LiteralKit(["RootDeclaration", "Namespace", "NamespaceDeclaration", "Member"]).pipe(
  $I.annotate("DocScope", {
    description: "Where a record sits: a root declaration, a namespace, a declaration in a namespace, or a member"
  })
)

/**
 * The decoded value of `DocScope`.
 *
 * @category models
 */
export type DocScope = typeof DocScope.Type

/**
 * `DocScope` as it is written.
 *
 * @category models
 */
export declare namespace DocScope {
  export type Encoded = "RootDeclaration" | "Namespace" | "NamespaceDeclaration" | "Member"
}

/**
 * Whether an export is a value or a type.
 *
 * @category models
 */
export const DocBucket = LiteralKit(["Value", "Type"]).pipe(
  $I.annotate("DocBucket", { description: "Whether an export is a value or a type" })
)

/**
 * The decoded value of `DocBucket`.
 *
 * @category models
 */
export type DocBucket = typeof DocBucket.Type

/**
 * `DocBucket` as it is written.
 *
 * @category models
 */
export declare namespace DocBucket {
  export type Encoded = "Value" | "Type"
}

/**
 * The form of one call signature of a dual: data-first takes the data and answers directly, data-last takes the
 * other arguments and answers a function of the data.
 *
 * @category models
 */
export const DocOverloadForm = LiteralKit(["DataFirst", "DataLast"]).pipe(
  $I.annotate("DocOverloadForm", {
    description: "The form of one call signature: data-first answers directly, data-last answers a function"
  })
)

/**
 * The decoded value of `DocOverloadForm`.
 *
 * @category models
 */
export type DocOverloadForm = typeof DocOverloadForm.Type

/**
 * `DocOverloadForm` as it is written.
 *
 * @category models
 */
export declare namespace DocOverloadForm {
  export type Encoded = "DataFirst" | "DataLast"
}

/**
 * The syntax of a twin: the `type` alias, the `interface` or the `namespace` that shares a value's name.
 *
 * @category models
 */
export const DocTwinForm = LiteralKit(["Type", "Interface", "Namespace"]).pipe(
  $I.annotate("DocTwinForm", {
    description: "The syntax of a twin: the type alias, interface or namespace that shares a value's name"
  })
)

/**
 * The decoded value of `DocTwinForm`.
 *
 * @category models
 */
export type DocTwinForm = typeof DocTwinForm.Type

/**
 * `DocTwinForm` as it is written.
 *
 * @category models
 */
export declare namespace DocTwinForm {
  export type Encoded = "Type" | "Interface" | "Namespace"
}

/**
 * Which helper points a schema at the ontology: `aboutClass`, `aboutProperty`, `aboutScheme` or `aboutPath`.
 *
 * @category models
 */
export const DocAboutVia = LiteralKit(["Class", "Property", "Scheme", "Path"]).pipe(
  $I.annotate("DocAboutVia", {
    description: "The helper that points a schema at the ontology: aboutClass, aboutProperty, aboutScheme or aboutPath"
  })
)

/**
 * The decoded value of `DocAboutVia`.
 *
 * @category models
 */
export type DocAboutVia = typeof DocAboutVia.Type

/**
 * `DocAboutVia` as it is written.
 *
 * @category models
 */
export declare namespace DocAboutVia {
  export type Encoded = "Class" | "Property" | "Scheme" | "Path"
}

/**
 * How an export is imported: a namespace of a barrel, a name from a barrel, or a name from its own module.
 *
 * @category models
 */
export const DocImportStyle = LiteralKit(["NamespaceBarrel", "NamedBarrel", "NamedModule"]).pipe(
  $I.annotate("DocImportStyle", {
    description: "How an export is imported: a barrel's namespace, a name from a barrel, or a name from its module"
  })
)

/**
 * The decoded value of `DocImportStyle`.
 *
 * @category models
 */
export type DocImportStyle = typeof DocImportStyle.Type

/**
 * `DocImportStyle` as it is written.
 *
 * @category models
 */
export declare namespace DocImportStyle {
  export type Encoded = "NamespaceBarrel" | "NamedBarrel" | "NamedModule"
}

/**
 * Why a link resolved to no export: no export has its name, or more than one does.
 *
 * @category models
 */
export const DocUnresolvedReason = LiteralKit(["NotFound", "Ambiguous"]).pipe(
  $I.annotate("DocUnresolvedReason", {
    description: "Why a link resolved to no export: none has its name, or more than one does"
  })
)

/**
 * The decoded value of `DocUnresolvedReason`.
 *
 * @category models
 */
export type DocUnresolvedReason = typeof DocUnresolvedReason.Type

/**
 * `DocUnresolvedReason` as it is written.
 *
 * @category models
 */
export declare namespace DocUnresolvedReason {
  export type Encoded = "NotFound" | "Ambiguous"
}

// Two offsets in order. A pair drawn at random and then checked is out of order half the time, and a model holds many
// of them, so a test's draw ran out: a stretch is drawn as a start and a length instead.
const OrderedOffsets = S.Tuple([
  S.Natural.pipe(S.annotateKey({ description: "Where the stretch starts, as a character offset" })),
  S.Natural.pipe(S.annotateKey({ description: "The offset after its last character" }))
])
  .check(
    S.makeFilter((range: readonly [number, number]) => range[0] <= range[1], {
      expected: "a stretch that starts at or before it ends"
    })
  )
  .pipe(
    withStatics((schema) => ({
      is: S.is(schema)
    }))
  )

class DrawnRange extends S.Opaque<DrawnRange, { readonly brand: unique symbol }>()(
  S.Struct({ start: S.Natural, length: S.Natural }).pipe(
    $I.annotate("DrawnRange", { description: "A stretch drawn for a test: its start and its length" })
  )
) {}

/**
 * A stretch of a file, as two character offsets: where it starts and the offset after its last character.
 *
 * @category models
 */
export const DocRange = S.declare(OrderedOffsets.is, {
  expected: "a stretch that starts at or before it ends",
  toCodecArbitrary: () =>
    S.link<readonly [number, number]>()(DrawnRange, {
      decode: SchemaGetter.transform((drawn: DrawnRange): readonly [number, number] => [
        drawn.start,
        drawn.start + drawn.length
      ]),
      encode: SchemaGetter.forbiddenEncoding
    }),
  toEquivalence: () => (self, that) => self[0] === that[0] && self[1] === that[1]
}).pipe($I.annotate("DocRange", { description: "A stretch of a file as a start and an end character offset" }))

/**
 * The decoded value of `DocRange`.
 *
 * @category models
 */
export type DocRange = typeof DocRange.Type

/**
 * `DocRange` as it is written.
 *
 * @category models
 */
export declare namespace DocRange {
  export type Encoded = readonly [number, number]
}

/**
 * The sections of a doc block, in their order: the lead, **When to use**, **Details** and **Gotchas**. A section the
 * block does not have is absent, and so is the lead of an export with no block.
 *
 * @category models
 */
export class DocSections extends S.Opaque<DocSections, { readonly brand: unique symbol }>()(
  S.Struct({
    lead: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The lead: the block's first paragraph, absent when there is no block" }),
      S.OptionFromNullOr
    ),
    whenToUse: S.NonEmptyString.pipe(S.annotateKey({ description: "The **When to use** section" }), S.OptionFromNullOr),
    details: S.NonEmptyString.pipe(S.annotateKey({ description: "The **Details** section" }), S.OptionFromNullOr),
    gotchas: S.NonEmptyString.pipe(S.annotateKey({ description: "The **Gotchas** section" }), S.OptionFromNullOr)
  }).pipe(
    $I.annotate("DocSections", {
      description: "The sections of a doc block: the lead, When to use, Details and Gotchas"
    })
  )
) {}

/**
 * `DocSections` as it is written.
 *
 * @category models
 */
export declare namespace DocSections {
  export interface Encoded {
    readonly lead: string | null
    readonly whenToUse: string | null
    readonly details: string | null
    readonly gotchas: string | null
  }
}

/**
 * One titled example of a doc block: **Example** (Title), the prose under it, and its fence with the fence's language
 * and info string (`ts`, or `ts check` for a fence that is type-checked and not run).
 *
 * @category models
 */
export class DocExample extends S.Opaque<DocExample, { readonly brand: unique symbol }>()(
  S.Struct({
    title: S.NonEmptyString.pipe(S.annotateKey({ description: "The title in **Example** (Title)" })),
    body: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The prose between the title and the fence, when there is some" }),
      S.OptionFromNullOr
    ),
    language: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The fence's language, the first word of its info string; absent on a bare fence" }),
      S.OptionFromNullOr
    ),
    info: S.NonEmptyString.pipe(
      S.annotateKey({
        description: "The fence's info string as written, such as ts or ts check; absent on a bare fence"
      }),
      S.OptionFromNullOr
    ),
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "The code of the fence, without the fence lines" }))
  }).pipe(
    $I.annotate("DocExample", {
      description: "One titled example: its title, its prose, its fence's language and info string, and its code"
    })
  )
) {}

/**
 * `DocExample` as it is written.
 *
 * @category models
 */
export declare namespace DocExample {
  export interface Encoded {
    readonly title: string
    readonly body: string | null
    readonly language: string | null
    readonly info: string | null
    readonly code: string
  }
}

/**
 * The declaration the type-checker resolved a link's name to: its file and its stretch.
 *
 * @category models
 */
export class DocLinkSymbol extends S.Opaque<DocLinkSymbol, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The declaration's file, from the repository's root" })),
    range: DocRange.pipe(S.annotateKey({ description: "The declaration's stretch of the file" }))
  }).pipe(
    $I.annotate("DocLinkSymbol", { description: "The declaration a link's name resolves to: its file and stretch" })
  )
) {}

/**
 * `DocLinkSymbol` as it is written.
 *
 * @category models
 */
export declare namespace DocLinkSymbol {
  export interface Encoded {
    readonly file: string
    readonly range: DocRange.Encoded
  }
}

/**
 * A link's target in the model: the record it resolved to, or why it resolved to none, with the records whose name
 * it might mean.
 *
 * @category models
 */
export const DocLinkResolution = S.TaggedUnion({
  Resolved: {
    apiId: S.NonEmptyString.pipe(S.annotateKey({ description: "The id of the record the link resolved to" })),
    apiFqn: S.NonEmptyString.pipe(S.annotateKey({ description: "That record's fully qualified name" }))
  },
  Unresolved: {
    reason: DocUnresolvedReason.pipe(S.annotateKey({ description: "Why no record was found" })),
    candidates: S.Array(S.NonEmptyString.annotateKey({ description: "The id of a record the link might mean" })).pipe(
      S.annotateKey({ description: "The records the link might mean, empty when none has its name" })
    )
  }
}).pipe(
  $I.annotate("DocLinkResolution", {
    description: "A link resolved to a record, or unresolved with the reason and the candidates"
  })
)

/**
 * The decoded value of `DocLinkResolution`.
 *
 * @category models
 */
export type DocLinkResolution = typeof DocLinkResolution.Type

/**
 * `DocLinkResolution` as it is written.
 *
 * @category models
 */
export declare namespace DocLinkResolution {
  export type Resolved = Extract<DocLinkResolution, { readonly _tag: "Resolved" }>
  export namespace Resolved {
    export interface Encoded {
      readonly _tag: "Resolved"
      readonly apiId: string
      readonly apiFqn: string
    }
  }
  export type Unresolved = Extract<DocLinkResolution, { readonly _tag: "Unresolved" }>
  export namespace Unresolved {
    export interface Encoded {
      readonly _tag: "Unresolved"
      readonly reason: DocUnresolvedReason.Encoded
      readonly candidates: ReadonlyArray<string>
    }
  }
  export type Encoded = Resolved.Encoded | Unresolved.Encoded
}

/**
 * One inline link of a block, `@link` in braces: its text as written, its target and display text, where it is, the
 * declaration the type-checker resolved its name to, and the record it resolved to in the model.
 *
 * @category models
 */
export class DocLink extends S.Opaque<DocLink, { readonly brand: unique symbol }>()(
  S.Struct({
    raw: S.NonEmptyString.pipe(S.annotateKey({ description: "The link as written, braces included" })),
    target: S.NonEmptyString.pipe(S.annotateKey({ description: "The name the link points at" })),
    text: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The display text after a bar, when there is one" }),
      S.OptionFromNullOr
    ),
    range: DocRange.pipe(S.annotateKey({ description: "Where the link is in its file" }), S.OptionFromNullOr),
    symbol: DocLinkSymbol.pipe(
      S.annotateKey({ description: "The declaration the type-checker resolved the name to, when it did" }),
      S.OptionFromNullOr
    ),
    resolution: DocLinkResolution.pipe(S.annotateKey({ description: "The record the link resolved to, or why none" }))
  }).pipe(
    $I.annotate("DocLink", {
      description: "One {@link} of a block: as written, its target, the declaration and the record it resolves to"
    })
  )
) {}

/**
 * `DocLink` as it is written.
 *
 * @category models
 */
export declare namespace DocLink {
  export interface Encoded {
    readonly raw: string
    readonly target: string
    readonly text: string | null
    readonly range: DocRange.Encoded | null
    readonly symbol: DocLinkSymbol.Encoded | null
    readonly resolution: DocLinkResolution.Encoded
  }
}

/**
 * One `@see` tag: its text and the links in it.
 *
 * @category models
 */
export class DocSeeTag extends S.Opaque<DocSeeTag, { readonly brand: unique symbol }>()(
  S.Struct({
    text: S.NonEmptyString.pipe(S.annotateKey({ description: "The tag's text after @see" })),
    links: S.Array(DocLink).pipe(S.annotateKey({ description: "The links in the text" }))
  }).pipe($I.annotate("DocSeeTag", { description: "One `@see` tag: its text and its links" }))
) {}

/**
 * `DocSeeTag` as it is written.
 *
 * @category models
 */
export declare namespace DocSeeTag {
  export interface Encoded {
    readonly text: string
    readonly links: ReadonlyArray<DocLink.Encoded>
  }
}

/**
 * The tags of a block as written: `@category` (whatever its value), `@deprecated` and `@default`.
 *
 * @category models
 */
export class DocTags extends S.Opaque<DocTags, { readonly brand: unique symbol }>()(
  S.Struct({
    extraCategories: S.String.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "Any category tags after the first, in source order" })
    ),
    category: S.String.pipe(
      S.annotateKey({ description: "The @category value as written, in or out of the closed list" }),
      S.OptionFromNullOr
    ),
    deprecated: S.String.pipe(
      S.annotateKey({ description: "The @deprecated text, empty when the tag has none" }),
      S.OptionFromNullOr
    ),
    default: S.NonEmptyString.pipe(S.annotateKey({ description: "The @default value of a member" }), S.OptionFromNullOr)
  }).pipe(
    $I.annotate("DocTags", { description: "A block's tags as written: `@category`, `@deprecated` and `@default`" })
  )
) {}

/**
 * `DocTags` as it is written.
 *
 * @category models
 */
export declare namespace DocTags {
  export interface Encoded {
    readonly extraCategories?: ReadonlyArray<string>
    readonly category: string | null
    readonly deprecated: string | null
    readonly default: string | null
  }
}

/**
 * A record's role from the closed list, and whether it was generated or written.
 *
 * @category models
 */
export class DocCategoryFacet extends S.Opaque<DocCategoryFacet, { readonly brand: unique symbol }>()(
  S.Struct({
    role: DocCategory.pipe(S.annotateKey({ description: "The role, one of the closed list" })),
    from: DocCategorySource.pipe(S.annotateKey({ description: "Whether it was generated or written" }))
  }).pipe(
    $I.annotate("DocCategoryFacet", {
      description: "A record's role from the closed list, and whether it was generated or written"
    })
  )
) {}

/**
 * `DocCategoryFacet` as it is written.
 *
 * @category models
 */
export declare namespace DocCategoryFacet {
  export interface Encoded {
    readonly role: DocCategory.Encoded
    readonly from: DocCategorySource.Encoded
  }
}

/**
 * Where a record is declared: its file, its path of names and indexes from the file's root, and its stretch.
 *
 * @category models
 */
export class DocSource extends S.Opaque<DocSource, { readonly brand: unique symbol }>()(
  S.Struct({
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file, from the repository's root" })),
    path: S.Array(S.Union([S.NonEmptyString, S.Natural]).annotateKey({ description: "A name or an index" })).pipe(
      S.annotateKey({ description: "The names and indexes that lead from the file's root to the declaration" })
    ),
    range: DocRange.pipe(S.annotateKey({ description: "The declaration's stretch of the file" }))
  }).pipe($I.annotate("DocSource", { description: "Where a record is declared: its file, its path and its stretch" }))
) {}

/**
 * `DocSource` as it is written.
 *
 * @category models
 */
export declare namespace DocSource {
  export interface Encoded {
    readonly file: string
    readonly path: ReadonlyArray<string | number>
    readonly range: DocRange.Encoded
  }
}

/**
 * The import line that brings an export into scope, and how the export is then named.
 *
 * @category models
 */
export class DocImportGuidance extends S.Opaque<DocImportGuidance, { readonly brand: unique symbol }>()(
  S.Struct({
    style: DocImportStyle.pipe(S.annotateKey({ description: "How the export is imported" })),
    importDeclaration: S.NonEmptyString.pipe(S.annotateKey({ description: "The import line" })),
    usage: S.NonEmptyString.pipe(S.annotateKey({ description: "How the export is named after that import" }))
  }).pipe(
    $I.annotate("DocImportGuidance", {
      description: "The import line for an export, and how the export is named after it"
    })
  )
) {}

/**
 * `DocImportGuidance` as it is written.
 *
 * @category models
 */
export declare namespace DocImportGuidance {
  export interface Encoded {
    readonly style: DocImportStyle.Encoded
    readonly importDeclaration: string
    readonly usage: string
  }
}

/**
 * One call signature of a dual with its own short block: its index, its form, its text, the line that names its
 * form and the example in that form.
 *
 * @category models
 */
export class DocOverload extends S.Opaque<DocOverload, { readonly brand: unique symbol }>()(
  S.Struct({
    index: S.Natural.pipe(S.annotateKey({ description: "The signature's place among the export's, from 0" })),
    form: DocOverloadForm.pipe(S.annotateKey({ description: "Whether the signature is data-first or data-last" })),
    signature: S.NonEmptyString.pipe(S.annotateKey({ description: "The signature as the type-checker prints it" })),
    lead: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The signature's own lead, which names its form; absent with no block" }),
      S.OptionFromNullOr
    ),
    examples: S.Array(DocExample).pipe(S.annotateKey({ description: "The examples in the signature's own block" })),
    range: DocRange.pipe(S.annotateKey({ description: "The signature's stretch of the file" }))
  }).pipe(
    $I.annotate("DocOverload", {
      description: "One call signature of a dual: its index, form, text, lead and examples"
    })
  )
) {}

/**
 * `DocOverload` as it is written.
 *
 * @category models
 */
export declare namespace DocOverload {
  export interface Encoded {
    readonly index: number
    readonly form: DocOverloadForm.Encoded
    readonly signature: string
    readonly lead: string | null
    readonly examples: ReadonlyArray<DocExample.Encoded>
    readonly range: DocRange.Encoded
  }
}

/**
 * A twin folded into its value's record: the `type`, `interface` or `namespace` of the same name, its text, where it
 * is, and whether it carries a block, which it need not.
 *
 * @category models
 */
export class DocTwin extends S.Opaque<DocTwin, { readonly brand: unique symbol }>()(
  S.Struct({
    form: DocTwinForm.pipe(S.annotateKey({ description: "The twin's syntax: type, interface or namespace" })),
    signature: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The twin's text as the type-checker prints it" }),
      S.OptionFromNullOr
    ),
    source: DocSource.pipe(S.annotateKey({ description: "Where the twin is declared" })),
    hasBlock: S.Boolean.pipe(S.annotateKey({ description: "Whether the twin carries a doc block of its own" }))
  }).pipe(
    $I.annotate("DocTwin", {
      description: "A type, interface or namespace folded into the record of the value it shares a name with"
    })
  )
) {}

/**
 * `DocTwin` as it is written.
 *
 * @category models
 */
export declare namespace DocTwin {
  export interface Encoded {
    readonly form: DocTwinForm.Encoded
    readonly signature: string | null
    readonly source: DocSource.Encoded
    readonly hasBlock: boolean
  }
}

/**
 * The ontology term a schema's annotation points at, and the helper that points it.
 *
 * @category models
 */
export class DocAbout extends S.Opaque<DocAbout, { readonly brand: unique symbol }>()(
  S.Struct({
    via: DocAboutVia.pipe(S.annotateKey({ description: "The helper that points at the term" })),
    term: S.NonEmptyString.pipe(S.annotateKey({ description: "The term as written, a compact IRI such as inv:Item" }))
  }).pipe($I.annotate("DocAbout", { description: "The ontology term a schema points at, and the helper" }))
) {}

/**
 * `DocAbout` as it is written.
 *
 * @category models
 */
export declare namespace DocAbout {
  export interface Encoded {
    readonly via: DocAboutVia.Encoded
    readonly term: string
  }
}

/**
 * The annotation of a schema or a block as its source writes it: `identifier`, `title`, `description`, the source
 * text of each of its `examples` and of its `default`, and its ontology pointer.
 *
 * @category models
 */
export class DocAnnotations extends S.Opaque<DocAnnotations, { readonly brand: unique symbol }>()(
  S.Struct({
    identifier: S.NonEmptyString.pipe(S.annotateKey({ description: "The identifier" }), S.OptionFromNullOr),
    title: S.NonEmptyString.pipe(S.annotateKey({ description: "The title" }), S.OptionFromNullOr),
    description: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The description, the summary a block's lead is written from" }),
      S.OptionFromNullOr
    ),
    examples: S.Array(S.NonEmptyString.annotateKey({ description: "The source text of one example value" })).pipe(
      S.annotateKey({ description: "The source text of each example value" })
    ),
    default: S.NonEmptyString.pipe(
      S.annotateKey({ description: "The source text of the default value" }),
      S.OptionFromNullOr
    ),
    about: DocAbout.pipe(S.annotateKey({ description: "The ontology term it points at" }), S.OptionFromNullOr)
  }).pipe(
    $I.annotate("DocAnnotations", {
      description: "A schema's annotation as its source writes it: identifier, title, description, examples, default"
    })
  )
) {}

/**
 * `DocAnnotations` as it is written.
 *
 * @category models
 */
export declare namespace DocAnnotations {
  export interface Encoded {
    readonly identifier: string | null
    readonly title: string | null
    readonly description: string | null
    readonly examples: ReadonlyArray<string>
    readonly default: string | null
    readonly about: DocAbout.Encoded | null
  }
}

// The fields of a record of the model, before the rules that join them.
const docApiFields = {
  id: S.NonEmptyString.pipe(S.annotateKey({ description: "The record's id: <scope>:<bucket>:<apiFqn>" })),
  scope: DocScope.pipe(S.annotateKey({ description: "Where the record sits; Effect's model calls it kind" })),
  moduleName: S.NonEmptyString.pipe(S.annotateKey({ description: "The module's import path" })),
  apiName: S.NonEmptyString.pipe(S.annotateKey({ description: "The name it is exported under" })),
  localName: S.NonEmptyString.pipe(S.annotateKey({ description: "The name it is declared under" })),
  signature: S.NonEmptyString.pipe(
    S.annotateKey({ description: "Its type as the type-checker prints it, when it has one" }),
    S.OptionFromNullOr
  ),
  parentApiName: S.NonEmptyString.pipe(
    S.annotateKey({ description: "The namespace or declaration it is inside, when it is not at the root" }),
    S.OptionFromNullOr
  ),
  apiFqn: S.NonEmptyString.pipe(S.annotateKey({ description: "Its fully qualified name: module, then names" })),
  hasFqnCollision: S.Boolean.pipe(
    S.annotateKey({ description: "Whether another record has the same fully qualified name" })
  ),
  bucket: DocBucket.pipe(
    S.annotateKey({ description: "Whether it is a value or a type; absent for a namespace or a member" }),
    S.OptionFromNullOr
  ),
  importable: S.Boolean.pipe(S.annotateKey({ description: "Whether a caller can import it by name" })),
  namespacePath: S.Array(S.NonEmptyString.annotateKey({ description: "A namespace's name" })).pipe(
    S.annotateKey({ description: "The namespaces it is inside, outermost first" })
  ),
  memberPath: S.Array(S.NonEmptyString.annotateKey({ description: "A member's name" })).pipe(
    S.annotateKey({ description: "The members that lead to it from its declaration" })
  ),
  source: DocSource.pipe(S.annotateKey({ description: "Where it is declared" })),
  description: DocSections.pipe(S.annotateKey({ description: "Its block's sections" })),
  examples: S.Array(DocExample).pipe(S.annotateKey({ description: "Its block's titled examples, in order" })),
  tags: DocTags.pipe(S.annotateKey({ description: "Its block's tags as written" })),
  see: S.Array(DocSeeTag).pipe(S.annotateKey({ description: "Its @see tags, each link resolved" })),
  links: S.Array(DocLink).pipe(
    S.annotateKey({ description: "The {@link} of its sections and examples' prose, each resolved" })
  ),
  importGuidance: DocImportGuidance.pipe(
    S.annotateKey({ description: "How to import it, for a value at the root" }),
    S.OptionFromNullOr
  ),
  kind: DocModuleKind.pipe(
    S.annotateKey({ description: "The kind of its file, absent when the registry knows none" }),
    S.OptionFromNullOr
  ),
  form: DocForm.pipe(
    S.annotateKey({ description: "The syntax of its declaration, absent for a member" }),
    S.OptionFromNullOr
  ),
  category: DocCategoryFacet.pipe(
    S.annotateKey({ description: "Its role, generated or written; absent when neither gives one" }),
    S.OptionFromNullOr
  ),
  overloads: S.Array(DocOverload).pipe(
    S.annotateKey({ description: "Each call signature of a dual with its own block; empty for any other form" })
  ),
  twins: S.Array(DocTwin).pipe(
    S.annotateKey({ description: "The type, interface or namespace of the same name folded into this record" })
  ),
  annotations: DocAnnotations.pipe(
    S.annotateKey({ description: "The annotation of a schema or a block; absent for any other form" }),
    S.OptionFromNullOr
  )
}

type DocApiFields = S.Struct.Type<typeof docApiFields>

// Effect's id of a record: its scope, its bucket (`none` when it has none) and its fully qualified name.
const apiIdOf = (api: Pick<DocApiFields, "scope" | "bucket" | "apiFqn">): string =>
  `${api.scope}:${O.getOrElse(api.bucket, () => "none")}:${api.apiFqn}`

// The forms whose declaration is never a schema, so never carries a schema's annotation.
const Unannotated = DocForm.pick(["Function", "Dual", "Type", "Interface", "Namespace"])

const isDual = (api: DocApiFields): boolean => O.exists(api.form, DocForm.is.Dual)

const idRule = S.makeFilter(
  (api: DocApiFields) => api.id === apiIdOf(api) || `the id ${api.id} is not ${apiIdOf(api)}`,
  { expected: "an id written <scope>:<bucket>:<apiFqn>" }
)

const overloadsRule = S.makeFilter(
  (api: DocApiFields) => {
    if (!isDual(api)) return A.isReadonlyArrayEmpty(api.overloads) || `${api.apiFqn} is not a dual and has overloads`
    if (!A.every(api.overloads, (overload, index) => overload.index === index)) {
      return `the overloads of ${api.apiFqn} are not numbered from 0 in order`
    }
    return (
      (A.some(api.overloads, (overload) => DocOverloadForm.is.DataFirst(overload.form)) &&
        A.some(api.overloads, (overload) => DocOverloadForm.is.DataLast(overload.form))) ||
      `the dual ${api.apiFqn} needs a data-first and a data-last overload`
    )
  },
  { expected: "a record for each overload of a dual, and none on any other form" }
)

// Whether a twin's declaration has the given name: the last name of its path.
const namedAs =
  (name: string) =>
  (twin: DocTwin): boolean =>
    O.exists(A.last(twin.source.path), (last) => last === name)

const twinsRule = S.makeFilter(
  (api: DocApiFields) => {
    if (A.isReadonlyArrayEmpty(api.twins)) return true
    if (!O.exists(api.bucket, DocBucket.is.Value)) return `${api.apiFqn} is not a value and holds twins`
    return (
      A.every(api.twins, namedAs(api.localName)) || `a twin of ${api.apiFqn} does not have the name ${api.localName}`
    )
  },
  { expected: "twins only on the record of the value they share a name with" }
)

const annotationsRule = S.makeFilter(
  (api: DocApiFields) =>
    O.isNone(api.annotations) ||
    !O.exists(api.form, Unannotated.is) ||
    `${api.apiFqn} is a ${O.match(api.form, { onNone: () => "member", onSome: DocForm.docFormWords })} and carries a schema's annotation`,
  { expected: "a schema's annotation only on a declaration that can be a schema" }
)

const apiRules = [idRule, overloadsRule, twinsRule, annotationsRule] as const

// A drawn record made to keep the rules, for a test's draw: random fields rarely do.
const keepApiRules = (api: DocApiFields): DocApiFields => {
  const dual = isDual(api) && api.overloads.length >= 2
  const form: O.Option<DocForm> = isDual(api) && !dual ? O.some("Function") : api.form
  return {
    ...api,
    id: apiIdOf(api),
    form,
    overloads: dual
      ? A.map(api.overloads, (overload, index) => ({
          ...overload,
          index,
          form: index % 2 === 0 ? "DataLast" : "DataFirst"
        }))
      : [],
    twins: O.exists(api.bucket, DocBucket.is.Value)
      ? A.map(api.twins, (twin) => ({
          ...twin,
          source: { ...twin.source, path: [...A.dropRight(twin.source.path, 1), api.localName] }
        }))
      : [],
    annotations: O.exists(form, Unannotated.is) ? O.none() : api.annotations
  }
}

// A record drawn for a test, before it is made to keep the rules.
class DrawnApi extends S.Opaque<DrawnApi, { readonly brand: unique symbol }>()(
  S.Struct(docApiFields).pipe(
    $I.annotate("DrawnApi", { description: "A record drawn for a test, before it keeps the rules of the model" })
  )
) {}

const keepsApiRules = S.is(S.toType(S.Struct(docApiFields).check(...apiRules)))

const DocApiKept = S.declare((input: unknown): input is DocApiFields => keepsApiRules(input), {
  expected: "a record that keeps the rules of the model",
  toCodecArbitrary: () =>
    S.link<DocApiFields>()(S.toType(DrawnApi), {
      decode: SchemaGetter.transform(keepApiRules),
      encode: SchemaGetter.forbiddenEncoding
    }),
  toEquivalence: () => S.toEquivalence(S.toType(S.Struct(docApiFields)))
})

/**
 * One record of the model for an export, a namespace, a declaration in a namespace or a member: Effect's `JSDocApi`
 * with the file's kind, the declaration's form, its role, its overloads, its twins and its annotation.
 *
 * **Details**
 *
 * Its id is Effect's, `<scope>:<bucket>:<apiFqn>` with `none` for no bucket. A dual has a record for each overload,
 * numbered from 0, among them a data-first and a data-last one, and any other form has none. Only a value's record
 * holds twins, each declared under the value's name. A function, dual, type, interface or namespace carries no
 * schema annotation. A record that breaks one of these is refused.
 *
 * @category models
 */
export class DocApi extends S.Opaque<DocApi, { readonly brand: unique symbol }>()(
  S.Struct(docApiFields)
    .check(...apiRules)
    .pipe(
      S.decodeTo(DocApiKept),
      $I.annotate("DocApi", {
        description: "One record of the documentation model for an export, namespace, namespaced declaration or member"
      })
    )
) {}

/**
 * `DocApi` as it is written.
 *
 * @category models
 */
export declare namespace DocApi {
  export interface Encoded {
    readonly id: string
    readonly scope: DocScope.Encoded
    readonly moduleName: string
    readonly apiName: string
    readonly localName: string
    readonly signature: string | null
    readonly parentApiName: string | null
    readonly apiFqn: string
    readonly hasFqnCollision: boolean
    readonly bucket: DocBucket.Encoded | null
    readonly importable: boolean
    readonly namespacePath: ReadonlyArray<string>
    readonly memberPath: ReadonlyArray<string>
    readonly source: DocSource.Encoded
    readonly description: DocSections.Encoded
    readonly examples: ReadonlyArray<DocExample.Encoded>
    readonly tags: DocTags.Encoded
    readonly see: ReadonlyArray<DocSeeTag.Encoded>
    readonly links: ReadonlyArray<DocLink.Encoded>
    readonly importGuidance: DocImportGuidance.Encoded | null
    readonly kind: DocModuleKind.Encoded | null
    readonly form: DocForm.Encoded | null
    readonly category: DocCategoryFacet.Encoded | null
    readonly overloads: ReadonlyArray<DocOverload.Encoded>
    readonly twins: ReadonlyArray<DocTwin.Encoded>
    readonly annotations: DocAnnotations.Encoded | null
  }
}

/**
 * One finding of the checker in a file: its code, its sentence and where it is.
 *
 * @category models
 */
export class DocDiagnostic extends S.Opaque<DocDiagnostic, { readonly brand: unique symbol }>()(
  S.Struct({
    code: S.NonEmptyString.pipe(S.annotateKey({ description: "The finding's code, such as unresolved-link" })),
    message: S.NonEmptyString.pipe(S.annotateKey({ description: "What is wrong and what to write instead" })),
    range: DocRange.pipe(S.annotateKey({ description: "Where it is in the file" }))
  }).pipe($I.annotate("DocDiagnostic", { description: "One finding of the checker: code, sentence and place" }))
) {}

/**
 * `DocDiagnostic` as it is written.
 *
 * @category models
 */
export declare namespace DocDiagnostic {
  export interface Encoded {
    readonly code: string
    readonly message: string
    readonly range: DocRange.Encoded
  }
}

/**
 * The record of one module: its import path, package, file and the file's hash, its kind, its module block split as
 * an export's is, and the checker's findings in the file.
 *
 * @category models
 */
export class DocModule extends S.Opaque<DocModule, { readonly brand: unique symbol }>()(
  S.Struct({
    id: S.NonEmptyString.pipe(S.annotateKey({ description: "The record's id: module:<moduleName>" })),
    moduleName: S.NonEmptyString.pipe(S.annotateKey({ description: "The module's import path" })),
    packageName: S.NonEmptyString.pipe(S.annotateKey({ description: "The package it is in" })),
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "Its file, from the repository's root" })),
    hash: S.String.pipe(
      S.annotateKey({ description: "The sha256 of the file, in hexadecimal" }),
      S.check(S.isPattern(/^[0-9a-f]{64}$/, { expected: "a sha256 in 64 hexadecimal digits" }))
    ),
    kind: DocModuleKind.pipe(
      S.annotateKey({ description: "The kind of the file, absent when the registry knows none" }),
      S.OptionFromNullOr
    ),
    description: DocSections.pipe(S.annotateKey({ description: "The module block's sections" })),
    examples: S.Array(DocExample).pipe(S.annotateKey({ description: "The module block's titled examples" })),
    tags: DocTags.pipe(S.annotateKey({ description: "The module block's tags as written" })),
    see: S.Array(DocSeeTag).pipe(S.annotateKey({ description: "The module block's @see tags, each link resolved" })),
    links: S.Array(DocLink).pipe(S.annotateKey({ description: "The {@link} of the module block's prose, resolved" })),
    signatureLinks: DocLink.pipe(
      S.Array,
      S.optionalKey,
      S.annotateKey({ description: "The links in overload blocks declared in this module" })
    ),
    diagnostics: S.Array(DocDiagnostic).pipe(S.annotateKey({ description: "The checker's findings in the file" }))
  }).pipe(
    $I.annotate("DocModule", {
      description: "The record of one module: its path, package, file, kind, module block and findings"
    })
  )
) {}

/**
 * `DocModule` as it is written.
 *
 * @category models
 */
export declare namespace DocModule {
  export interface Encoded {
    readonly id: string
    readonly moduleName: string
    readonly packageName: string
    readonly file: string
    readonly hash: string
    readonly kind: DocModuleKind.Encoded | null
    readonly description: DocSections.Encoded
    readonly examples: ReadonlyArray<DocExample.Encoded>
    readonly tags: DocTags.Encoded
    readonly see: ReadonlyArray<DocSeeTag.Encoded>
    readonly links: ReadonlyArray<DocLink.Encoded>
    readonly signatureLinks?: ReadonlyArray<DocLink.Encoded>
    readonly diagnostics: ReadonlyArray<DocDiagnostic.Encoded>
  }
}

// The fields of the model, before the rules that join its records.
const docModelFields = {
  version: S.Literal(1).pipe(S.annotateKey({ description: "The model's version, raised when its shape changes" })),
  // literal-case: a package name
  generatedBy: S.Literal("@beep/repo-cli").pipe(S.annotateKey({ description: "The tool that wrote the model" })),
  generatedAt: S.DateTimeUtcFromString.pipe(S.annotateKey({ description: "When the model was written" })),
  inputHash: S.String.pipe(
    S.annotateKey({ description: "The sha256 of every file read, in hexadecimal, when it was taken" }),
    S.check(S.isPattern(/^[0-9a-f]{64}$/, { expected: "a sha256 in 64 hexadecimal digits" })),
    S.OptionFromNullOr
  ),
  modules: S.Array(DocModule).pipe(S.annotateKey({ description: "One record for each module" })),
  apis: S.Array(DocApi).pipe(S.annotateKey({ description: "One record for each export, namespace and member" }))
}

type DocModelFields = S.Struct.Type<typeof docModelFields>

// Every link of a record: those of its prose and those of its @see tags.
const linksOf = (record: DocModule | DocApi): ReadonlyArray<DocLink> => [
  ...record.links,
  ...A.flatMap(record.see, (see) => see.links)
]

const allLinks = (model: DocModelFields): ReadonlyArray<DocLink> => [
  ...A.flatMap(model.modules, (module) => [...linksOf(module), ...(module.signatureLinks ?? [])]),
  ...A.flatMap(model.apis, linksOf)
]

// The first value that is held twice, in one pass.
const repeated = (values: ReadonlyArray<string>): O.Option<string> => {
  const seen = MutableHashSet.empty<string>()
  return A.findFirst(values, (value) => {
    if (MutableHashSet.has(seen, value)) return true
    MutableHashSet.add(seen, value)
    return false
  })
}

// How many records hold each fully qualified name.
const fqnCounts = (apis: ReadonlyArray<DocApi>): MutableHashMap.MutableHashMap<string, number> => {
  const counts = MutableHashMap.empty<string, number>()
  A.forEach(apis, (api) =>
    MutableHashMap.set(counts, api.apiFqn, O.getOrElse(MutableHashMap.get(counts, api.apiFqn), () => 0) + 1)
  )
  return counts
}

// The fully qualified name of each record, by its id.
const fqnById = (apis: ReadonlyArray<DocApi>): HashMap.HashMap<string, string> =>
  HashMap.fromIterable(A.map(apis, (api) => [api.id, api.apiFqn] as const))

const moduleIdRule = S.makeFilter(
  (model: DocModelFields) =>
    O.match(
      A.findFirst(model.modules, (module) => module.id !== `module:${module.moduleName}`),
      {
        onNone: () => true,
        onSome: (module) => `the module id ${module.id} is not module:${module.moduleName}`
      }
    ),
  { expected: "a module id written module:<moduleName>" }
)

const uniqueRule = S.makeFilter(
  (model: DocModelFields) =>
    O.match(repeated(A.map(model.modules, (module) => module.moduleName)), {
      onSome: (name) => `the module ${name} has two records`,
      onNone: () =>
        O.match(repeated(A.map(model.apis, (api) => api.id)), {
          onSome: (id) => `the id ${id} is held by two records`,
          onNone: () => true
        })
    }),
  { expected: "one record for each module and for each id" }
)

const moduleOfApiRule = S.makeFilter(
  (model: DocModelFields) => {
    const names = HashSet.fromIterable(A.map(model.modules, (module) => module.moduleName))
    return O.match(
      A.findFirst(model.apis, (api) => !HashSet.has(names, api.moduleName)),
      { onNone: () => true, onSome: (api) => `${api.id} is in ${api.moduleName}, which has no module record` }
    )
  },
  { expected: "a module record for the module of every record" }
)

const collisionRule = S.makeFilter(
  (model: DocModelFields) => {
    const counts = fqnCounts(model.apis)
    return O.match(
      A.findFirst(
        model.apis,
        (api) => api.hasFqnCollision !== O.exists(MutableHashMap.get(counts, api.apiFqn), (count) => count > 1)
      ),
      { onNone: () => true, onSome: (api) => `the collision flag of ${api.id} does not match the other records` }
    )
  },
  { expected: "hasFqnCollision true exactly when another record has the same fully qualified name" }
)

const linkRule = S.makeFilter(
  (model: DocModelFields) => {
    const fqns = fqnById(model.apis)
    const broken = A.findFirst(allLinks(model), (link) =>
      DocLinkResolution.match(link.resolution, {
        Resolved: (resolved) => !O.exists(HashMap.get(fqns, resolved.apiId), (fqn) => fqn === resolved.apiFqn),
        Unresolved: (unresolved) => !A.every(unresolved.candidates, (candidate) => HashMap.has(fqns, candidate))
      })
    )
    return O.match(broken, {
      onNone: () => true,
      onSome: (link) => `the link ${link.raw} names a record the model does not hold`
    })
  },
  { expected: "every resolved link and every candidate naming a record of the model" }
)

const modelRules = [moduleIdRule, uniqueRule, moduleOfApiRule, collisionRule, linkRule] as const

// A drawn model made to keep the rules, for a test's draw: each module's id written from its name, one record each,
// every record moved into a drawn module, the collision flags counted, and every link pointed at a record it holds.
const keepModelRules = (model: DocModelFields): DocModelFields => {
  const modules = A.dedupeWith(
    A.map(model.modules, (module): DocModule => ({ ...module, id: `module:${module.moduleName}` })),
    (self: DocModule, that: DocModule) => self.moduleName === that.moduleName
  )
  const placed = A.flatMap(model.apis, (api, index): ReadonlyArray<DocApi> =>
    O.match(A.get(modules, index % Math.max(modules.length, 1)), {
      onNone: () => [],
      onSome: (module) => [{ ...api, moduleName: module.moduleName }]
    })
  )
  const unique = A.dedupeWith(placed, (self: DocApi, that: DocApi) => self.id === that.id)
  const counts = fqnCounts(unique)
  const apis = A.map(unique, (api): DocApi => ({
    ...api,
    hasFqnCollision: O.exists(MutableHashMap.get(counts, api.apiFqn), (count) => count > 1)
  }))
  const fqns = fqnById(apis)
  const first = A.head(apis)
  const keepLink = (link: DocLink): DocLink => ({
    ...link,
    resolution: DocLinkResolution.match(link.resolution, {
      Resolved: (resolved): DocLinkResolution =>
        O.match(HashMap.get(fqns, resolved.apiId), {
          onSome: (apiFqn) => ({ ...resolved, apiFqn }),
          onNone: () =>
            O.match(first, {
              onSome: (api) => ({ ...resolved, apiId: api.id, apiFqn: api.apiFqn }),
              onNone: () => DocLinkResolution.cases.Unresolved.make({ reason: "NotFound", candidates: [] })
            })
        }),
      Unresolved: (unresolved): DocLinkResolution => ({
        ...unresolved,
        candidates: A.filter(unresolved.candidates, (candidate) => HashMap.has(fqns, candidate))
      })
    })
  })
  const keepLinks = <R extends DocModule | DocApi>(record: R): R => ({
    ...record,
    links: A.map(record.links, keepLink),
    see: A.map(record.see, (see) => ({ ...see, links: A.map(see.links, keepLink) }))
  })
  return {
    ...model,
    modules: A.map(modules, (module) => ({
      ...keepLinks(module),
      signatureLinks: A.map(module.signatureLinks ?? [], keepLink)
    })),
    apis: A.map(apis, keepLinks)
  }
}

// A model drawn for a test, before it is made to keep the rules.
class DrawnModel extends S.Opaque<DrawnModel, { readonly brand: unique symbol }>()(
  S.Struct(docModelFields).pipe(
    $I.annotate("DrawnModel", { description: "A model drawn for a test, before its records keep its rules" })
  )
) {}

const keepsModelRules = S.is(S.toType(S.Struct(docModelFields).check(...modelRules)))

const DocModelKept = S.declare((input: unknown): input is DocModelFields => keepsModelRules(input), {
  expected: "a model whose records keep its rules",
  toCodecArbitrary: () =>
    S.link<DocModelFields>()(S.toType(DrawnModel), {
      decode: SchemaGetter.transform(keepModelRules),
      encode: SchemaGetter.forbiddenEncoding
    }),
  toEquivalence: () => S.toEquivalence(S.toType(S.Struct(docModelFields)))
})

/**
 * The model `bun run beep docs model` writes: its version, what wrote it and when, the hash of what it read, and a
 * record for each module and each export.
 *
 * **Details**
 *
 * Its records hold together: a module's id is `module:<moduleName>`, a module and an id have one record each, every
 * record's module has a record, `hasFqnCollision` is true exactly when another record has the same fully qualified
 * name, and every resolved link and every candidate of an unresolved one names a record of the model. A model that
 * breaks one of these is refused.
 *
 * @category models
 */
export class DocModel extends S.Opaque<DocModel, { readonly brand: unique symbol }>()(
  S.Struct(docModelFields)
    .check(...modelRules)
    .pipe(
      S.decodeTo(DocModelKept),
      $I.annotate("DocModel", {
        description: "The documentation model: a record for each module and each export, with what wrote it and when"
      })
    )
) {
  static readonly decodeEffect = S.decodeEffect(DocModel)
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(DocModel)
  static readonly encodeEffect = S.encodeEffect(DocModel)
  static readonly FromJson = S.fromJsonString(DocModel).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/**
 * `DocModel` as it is written.
 *
 * @category models
 */
export declare namespace DocModel {
  export interface Encoded {
    readonly version: 1
    readonly generatedBy: "@beep/repo-cli"
    readonly generatedAt: string
    readonly inputHash: string | null
    readonly modules: ReadonlyArray<DocModule.Encoded>
    readonly apis: ReadonlyArray<DocApi.Encoded>
  }
}

/**
 * The model as the JSON text of its file, indented by two spaces so a change reads line by line.
 *
 * @category converting
 */
export const DocModelJson = S.fromJsonString(DocModel, { space: 2 }).pipe(
  $I.annotate("DocModelJson", { description: "The documentation model as the JSON text of its file" }),
  withStatics((schema) => ({
    decodeEffect: S.decodeEffect(schema),
    encodeEffect: S.encodeEffect(schema)
  }))
)

/**
 * The decoded value of `DocModelJson`.
 *
 * @category models
 */
export type DocModelJson = typeof DocModelJson.Type

/**
 * `DocModelJson` as it is written.
 *
 * @category models
 */
export declare namespace DocModelJson {
  export type Encoded = string
}

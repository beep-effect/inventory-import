/**
 * The closed list of document types and the schema of each one's frontmatter: sixteen, and no other. A document of
 * `docs/`, `goals/`, `explorations/` or the root `decisions/` names one in `type`, and its frontmatter decodes with that
 * type's schema: every key the type requires, any key it allows, and no other. A new type is a schema here and the
 * owner's word.
 *
 * **Details**
 *
 * Each schema carries what every file of its type carries as required, and what some carry as allowed: the files as
 * they were when the list closed. The keys a later change adds, moves or removes (`from`, an exploration's `goals`)
 * stay allowed where they are used until that change. The union is closed on `type` with `S.toTaggedUnion`, so each
 * case is a schema the check asks for by name.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Tuple from "effect/Tuple"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../internal/identity.ts"
import {
  ConfirmedDecisions,
  DecisionFile,
  DecisionFrontmatter,
  DecisionId,
  DecisionReference,
  DecisionReferenceFromString,
  decisionFile
} from "../Decisions/Decisions.schema.ts"
import { Reach } from "../Laws/Reach.schema.ts"
import {
  DocumentDay,
  DocumentPath,
  DocumentText,
  ExplorationStage,
  ExplorationStatus,
  Generated,
  GoalStatus,
  PageStatus,
  Tags,
  TextOrList,
  WordList,
  choicesSaid,
  closedFields,
  termReferenceFields
} from "./FrontmatterValue.schema.ts"

/**
 * A document type: the value of a document's `type`
 *
 * **Details**
 *
 * The document types whose schemas the repository checks.
 *
 * @see {@link DocumentTypeName.Encoded} for the input alternatives including `"Decision"` and `"History"`
 * @category models
 */
export const DocumentTypeName = LiteralKit([
  "Decision",
  "History",
  "Reference",
  "Research",
  "Plan",
  "Goal",
  "Standard",
  "Brief",
  "Exploration",
  "Capture",
  "Decisions",
  "Index",
  "Guide",
  "Note",
  "Glossary",
  "Term"
]).pipe(
  $I.annotate("DocumentTypeName", { description: "A document type: the value of a document's `type`" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type DocumentTypeName = typeof DocumentTypeName.Type

export declare namespace DocumentTypeName {
  /**
   * The encoded value of `DocumentTypeName`, written out.
   *
   * @see {@link DocumentTypeName} for the schema that distinguishes the cases including `"Decision"` and `"History"`
   * @category models
   */
  export type Encoded =
    | "Decision"
    | "History"
    | "Reference"
    | "Research"
    | "Plan"
    | "Goal"
    | "Standard"
    | "Brief"
    | "Exploration"
    | "Capture"
    | "Decisions"
    | "Index"
    | "Guide"
    | "Note"
    | "Glossary"
    | "Term"
}

const slug = S.String.check(S.isPattern(/^[a-z0-9]+(?:-[a-z0-9]+)*$/))
const termFile = S.TemplateLiteralParser(["docs/terms/", slug, ".md"]).pipe(
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

/**
 * Whether the file has the address a term identifier resolves to.
 *
 * @category predicates
 */
export const isTermFile = (path: string): boolean => O.isSome(termFile.decodeUnknownOption(path))

const number = S.String.check(S.isPattern(/^(?:0|[1-9]\d*)$/))
const decisionFields = {
  ...DecisionReference.fields,
  decision: DecisionId.check(
    S.makeFilter((decision) => DecisionFile.is(decisionFile({ decision })), {
      arbitraryConstraint: { patterns: [{ source: "^decisions/[a-z]+$", flags: "" }] }
    })
  )
}
const identifiers = S.TaggedUnion({
  Term: { slug },
  Goal: { slug },
  Exploration: { slug },
  Step: { slug, number },
  Decision: decisionFields
})

/**
 * Constructors for the decoded address forms.
 *
 * @category constants
 */
export const identifierCases = identifiers.cases

/**
 * A goal, exploration, numbered step, term or decision
 *
 * **Details**
 *
 * The written identifier decoded to its kind and address.
 *
 * @see {@link DocumentIdentifier.Encoded} for the document identifier supplied as a string
 * @category models
 */
export const DocumentIdentifier = S.Union([
  S.TemplateLiteralParser(["terms/", slug]).pipe(
    S.decodeTo(
      identifiers.cases.Term,
      SchemaTransformation.transform({
        decode: ([, slug]) => identifierCases.Term.make({ slug }),
        encode: (id) => ["terms/", id.slug] as const
      })
    )
  ),
  S.TemplateLiteralParser(["goals/", slug]).pipe(
    S.decodeTo(
      identifiers.cases.Goal,
      SchemaTransformation.transform({
        decode: ([, slug]) => identifierCases.Goal.make({ slug }),
        encode: (id) => ["goals/", id.slug] as const
      })
    )
  ),
  S.TemplateLiteralParser(["explorations/", slug]).pipe(
    S.decodeTo(
      identifiers.cases.Exploration,
      SchemaTransformation.transform({
        decode: ([, slug]) => identifierCases.Exploration.make({ slug }),
        encode: (id) => ["explorations/", id.slug] as const
      })
    )
  ),
  S.TemplateLiteralParser(["goals/", slug, "#", number]).pipe(
    S.decodeTo(
      identifiers.cases.Step,
      SchemaTransformation.transform({
        decode: ([, slug, , number]) => identifierCases.Step.make({ slug, number }),
        encode: (id) => ["goals/", id.slug, "#", id.number] as const
      })
    )
  ),
  DecisionReferenceFromString.pipe(
    S.decodeTo(
      identifiers.cases.Decision,
      SchemaTransformation.transform<DecisionReference.Encoded & { readonly _tag: "Decision" }, DecisionReference>({
        decode: (reference) => identifierCases.Decision.make(reference, { disableChecks: true }),
        encode: (id) => DecisionReference.make({ decision: id.decision, part: id.part })
      })
    )
  )
]).pipe(
  $I.annotate("DocumentIdentifier", { description: "A goal, exploration, numbered step, term or decision" }),
  S.toTaggedUnion("_tag"),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema),
    encodeOption: S.encodeOption(schema),
    is: S.is(schema)
  }))
)

export type DocumentIdentifier = typeof DocumentIdentifier.Type

export declare namespace DocumentIdentifier {
  /**
   * The written identifier.
   *
   * @see {@link DocumentIdentifier} for the schema that checks the document identifier supplied as a string
   * @category models
   */
  export type Encoded = string
}

/**
 * Field definitions shared by graph construction and both reports.
 *
 * @category constants
 */
export const linkFields = [
  {
    name: "from",
    schema: DocumentPath,
    kind: "OpenedFrom",
    targets: ["Exploration"],
    inverse: "Goals",
    property: O.some("prov:wasDerivedFrom")
  },
  {
    name: "about",
    schema: DocumentPath,
    kind: "About",
    targets: ["Goal", "Exploration"],
    inverse: "SubjectOf",
    property: O.none<string>()
  },
  {
    name: "carriedFrom",
    schema: DocumentPath,
    kind: "CarriedFrom",
    targets: ["Goal"],
    inverse: "ContinuedBy",
    property: O.some("prov:wasDerivedFrom")
  },
  {
    name: "supersedes",
    schema: TextOrList,
    kind: "Supersedes",
    targets: ["Decision"],
    inverse: "SupersededBy",
    property: O.some("dcterms:replaces")
  },
  {
    name: "superseded_by",
    schema: TextOrList,
    kind: "SupersededBy",
    targets: ["Decision"],
    inverse: "Supersedes",
    property: O.none<string>()
  },
  {
    name: "confirms",
    schema: ConfirmedDecisions,
    kind: "Confirms",
    targets: ["Decision"],
    inverse: "ConfirmedBy",
    property: O.none<string>()
  },
  {
    name: "broader",
    schema: DocumentPath,
    kind: "Broader",
    targets: ["Term"],
    inverse: "Narrower",
    property: O.some("skos:broader")
  },
  {
    name: "decides",
    schema: DocumentPath,
    kind: "Decides",
    targets: ["Goal", "Step", "Exploration"],
    inverse: "DecidedBy",
    property: O.none<string>()
  },
  {
    name: "terms",
    schema: WordList,
    kind: "UsesTerm",
    targets: ["Term"],
    inverse: "UsedBy",
    property: O.none<string>()
  }
] as const

/**
 * A declared document link field
 *
 * **Details**
 *
 * The frontmatter fields the graph reads.
 *
 * @see {@link LinkField.Encoded} for the field names from the link definitions
 * @category models
 */
// literal-case: the Markdown frontmatter field names.
export const LinkField = LiteralKit(A.map(linkFields, (field) => field.name)).pipe(
  $I.annotate("LinkField", { description: "A declared document link field" })
)
export type LinkField = typeof LinkField.Type
export declare namespace LinkField {
  /**
   * The encoded form accepted by the `LinkField` schema.
   *
   * @see {@link LinkField} for the schema that checks the field names from the link definitions
   * @category models
   */
  export type Encoded = (typeof linkFields)[number]["name"]
}

const verified = Generated.pipe(
  S.annotate({ expected: "a mapping of by (the reviewer) and at (an ISO 8601 time)" }),
  S.annotateKey({ description: "Who reviewed the page and when" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)
const title = DocumentText.pipe(S.annotateKey({ description: "What the document is, in a line" }))
const description = DocumentText.pipe(S.annotateKey({ description: "What it holds, in a sentence or two" }))
const tags = Tags.pipe(
  S.annotateKey({ description: "Free words that group it" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)
const about = DocumentPath.pipe(
  S.annotateKey({ description: "The goal or exploration this document is about" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)
const pageStatus = PageStatus.pipe(
  S.annotateKey({ description: "Where the page stands; an unreviewed page is draft" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)
const reach = Reach.pipe(
  S.annotate({ expected: choicesSaid(Reach.literals) }),
  S.annotateKey({ description: "What another project can take of it: kit, offered to the kit, beep-effect or own" }),
  S.OptionFromOptionalKey,
  S.withConstructorDefault(Effect.succeedNone)
)

/**
 * The frontmatter of a goal's history file
 *
 * **Details**
 *
 * A lane's record of a goal's step: what it measured, what it left, what waits on whom.
 *
 * @see {@link HistoryFrontmatter.Encoded} for the `History` record with `title` and `description`
 * @category models
 */
export class HistoryFrontmatter extends S.Opaque<HistoryFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("History").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    date: DocumentDay.pipe(
      S.annotateKey({ description: "The day the lane wrote it, when the name does not say" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("HistoryFrontmatter", { description: "The frontmatter of a goal's history file" }))
) {}

export declare namespace HistoryFrontmatter {
  /**
   * The encoded value of `HistoryFrontmatter`, written out.
   *
   * @see {@link HistoryFrontmatter} for the schema that checks the `History` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "History"
    readonly title: string
    readonly description: string
    readonly date?: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a reference page
 *
 * **Details**
 *
 * A page to look things up in: a list, a table, an inventory, a scope.
 *
 * @see {@link ReferenceFrontmatter.Encoded} for the `Reference` record with `title` and `description`
 * @category models
 */
export class ReferenceFrontmatter extends S.Opaque<ReferenceFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Reference").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags,
    about,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("ReferenceFrontmatter", { description: "The frontmatter of a reference page" }))
) {}

export declare namespace ReferenceFrontmatter {
  /**
   * The encoded value of `ReferenceFrontmatter`, written out.
   *
   * @see {@link ReferenceFrontmatter} for the schema that checks the `Reference` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Reference"
    readonly title: string
    readonly description: string
    readonly tags?: ReadonlyArray<string>
    readonly about?: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a research report
 *
 * **Details**
 *
 * A numbered research report of an exploration.
 *
 * @see {@link ResearchFrontmatter.Encoded} for the `Research` record with `title` and `description`
 * @category models
 */
export class ResearchFrontmatter extends S.Opaque<ResearchFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Research").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("ResearchFrontmatter", { description: "The frontmatter of a research report" }))
) {}

export declare namespace ResearchFrontmatter {
  /**
   * The encoded value of `ResearchFrontmatter`, written out.
   *
   * @see {@link ResearchFrontmatter} for the schema that checks the `Research` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Research"
    readonly title: string
    readonly description: string
    readonly tags?: ReadonlyArray<string>
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a goal's plan
 *
 * **Details**
 *
 * A goal's plan: its steps and their status.
 *
 * @see {@link PlanFrontmatter.Encoded} for the `Plan` record with `title` and `description`
 * @category models
 */
export class PlanFrontmatter extends S.Opaque<PlanFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Plan").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("PlanFrontmatter", { description: "The frontmatter of a goal's plan" }))
) {}

export declare namespace PlanFrontmatter {
  /**
   * The encoded value of `PlanFrontmatter`, written out.
   *
   * @see {@link PlanFrontmatter} for the schema that checks the `Plan` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Plan"
    readonly title: string
    readonly description: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a goal's SPEC
 *
 * **Details**
 *
 * A goal's specification: work with a definition of done, where it stands and where it comes from.
 *
 * @see {@link GoalFrontmatter.Encoded} for the `Goal` record with `title` and `description`
 * @category models
 */
export class GoalFrontmatter extends S.Opaque<GoalFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Goal").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    status: GoalStatus.pipe(S.annotateKey({ description: "Where the goal stands: active, done or dropped" })),
    from: DocumentPath.pipe(S.annotateKey({ description: "The exploration whose decisions it logs" })),
    carriedFrom: DocumentPath.pipe(
      S.annotateKey({ description: "The goal this one continues" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("GoalFrontmatter", { description: "The frontmatter of a goal's SPEC" }))
) {}

export declare namespace GoalFrontmatter {
  /**
   * The encoded value of `GoalFrontmatter`, written out.
   *
   * @see {@link GoalFrontmatter} for the schema that checks the `Goal` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Goal"
    readonly title: string
    readonly description: string
    readonly status: GoalStatus.Encoded
    readonly from: string
    readonly carriedFrom?: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a standard
 *
 * **Details**
 *
 * A standard: the rules of one subject, each with its check.
 *
 * @see {@link StandardFrontmatter.Encoded} for the `Standard` record with `title` and `description`
 * @category models
 */
export class StandardFrontmatter extends S.Opaque<StandardFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Standard").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags,
    status: pageStatus,
    verified,
    reach,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("StandardFrontmatter", { description: "The frontmatter of a standard" }))
) {}

export declare namespace StandardFrontmatter {
  /**
   * The encoded value of `StandardFrontmatter`, written out.
   *
   * @see {@link StandardFrontmatter} for the schema that checks the `Standard` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Standard"
    readonly title: string
    readonly description: string
    readonly tags?: ReadonlyArray<string>
    readonly status?: PageStatus.Encoded
    readonly verified?: Generated.Encoded
    readonly reach?: Reach.Encoded
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of an exploration's brief
 *
 * **Details**
 *
 * An exploration's brief: the problem, the appetite, the sketch and the map of goals.
 *
 * @see {@link BriefFrontmatter.Encoded} for the `Brief` record with `title` and `description`
 * @category models
 */
export class BriefFrontmatter extends S.Opaque<BriefFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Brief").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("BriefFrontmatter", { description: "The frontmatter of an exploration's brief" }))
) {}

export declare namespace BriefFrontmatter {
  /**
   * The encoded value of `BriefFrontmatter`, written out.
   *
   * @see {@link BriefFrontmatter} for the schema that checks the `Brief` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Brief"
    readonly title: string
    readonly description: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of an exploration's README
 *
 * **Details**
 *
 * An exploration's README: the question, where it stands, how far it is shaped and what comes next.
 *
 * @see {@link ExplorationFrontmatter.Encoded} for the `Exploration` record with `title` and `description`
 * @category models
 */
export class ExplorationFrontmatter extends S.Opaque<ExplorationFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Exploration").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    status: ExplorationStatus.pipe(
      S.annotateKey({ description: "Where the exploration stands: active, parked, graduated or dropped" })
    ),
    stage: ExplorationStage.pipe(
      S.annotateKey({ description: "How far its question is shaped: capture, research, shape or graduated" })
    ),
    next: DocumentText.pipe(S.annotateKey({ description: "What comes next, in a sentence" })),
    ...termReferenceFields
  }).pipe(
    closedFields,
    $I.annotate("ExplorationFrontmatter", { description: "The frontmatter of an exploration's README" })
  )
) {}

export declare namespace ExplorationFrontmatter {
  /**
   * The encoded value of `ExplorationFrontmatter`, written out.
   *
   * @see {@link ExplorationFrontmatter} for the schema that checks the `Exploration` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Exploration"
    readonly title: string
    readonly description: string
    readonly status: ExplorationStatus.Encoded
    readonly stage: ExplorationStage.Encoded
    readonly next: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of an exploration's capture
 *
 * **Details**
 *
 * An exploration's capture: the owner's words, kept as said.
 *
 * @see {@link CaptureFrontmatter.Encoded} for the `Capture` record with `title` and `description`
 * @category models
 */
export class CaptureFrontmatter extends S.Opaque<CaptureFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Capture").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    ...termReferenceFields
  }).pipe(
    closedFields,
    $I.annotate("CaptureFrontmatter", { description: "The frontmatter of an exploration's capture" })
  )
) {}

export declare namespace CaptureFrontmatter {
  /**
   * The encoded value of `CaptureFrontmatter`, written out.
   *
   * @see {@link CaptureFrontmatter} for the schema that checks the `Capture` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Capture"
    readonly title: string
    readonly description: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a frozen log of decisions
 *
 * **Details**
 *
 * A frozen log of decisions, written before each decision became a file of its own.
 *
 * @see {@link DecisionsFrontmatter.Encoded} for the `Decisions` record with `title` and `description`
 * @category models
 */
export class DecisionsFrontmatter extends S.Opaque<DecisionsFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Decisions").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    ...termReferenceFields
  }).pipe(
    closedFields,
    $I.annotate("DecisionsFrontmatter", { description: "The frontmatter of a frozen log of decisions" })
  )
) {}

export declare namespace DecisionsFrontmatter {
  /**
   * The encoded value of `DecisionsFrontmatter`, written out.
   *
   * @see {@link DecisionsFrontmatter} for the schema that checks the `Decisions` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Decisions"
    readonly title: string
    readonly description: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a folder's README of type Index
 *
 * **Details**
 *
 * A folder's README that says how its packets are laid out; not the reserved `index.md`, which names no type.
 *
 * @see {@link IndexFrontmatter.Encoded} for the `Index` record with `title` and `description`
 * @category models
 */
export class IndexFrontmatter extends S.Opaque<IndexFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Index").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    ...termReferenceFields
  }).pipe(
    closedFields,
    $I.annotate("IndexFrontmatter", { description: "The frontmatter of a folder's README of type Index" })
  )
) {}

export declare namespace IndexFrontmatter {
  /**
   * The encoded value of `IndexFrontmatter`, written out.
   *
   * @see {@link IndexFrontmatter} for the schema that checks the `Index` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Index"
    readonly title: string
    readonly description: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a guide
 *
 * **Details**
 *
 * A page that shows how to do or find something: a walk-through, a playbook, a folder's guide, a lesson.
 *
 * @see {@link GuideFrontmatter.Encoded} for the `Guide` record with `title` and `description`
 * @category models
 */
export class GuideFrontmatter extends S.Opaque<GuideFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Guide").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags,
    status: pageStatus,
    verified,
    generated: Generated.pipe(
      S.annotateKey({ description: "Who wrote the page and when, when a tool or a model wrote it" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    reach,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("GuideFrontmatter", { description: "The frontmatter of a guide" }))
) {}

export declare namespace GuideFrontmatter {
  /**
   * The encoded value of `GuideFrontmatter`, written out.
   *
   * @see {@link GuideFrontmatter} for the schema that checks the `Guide` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Guide"
    readonly title: string
    readonly description: string
    readonly tags?: ReadonlyArray<string>
    readonly status?: PageStatus.Encoded
    readonly generated?: Generated.Encoded
    readonly verified?: Generated.Encoded
    readonly reach?: Reach.Encoded
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of a note
 *
 * **Details**
 *
 * A note: what to send upstream, or a record kept beside the work.
 *
 * @see {@link NoteFrontmatter.Encoded} for the `Note` record with `title` and `description`
 * @category models
 */
export class NoteFrontmatter extends S.Opaque<NoteFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Note").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags,
    about,
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("NoteFrontmatter", { description: "The frontmatter of a note" }))
) {}

export declare namespace NoteFrontmatter {
  /**
   * The encoded value of `NoteFrontmatter`, written out.
   *
   * @see {@link NoteFrontmatter} for the schema that checks the `Note` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Note"
    readonly title: string
    readonly description: string
    readonly tags?: ReadonlyArray<string>
    readonly about?: string
    readonly terms?: ReadonlyArray<string>
  }
}

/**
 * The frontmatter of the glossary
 *
 * **Details**
 *
 * The glossary of the trade's words.
 *
 * @see {@link GlossaryFrontmatter.Encoded} for the `Glossary` record with `title` and `description`
 * @category models
 */
export class GlossaryFrontmatter extends S.Opaque<GlossaryFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Glossary").pipe(S.annotateKey({ description: "The document type" })),
    title,
    description,
    tags: Tags.pipe(S.annotateKey({ description: "Free words that group it, which the one glossary gives" })),
    ...termReferenceFields
  }).pipe(closedFields, $I.annotate("GlossaryFrontmatter", { description: "The frontmatter of the glossary" }))
) {}

export declare namespace GlossaryFrontmatter {
  /**
   * The encoded value of `GlossaryFrontmatter`, written out.
   *
   * @see {@link GlossaryFrontmatter} for the schema that checks the `Glossary` record with `title` and `description`
   * @category models
   */
  export interface Encoded {
    readonly type: "Glossary"
    readonly title: string
    readonly description: string
    readonly tags: ReadonlyArray<string>
    readonly terms?: ReadonlyArray<string>
  }
}

const termText = DocumentText.check(S.isPattern(/\S/)).pipe(S.annotate({ expected: "text containing a word" }))

/**
 * The label, definition and section of a glossary term
 *
 * **Details**
 *
 * A word with its definition and the heading under which the glossary prints it.
 *
 * @see {@link TermFrontmatter.Encoded} for the title and the optional description and vocabulary fields
 * @category models
 */
export class TermFrontmatter extends S.Opaque<TermFrontmatter, { readonly brand: unique symbol }>()(
  S.Struct({
    type: S.tag("Term").pipe(S.annotateKey({ description: "The document type" })),
    title: termText.pipe(S.annotateKey({ description: "The label of the term" })),
    description: termText.pipe(
      S.annotateKey({ description: "The local definition, when the term has no vocabulary entry" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    vocabulary: termText.pipe(
      S.annotateKey({ description: "The exact name of the ERP vocabulary entry that defines the term" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    section: termText.pipe(S.annotateKey({ description: "The heading the glossary prints it under" })),
    aliases: WordList.pipe(
      S.annotateKey({ description: "Other spellings of the term" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    mistake: DocumentText.pipe(
      S.annotateKey({ description: "A mistake someone makes with the term" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    ),
    broader: DocumentPath.pipe(
      S.annotateKey({ description: "The identifier of the broader term" }),
      S.OptionFromOptionalKey,
      S.withConstructorDefault(Effect.succeedNone)
    )
  }).pipe(
    closedFields,
    (schema) =>
      schema.check(
        S.makeFilter(({ description, vocabulary }) => O.isSome(description) !== O.isSome(vocabulary), {
          expected: "exactly one of description and vocabulary"
        })
      ),
    $I.annotate("TermFrontmatter", { description: "The label, definition and section of a glossary term" })
  )
) {
  static readonly decodeUnknownOption = S.decodeUnknownOption(TermFrontmatter)
  static readonly encodeEffect = S.encodeEffect(TermFrontmatter)
}

export declare namespace TermFrontmatter {
  /**
   * The encoded value of TermFrontmatter.
   *
   * @see {@link TermFrontmatter} for how the schema requires exactly one of `description` and `vocabulary`
   * @category models
   */
  export interface Encoded {
    readonly type: "Term"
    readonly title: string
    readonly description?: string
    readonly vocabulary?: string
    readonly section: string
    readonly aliases?: ReadonlyArray<string>
    readonly mistake?: string
    readonly broader?: string
  }
}

/**
 * A document's frontmatter, decoded by the schema of its type
 *
 * **Details**
 *
 * A document's frontmatter decoded by the schema of its `type`: one of the sixteen, closed on `type`.
 *
 * @see {@link DocumentFrontmatter.Encoded} for the input alternatives including `DecisionFrontmatter.Encoded` and `HistoryFrontmatter.Encoded`
 * @category models
 */
export const DocumentFrontmatter = DocumentTypeName.mapMembers(() =>
  Tuple.make(
    DecisionFrontmatter,
    HistoryFrontmatter,
    ReferenceFrontmatter,
    ResearchFrontmatter,
    PlanFrontmatter,
    GoalFrontmatter,
    StandardFrontmatter,
    BriefFrontmatter,
    ExplorationFrontmatter,
    CaptureFrontmatter,
    DecisionsFrontmatter,
    IndexFrontmatter,
    GuideFrontmatter,
    NoteFrontmatter,
    GlossaryFrontmatter,
    TermFrontmatter
  )
).pipe(
  S.toTaggedUnion("type"),
  $I.annotate("DocumentFrontmatter", { description: "A document's frontmatter, decoded by the schema of its type" }),
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema),
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type DocumentFrontmatter = typeof DocumentFrontmatter.Type

export declare namespace DocumentFrontmatter {
  /**
   * The encoded value of `DocumentFrontmatter`, written out.
   *
   * @see {@link DocumentFrontmatter} for the schema that distinguishes the cases including `DecisionFrontmatter.Encoded` and `HistoryFrontmatter.Encoded`
   * @category models
   */
  export type Encoded =
    | DecisionFrontmatter.Encoded
    | HistoryFrontmatter.Encoded
    | ReferenceFrontmatter.Encoded
    | ResearchFrontmatter.Encoded
    | PlanFrontmatter.Encoded
    | GoalFrontmatter.Encoded
    | StandardFrontmatter.Encoded
    | BriefFrontmatter.Encoded
    | ExplorationFrontmatter.Encoded
    | CaptureFrontmatter.Encoded
    | DecisionsFrontmatter.Encoded
    | IndexFrontmatter.Encoded
    | GuideFrontmatter.Encoded
    | NoteFrontmatter.Encoded
    | GlossaryFrontmatter.Encoded
    | TermFrontmatter.Encoded
}

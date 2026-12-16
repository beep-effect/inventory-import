/**
 * Resolve frontmatter identifiers against the documents already read into the corpus.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as Inspectable from "effect/Inspectable"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { legacyValues } from "../Decisions/Decisions.data.ts"
import { DecisionId, decisionFile, resolveDecisionFile } from "../Decisions/Decisions.schema.ts"
import type { Document } from "./Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { DocumentFrontmatter, DocumentIdentifier, DocumentTypeName, linkFields } from "./DocumentType.schema.ts"
import { DocumentPath } from "./FrontmatterValue.schema.ts"
import { originAction } from "./Origins.rules.ts"

type Documents = HashMap.HashMap<string, Document>
type Definition = (typeof linkFields)[number]

const missing = (reason: string) => FieldTarget.cases.Missing.make({ reason })

/** The document a written identifier names, and the kind it must be. */
const addressOf = (id: DocumentIdentifier): { readonly kind: string; readonly path: string } =>
  DocumentIdentifier.match(id, {
    Term: ({ slug }) => ({ kind: "Term", path: `docs/terms/${slug}.md` }),
    Goal: ({ slug }) => ({ kind: "Goal", path: `goals/${slug}/SPEC.md` }),
    Step: ({ slug }) => ({ kind: "Goal", path: `goals/${slug}/SPEC.md` }),
    Exploration: ({ slug }) => ({
      kind: "Exploration",
      path: `explorations/${slug}/README.md`
    }),
    Decision: (reference) => ({
      kind: "Decision",
      path: decisionFile(reference)
    })
  })

/** Whether the document found has the type its identifier names. */
const hasRightType = (input: {
  readonly id: DocumentIdentifier
  readonly doc: Document
  readonly kind: string
}): boolean => {
  const { id, doc, kind } = input
  return DocumentIdentifier.guards.Decision(id)
    ? O.isSome(
        resolveDecisionFile({
          reference: id,
          isDecision: () => O.contains(doc.type, kind)
        })
      )
    : O.contains(doc.type, kind)
}

/** The line of a numbered plan step, none for any other identifier, or why the step cannot be found. */
const stepLine = (input: {
  readonly id: DocumentIdentifier
  readonly byPath: Documents
  readonly target: string
}): Result.Result<O.Option<number>, FieldTarget> => {
  const { id, byPath, target } = input
  if (!DocumentIdentifier.guards.Step(id)) return Result.succeed(O.none())
  const rows = byPath.pipe(
    HashMap.get(target),
    O.flatMap((plan) => (O.contains(plan.type, "Plan") ? R.get(plan.steps, id.number) : O.none()))
  )
  if (O.isNone(rows)) return Result.fail(missing(`goal exists but has no step ${id.number} in ${target}`))
  if (rows.value.length > 1)
    return Result.fail(
      FieldTarget.cases.Ambiguous.make({
        reason: `step ${id.number} occurs on lines ${A.join(A.map(rows.value, String), ", ")} in ${target}`
      })
    )
  return Result.succeed(O.some(rows.value[0]))
}

/** The part of its target a step or a decision part names. */
const partOf = (id: DocumentIdentifier) => {
  if (DocumentIdentifier.guards.Step(id)) return O.some(id.number)
  return DocumentIdentifier.guards.Decision(id) ? id.part : O.none()
}

/** The kind written with its article, as a reason reads it. */
const named = (kind: string): string => `names ${kind === "Exploration" ? "an" : "a"} ${kind}`

/**
 * Resolve the written kind before applying the field's target restriction.
 *
 * @category getters
 */
export const resolveIdentifier = (input: {
  readonly value: string
  readonly byPath: Documents
  readonly targets: ReadonlyArray<string>
}): FieldTarget => {
  const { value, byPath, targets } = input
  const decoded = DocumentIdentifier.decodeUnknownOption(value)
  if (O.isNone(decoded)) return missing("expected a goal, exploration, decision, term or numbered plan step identifier")
  const id = decoded.value
  const { kind, path } = addressOf(id)
  const doc = HashMap.get(byPath, path)
  if (O.isNone(doc)) return missing(`no such ${Str.toLowerCase(kind)} at ${path}`)
  if (!hasRightType({ id, doc: doc.value, kind }))
    return FieldTarget.cases.WrongKind.make({
      reason: `${path} has type ${O.getOrElse(doc.value.type, () => "(none)")}, expected ${kind}`
    })
  const { target, addressKind } = DocumentIdentifier.guards.Step(id)
    ? { target: `goals/${id.slug}/PLAN.md`, addressKind: "Step" }
    : { target: path, addressKind: kind }
  const line = stepLine({ id, byPath, target })
  if (Result.isFailure(line)) return line.failure
  if (!A.contains(targets, addressKind)) return FieldTarget.cases.WrongKind.make({ reason: named(addressKind) })
  return FieldTarget.cases.Resolved.make({
    path: target,
    part: partOf(id),
    line: line.success
  })
}

/** One value of a link field, with what it is read against. */
interface Entry {
  readonly field: Definition
  readonly raw: unknown
  readonly entry: unknown
  readonly single: boolean
}

/** Why a value cannot be read as an identifier, in the order they are asked. */
const entryChecks: ReadonlyArray<readonly [(input: Entry) => boolean, (input: Entry) => string]> = [
  [({ field, raw }) => field.name === "terms" && !A.isArray(raw), () => "expected a list of term identifiers"],
  [
    ({ entry }) => typeof entry !== "string",
    ({ single }) => (single ? "expected one text identifier" : "expected a text identifier")
  ],
  [
    ({ field, raw, entry }) => field.name === "confirms" && (!A.isArray(raw) || !S.is(DecisionId)(entry)),
    () => "expected a list of whole decision identifiers"
  ]
]

/** Whether frozen prose keeps this value as it was written before identifiers. */
const isLegacy = (input: {
  readonly document: Document
  readonly field: Definition
  readonly raw: unknown
  readonly written: string
}): boolean =>
  A.some(
    legacyValues,
    (one) =>
      one.file === input.document.path &&
      one.key === input.field.name &&
      one.value === input.written &&
      input.raw === input.written
  )

/** Where one value of a link field leads. */
const entryTarget = (
  input: Entry & {
    readonly written: string
    readonly document: Document
    readonly byPath: Documents
    readonly targets: ReadonlyArray<string>
  }
): FieldTarget =>
  A.findFirst(entryChecks, ([fails]) => fails(input)).pipe(
    O.map(([, problem]) => problem(input)),
    O.match({
      onSome: missing,
      onNone: () =>
        isLegacy(input)
          ? FieldTarget.cases.Legacy.make({
              reason: "frozen prose predates decision identifiers"
            })
          : resolveIdentifier({
              value: input.written,
              byPath: input.byPath,
              targets: input.targets
            })
    })
  )

/** The values of a single field, retaining the original spelling on each edge. */
const edgesOf = (input: {
  readonly field: Definition
  readonly targets: ReadonlyArray<string>
  readonly document: Document
  readonly mapping: Frontmatter.Mapping
  readonly byPath: Documents
}): ReadonlyArray<Edge.Field> => {
  const { field, document, mapping } = input
  const raw = mapping.fields[field.name]
  const keyLine = mapping.keys[field.name]
  if (keyLine === undefined) return []
  const single = field.schema === DocumentPath
  const values = !single && A.isArray(raw) ? raw : [raw]
  const itemLines = mapping.itemLines[field.name] ?? []
  return A.map(values, (entry: unknown, index) => {
    const written = Inspectable.toStringUnknown(entry, 0)
    return Edge.cases.Field.make({
      from: document.path,
      line: single ? keyLine : (itemLines[index] ?? keyLine),
      field: field.name,
      written,
      target: entryTarget({ ...input, raw, entry, single, written })
    })
  })
}

/** Whether an origin field stands where only a typed goal specification, reference or note may hold one. */
const misplacedOrigin = (input: {
  readonly field: Definition
  readonly type: O.Option<DocumentTypeName>
  readonly path: string
}): boolean => {
  const { field, type, path } = input
  if (field.name !== "from" && field.name !== "about" && field.name !== "carriedFrom") return false
  return O.isNone(type) || (O.contains(type, "Goal") && !/^goals\/[^/]+\/SPEC\.md$/.test(path))
}

/** Whether a `from` the type no longer declares still names its origin, read against a goal or exploration. */
const historicalFrom = (input: {
  readonly field: Definition
  readonly type: DocumentTypeName
  readonly mapping: Frontmatter.Mapping
  readonly fields: R.ReadonlyRecord<string, unknown>
}): boolean =>
  input.field.name === "from" &&
  originAction({ type: input.type, value: input.mapping.fields.from }) !== undefined &&
  !R.has(input.fields, "from")

/**
 * Every declared link field written by a document.
 *
 * @category getters
 */
export const fieldEdges = (input: {
  readonly document: Document
  readonly byPath: Documents
}): ReadonlyArray<Edge.Field> => {
  const mapping = input.document.frontmatter
  const type = O.flatMap(input.document.type, DocumentTypeName.decodeUnknownOption)
  if (!Frontmatter.guards.Mapping(mapping)) return []
  const fields: R.ReadonlyRecord<string, unknown> = O.isSome(type)
    ? DocumentFrontmatter.cases[type.value].fields
    : R.empty<string, unknown>()
  return A.flatMap(linkFields, (field) => {
    const line = mapping.keys[field.name]
    if (line !== undefined && misplacedOrigin({ field, type, path: input.document.path })) {
      return [
        Edge.cases.Field.make({
          from: input.document.path,
          line,
          field: field.name,
          written: Inspectable.toStringUnknown(mapping.fields[field.name], 0),
          target: FieldTarget.cases.WrongKind.make({
            reason: "origin fields belong to a typed goal specification, reference or note"
          })
        })
      ]
    }
    if (O.isNone(type)) return []
    const historical = historicalFrom({ field, type: type.value, mapping, fields })
    return R.has(fields, field.name) || historical
      ? edgesOf({
          ...input,
          field,
          mapping,
          targets: historical ? ["Goal", "Exploration"] : field.targets
        })
      : []
  })
}

/**
 * The reason a field does not resolve, together with its permitted target kinds.
 *
 * @category getters
 */
export const fieldIssue = (edge: Edge.Field): O.Option<string> => {
  const target = edge.target
  if (FieldTarget.guards.Resolved(target)) return O.none()
  return O.map(
    A.findFirst(linkFields, (field) => field.name === edge.field),
    (field) =>
      `${edge.from}:${edge.line}  ${edge.field}: ${edge.written} — ${target.reason}; takes ${A.join(field.targets, " or ")}`
  )
}

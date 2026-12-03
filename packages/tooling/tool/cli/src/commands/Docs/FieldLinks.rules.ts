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
const decodeId = S.decodeUnknownOption(DocumentIdentifier)

/** Resolve the written kind before applying the field's target restriction. */
export const resolveIdentifier = (input: {
  readonly value: string
  readonly byPath: Documents
  readonly targets: ReadonlyArray<string>
}): FieldTarget => {
  const { value, byPath, targets } = input
  const decoded = decodeId(value)
  if (O.isNone(decoded)) return missing("expected a goal, exploration, decision, term or numbered plan step identifier")
  const id = decoded.value
  const { kind, path } = DocumentIdentifier.match(id, {
    Term: ({ slug }) => ({ kind: "Term", path: `docs/terms/${slug}.md` }),
    Goal: ({ slug }) => ({ kind: "Goal", path: `goals/${slug}/SPEC.md` }),
    Step: ({ slug }) => ({ kind: "Goal", path: `goals/${slug}/SPEC.md` }),
    Exploration: ({ slug }) => ({ kind: "Exploration", path: `explorations/${slug}/README.md` }),
    Decision: (reference) => ({ kind: "Decision", path: decisionFile(reference) })
  })
  const doc = HashMap.get(byPath, path)
  if (O.isNone(doc)) return missing(`no such ${Str.toLowerCase(kind)} at ${path}`)
  const rightType = DocumentIdentifier.guards.Decision(id)
    ? O.isSome(resolveDecisionFile({ reference: id, isDecision: () => O.contains(doc.value.type, kind) }))
    : O.contains(doc.value.type, kind)
  if (!rightType)
    return FieldTarget.cases.WrongKind.make({
      reason: `${path} has type ${O.getOrElse(doc.value.type, () => "(none)")}, expected ${kind}`
    })
  const target = DocumentIdentifier.guards.Step(id) ? `goals/${id.slug}/PLAN.md` : path
  let line = O.none<number>()
  if (DocumentIdentifier.guards.Step(id)) {
    const rows = O.flatMap(HashMap.get(byPath, target), (plan) =>
      O.contains(plan.type, "Plan") ? R.get(plan.steps, id.number) : O.none()
    )
    if (O.isNone(rows)) return missing(`goal exists but has no step ${id.number} in ${target}`)
    if (rows.value.length > 1)
      return FieldTarget.cases.Ambiguous.make({
        reason: `step ${id.number} occurs on lines ${A.join(A.map(rows.value, String), ", ")} in ${target}`
      })
    line = O.some(rows.value[0])
  }
  const addressKind = DocumentIdentifier.guards.Step(id) ? "Step" : kind
  if (!A.contains(targets, addressKind))
    return FieldTarget.cases.WrongKind.make({
      reason: `names ${addressKind === "Exploration" ? "an" : "a"} ${addressKind}`
    })
  return FieldTarget.cases.Resolved.make({
    path: target,
    part: DocumentIdentifier.guards.Step(id)
      ? O.some(id.number)
      : DocumentIdentifier.guards.Decision(id)
        ? id.part
        : O.none(),
    line
  })
}

/** The values of a single field, retaining the original spelling on each edge. */
const edgesOf = (input: {
  readonly field: Definition
  readonly targets: ReadonlyArray<string>
  readonly document: Document
  readonly mapping: Frontmatter.Mapping
  readonly byPath: Documents
}): ReadonlyArray<Edge.Field> => {
  const { field, document, mapping, byPath, targets } = input
  const raw = mapping.fields[field.name]
  const keyLine = mapping.keys[field.name]
  if (keyLine === undefined) return []
  const single = field.schema === DocumentPath
  const values = !single && A.isArray(raw) ? raw : [raw]
  return A.map(values, (entry: unknown, index) => {
    const line = single ? keyLine : (mapping.itemLines[field.name]?.[index] ?? keyLine)
    if (field.name === "terms" && !A.isArray(raw))
      return Edge.cases.Field.make({
        from: document.path,
        line,
        field: field.name,
        written: Inspectable.toStringUnknown(entry, 0),
        target: missing("expected a list of term identifiers")
      })
    if (typeof entry !== "string")
      return Edge.cases.Field.make({
        from: document.path,
        line,
        field: field.name,
        written: Inspectable.toStringUnknown(entry, 0),
        target: missing(single ? "expected one text identifier" : "expected a text identifier")
      })
    const written = entry
    if (field.name === "confirms" && (!A.isArray(raw) || O.isNone(S.decodeOption(DecisionId)(written))))
      return Edge.cases.Field.make({
        from: document.path,
        line,
        field: field.name,
        written,
        target: missing("expected a list of whole decision identifiers")
      })
    const value = field.name === "goals" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(written) ? `goals/${written}` : written
    const kept = A.some(
      legacyValues,
      (one) => one.file === document.path && one.key === field.name && one.value === written && raw === written
    )
    const target = kept
      ? FieldTarget.cases.Legacy.make({ reason: "frozen prose predates decision identifiers" })
      : resolveIdentifier({ value, byPath, targets })
    return Edge.cases.Field.make({ from: document.path, line, field: field.name, written, target })
  })
}

/** Every declared link field written by a document. */
export const fieldEdges = (input: {
  readonly document: Document
  readonly byPath: Documents
}): ReadonlyArray<Edge.Field> => {
  const mapping = input.document.frontmatter
  const type = O.flatMap(input.document.type, S.decodeUnknownOption(DocumentTypeName))
  if (!Frontmatter.guards.Mapping(mapping)) return []
  const fields: Readonly<Record<string, unknown>> = O.isSome(type) ? DocumentFrontmatter.cases[type.value].fields : {}
  return A.flatMap(linkFields, (field) => {
    const line = mapping.keys[field.name]
    const origin = field.name === "from" || field.name === "about" || field.name === "carriedFrom"
    if (
      origin &&
      line !== undefined &&
      (O.isNone(type) || (O.contains(type, "Goal") && !/^goals\/[^/]+\/SPEC\.md$/.test(input.document.path)))
    ) {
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
    const historical =
      field.name === "from" &&
      originAction({ type: type.value, value: mapping.fields.from }) !== undefined &&
      !R.has(fields, "from")
    return R.has(fields, field.name) || historical
      ? edgesOf({ ...input, field, mapping, targets: historical ? ["Goal", "Exploration"] : field.targets })
      : []
  })
}

/** The reason a field does not resolve, together with its permitted target kinds. */
export const fieldIssue = (edge: Edge.Field): O.Option<string> => {
  const target = edge.target
  if (FieldTarget.guards.Resolved(target)) return O.none()
  return O.map(
    A.findFirst(linkFields, (field) => field.name === edge.field),
    (field) =>
      `${edge.from}:${edge.line}  ${edge.field}: ${edge.written} — ${target.reason}; takes ${A.join(field.targets, " or ")}`
  )
}

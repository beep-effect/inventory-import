/**
 * Resolve frontmatter identifiers against the documents already read into the corpus.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { legacyValues } from "../Decisions/Decisions.data.ts"
import { decisionFile, resolveDecisionFile } from "../Decisions/Decisions.schema.ts"
import type { Document } from "./Corpus.schema.ts"
import { Edge, FieldTarget, Frontmatter } from "./Corpus.schema.ts"
import { DocumentFrontmatter, DocumentIdentifier, DocumentTypeName, linkFields } from "./DocumentType.schema.ts"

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
  if (O.isNone(decoded)) return missing("expected a goal, exploration, decision or numbered plan step identifier")
  const id = decoded.value
  const packet = typeof id === "string"
  const [base, step] = packet ? Str.split("#")(id) : []
  const goal = packet && Str.startsWith("goals/")(id)
  const kind = packet ? (goal ? "Goal" : "Exploration") : "Decision"
  const path = packet ? `${base}/${goal ? "SPEC" : "README"}.md` : decisionFile(id)
  const doc = HashMap.get(byPath, path)
  if (O.isNone(doc)) return missing(`no such ${Str.toLowerCase(kind)} at ${path}`)
  const rightType = packet
    ? O.contains(doc.value.type, kind)
    : O.isSome(
        resolveDecisionFile({
          reference: id,
          isDecision: (file) => O.exists(HashMap.get(byPath, file), (document) => O.contains(document.type, "Decision"))
        })
      )
  if (!rightType)
    return FieldTarget.cases.WrongKind.make({
      reason: `${path} has type ${O.getOrElse(doc.value.type, () => "(none)")}, expected ${kind}`
    })
  const actual = step === undefined ? kind : "Step"
  const target = step === undefined ? path : `${base}/PLAN.md`
  const line =
    step === undefined
      ? O.none<number>()
      : O.flatMap(HashMap.get(byPath, target), (plan) =>
          O.contains(plan.type, "Plan") ? R.get(plan.steps, step) : O.none()
        )
  if (step !== undefined && O.isNone(line)) return missing(`goal exists but has no step ${step} in ${target}`)
  if (!A.contains(targets, actual)) return FieldTarget.cases.WrongKind.make({ reason: `names a ${actual}` })
  return FieldTarget.cases.Resolved.make({ path: target, part: packet ? O.fromUndefinedOr(step) : id.part, line })
}

/** The values of a single field, retaining the original spelling on each edge. */
const edgesOf = (input: {
  readonly field: Definition
  readonly document: Document
  readonly mapping: Frontmatter.Mapping
  readonly byPath: Documents
}): ReadonlyArray<Edge.Field> => {
  const { field, document, mapping, byPath } = input
  const raw = mapping.fields[field.name]
  const line = mapping.keys[field.name]
  if (line === undefined) return []
  const decoded = S.decodeUnknownOption(field.schema)(raw)
  if (O.isNone(decoded)) return []
  return A.map(A.ensure<string>(decoded.value), (written) => {
    const value = field.name === "goals" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(written) ? `goals/${written}` : written
    const kept = A.some(
      legacyValues,
      (one) => one.file === document.path && one.key === field.name && one.value === written && raw === written
    )
    const target = kept
      ? FieldTarget.cases.Legacy.make({ reason: "frozen prose predates decision identifiers" })
      : resolveIdentifier({ value, byPath, targets: field.targets })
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
  if (O.isNone(type) || !Frontmatter.guards.Mapping(mapping)) return []
  const fields: Readonly<Record<string, unknown>> = DocumentFrontmatter.cases[type.value].fields
  return A.flatMap(linkFields, (field) => (R.has(fields, field.name) ? edgesOf({ ...input, field, mapping }) : []))
}

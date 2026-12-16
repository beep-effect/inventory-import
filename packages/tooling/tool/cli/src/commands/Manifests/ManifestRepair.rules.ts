/**
 * Applies a metadata edit plan to JSON text without regenerating neighboring fields.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { ts as Ts } from "ts-morph"

import { appendJson, duplicateKeys, fieldName, fields, jsonRoot } from "../../internal/jsonEdits.ts"
import type { ManifestEdit } from "./ManifestMetadata.rules.ts"

const encode = S.encodeOption(S.fromJsonString(S.Unknown, { space: 2 }))

// Match the formatter's metadata order without sorting authored keys.
const insertionPoint = (input: { readonly node: Ts.ObjectLiteralExpression; readonly edit: ManifestEdit }) => {
  const { node, edit } = input
  if (edit.parent !== undefined || (edit.key !== "license" && edit.key !== "repository"))
    return O.none<Ts.PropertyAssignment>()
  const anchors = edit.key === "license" ? ["repository", "bin", "type"] : ["bin", "type"]
  return A.findFirst(fields(node), (field) => A.some(anchors, (key) => fieldName(field) === key))
}

const replaceOrAdd = (input: {
  readonly text: string
  readonly document: Ts.JsonSourceFile
  readonly node: Ts.ObjectLiteralExpression
  readonly edit: ManifestEdit
}): O.Option<string> => {
  const { text, document, node, edit } = input
  const at = O.getOrUndefined(A.findFirst(fields(node), (property) => fieldName(property) === edit.key))
  const start = (at ?? node).getStart(document)
  const toStart = Str.slice(0, start)(text)
  const line = O.getOrElse(Str.lastIndexOf("\n")(toStart), () => -1)
  const indent = /^[ \t]*/.exec(Str.slice(line + 1)(toStart))?.[0] ?? ""
  const newline = /\r\n/.test(text) ? "\r\n" : "\n"
  return O.flatMap(encode(edit.value), (value) => {
    const body = Str.replaceAll("\n", `${newline}${indent}${at === undefined ? "  " : ""}`)(value)
    if (at !== undefined)
      return O.some(`${Str.slice(0, at.initializer.getStart(document))(text)}${body}${Str.slice(at.end)(text)}`)
    const next = insertionPoint({ node, edit })
    if (O.isSome(next)) {
      const offset = next.value.getStart(document)
      const gap = Str.includes("\n")(text) ? `${newline}${indent}  ` : " "
      return O.some(`${Str.slice(0, offset)(text)}"${edit.key}": ${body},${gap}${Str.slice(offset)(text)}`)
    }
    return O.map(encode(edit.key), (key) => appendJson({ text, document, node, items: [`${key}: ${body}`] }))
  })
}

const editOne = (input: {
  readonly text: string
  readonly edit: ManifestEdit
  readonly edits: ReadonlyArray<ManifestEdit>
}): O.Option<string> => {
  const { text, edit, edits } = input
  const document = Ts.parseJsonText("package.json", text)
  return jsonRoot(document).pipe(
    O.filter((root) => !duplicateKeys(root)),
    O.flatMap((root) => {
      const { parent } = edit
      if (parent === undefined) return replaceOrAdd({ text, document, node: root, edit })
      const node = O.getOrUndefined(A.findFirst(fields(root), (field) => fieldName(field) === parent))?.initializer
      if (node !== undefined && Ts.isObjectLiteralExpression(node))
        return duplicateKeys(node) ? O.none() : replaceOrAdd({ text, document, node, edit })
      const value = R.fromEntries(
        A.map(
          A.filter(edits, (change) => change.parent === parent),
          (change) => [change.key, change.value]
        )
      )
      return replaceOrAdd({ text, document, node: root, edit: { key: parent, value } })
    })
  )
}

/**
 * Replaces existing fields or appends missing ones, preserving untouched bytes.
 *
 * @category formatting
 */
export const repairText = (input: {
  readonly text: string
  readonly edits: ReadonlyArray<ManifestEdit>
}): O.Option<string> =>
  A.reduce(input.edits, O.some(input.text), (current, edit) =>
    O.flatMap(current, (text) => editOne({ text, edit, edits: input.edits }))
  )

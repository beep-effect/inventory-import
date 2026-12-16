/**
 * JSON syntax helpers for editing manifest fields while keeping neighboring text and key order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { ts as Ts } from "ts-morph"

/**
 * Appends JSON entries, preserving the original text including conditional key order.
 *
 * @category formatting
 */
export const appendJson = (input: {
  readonly text: string
  readonly document: Ts.JsonSourceFile
  readonly node: Ts.ObjectLiteralExpression | Ts.ArrayLiteralExpression
  readonly items: ReadonlyArray<string>
}): string => {
  if (A.isReadonlyArrayEmpty(input.items)) return input.text
  const children: ReadonlyArray<Ts.Node> = Ts.isObjectLiteralExpression(input.node)
    ? input.node.properties
    : input.node.elements
  const start = input.node.getStart(input.document)
  const last = O.getOrUndefined(A.last(children))
  const at = last?.end ?? start + 1
  const spaced = /\r?\n/.exec(Str.slice(start, input.node.end)(input.text))
  const first = children[0]
  const lineIndent = (offset: number): string =>
    /^[ \t]*/.exec(
      Str.slice(O.getOrElse(Str.lastIndexOf("\n")(Str.slice(0, offset)(input.text)), () => -1) + 1, offset)(input.text)
    )?.[0] ?? ""
  const indent = first !== undefined ? lineIndent(first.getStart(input.document)) : `${lineIndent(start)}  `
  const gap = spaced !== null ? `${spaced[0]}${indent}` : " "
  const prefix = O.match(A.last(children), { onNone: () => (spaced === null ? "" : gap), onSome: () => `,${gap}` })
  return `${Str.slice(0, at)(input.text)}${prefix}${A.join(input.items, `,${gap}`)}${Str.slice(at)(input.text)}`
}

/**
 * Lists the property assignments in source order.
 *
 * @category getters
 */
export const fields = (object: Ts.ObjectLiteralExpression): ReadonlyArray<Ts.PropertyAssignment> =>
  A.filter(object.properties, Ts.isPropertyAssignment)

/**
 * Returns the string key of a JSON property.
 *
 * @category getters
 */
export const fieldName = (property: Ts.PropertyAssignment): string =>
  Ts.isStringLiteral(property.name) ? property.name.text : ""

/**
 * Checks whether two JSON properties have the same name.
 *
 * @category predicates
 */
export const duplicateKeys = (object: Ts.ObjectLiteralExpression): boolean => {
  const names = A.map(fields(object), fieldName)
  return A.length(A.dedupe(names)) !== A.length(names)
}

/**
 * Finds the root object of a parsed JSON document.
 *
 * @category getters
 */
export const jsonRoot = (document: Ts.JsonSourceFile) => {
  const statement = document.statements[0]
  if (
    statement === undefined ||
    !Ts.isExpressionStatement(statement) ||
    !Ts.isObjectLiteralExpression(statement.expression)
  )
    return O.none()
  return O.some(statement.expression)
}

/**
 * Finds a nested object whose keys are unambiguous.
 *
 * @category getters
 */
export const objectField = (root: Ts.ObjectLiteralExpression) => (key: string) => {
  const value = O.getOrUndefined(A.findFirst(fields(root), (property) => fieldName(property) === key))?.initializer
  return value !== undefined && Ts.isObjectLiteralExpression(value) && !duplicateKeys(value) ? O.some(value) : O.none()
}

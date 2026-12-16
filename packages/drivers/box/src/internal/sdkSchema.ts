/**
 * How the generator reads one TypeScript type of box-node-sdk: as the text of an Effect schema and the text of the
 * type that schema encodes to, written side by side so the generated `Encoded` types never drift from their schemas.
 *
 * **Details**
 *
 * A type the driver cannot decode (a function, an intersection, a stream) becomes `S.Unknown` and is noted as
 * constrained, so the command can say which ones it met. A reference to another declaration of the SDK becomes a
 * suspended schema, so the generated declarations can refer to each other in any order.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { identity, pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Match from "effect/Match"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ts } from "ts-morph"

/** One schema as text: its base, the operations piped onto it, its encoded type, and what it refers to. */
export interface Rendered {
  /** The schema's base expression, before any pipe. */
  readonly base: string
  /** The operations piped onto the base, in order. */
  readonly pipes: ReadonlyArray<string>
  /** The TypeScript type the schema encodes to. */
  readonly encoded: string
  /** Whether a literal member is written in this schema itself, outside any nested struct's fields. */
  readonly literal: boolean
  /** The SDK declarations the schema refers to. */
  readonly refs: ReadonlyArray<string>
}

/** One field of a struct: its key, whether it may be missing, its schema and the SDK's words for it. */
export interface GeneratedField {
  /** The field's key as it is written: an identifier, or a quoted string. */
  readonly key: string
  /** Whether the key may be missing. */
  readonly optional: boolean
  /** The field's schema. */
  readonly rendered: Rendered
  /** The SDK's doc comment for the field, on one line, when it has one. */
  readonly description: O.Option<string>
}

/** What the generator knows while it reads the SDK: the names it can refer to, and the types it could not decode. */
export interface GenerationState {
  /** Every declaration of the SDK that becomes a schema. */
  readonly declarationNames: HashSet.HashSet<string>
  /** Every declaration whose shape names a byte or event stream. */
  readonly nonJsonDeclarationNames: HashSet.HashSet<string>
  /** The types met that became `S.Unknown`. */
  readonly constrainedTypes: MutableHashSet.MutableHashSet<string>
}

/** A type node, read in the state it is read in. */
interface Reading<Node> {
  readonly node: Node
  readonly state: GenerationState
}

/** A word of a byte or event stream in a signature. */
export const streamingSignature = /\b(?:ByteStream|EventStream)\b/

const identifierName = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/** A value as a JavaScript literal: a string quoted the way JSON quotes it. */
export const literalText = (value: string | number | boolean): string => JSON.stringify(value)

/** A key as it is written in an object: an identifier as it is, anything else quoted. */
export const keyText = (name: string): string => (identifierName.test(name) ? name : literalText(name))

/** The schema as one expression. */
export const schemaText = (rendered: Rendered): string =>
  A.match(rendered.pipes, {
    onEmpty: () => rendered.base,
    onNonEmpty: (pipes) => `${rendered.base}.pipe(${A.join(pipes, ", ")})`
  })

/** Whether a list holds exactly one item. */
const isSingle = <Item>(items: A.NonEmptyReadonlyArray<Item>): boolean => A.isReadonlyArrayEmpty(A.tailNonEmpty(items))

const leaf = (written: { readonly base: string; readonly encoded: string }): Rendered => ({
  base: written.base,
  pipes: [],
  encoded: written.encoded,
  literal: false,
  refs: []
})

const unknownOf = (reading: Reading<string>): Rendered => {
  MutableHashSet.add(reading.state.constrainedTypes, reading.node)
  return leaf({ base: "S.Unknown", encoded: "unknown" })
}

const piped = (step: {
  readonly rendered: Rendered
  readonly operation: string
  readonly encoded: string
}): Rendered => ({
  ...step.rendered,
  pipes: A.append(step.rendered.pipes, step.operation),
  encoded: step.encoded
})

const arrayOf = (rendered: Rendered): Rendered =>
  piped({ rendered, operation: "S.Array", encoded: `ReadonlyArray<${rendered.encoded}>` })

const recordOf = (rendered: Rendered): Rendered => ({
  base: `S.Record(S.String, ${schemaText(rendered)})`,
  pipes: [],
  encoded: `{ readonly [x: string]: ${rendered.encoded} }`,
  literal: rendered.literal,
  refs: rendered.refs
})

/** A reference to another declaration of the SDK, suspended so declarations may refer to each other in any order. */
export const referenceTo = (name: string): Rendered => ({
  base: `S.suspend((): S.Codec<${name}, ${name}.Encoded> => ${name})`,
  pipes: [],
  encoded: `${name}.Encoded`,
  literal: false,
  refs: [name]
})

const textOf = (name: ts.PropertyName): O.Option<string> =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? O.some(name.text) : O.none()

/** A qualified type name as it is written. */
export const typeNameText = (node: ts.EntityName): string =>
  ts.isIdentifier(node) ? node.text : `${typeNameText(node.left)}.${node.right.text}`

/** A literal type's value; `null` stays apart from the values a literal schema takes. */
type LiteralRead = O.Option<string | number | boolean>

const literalOf = (node: ts.LiteralTypeNode): LiteralRead =>
  Match.value(node.literal).pipe(
    Match.when(ts.isStringLiteral, (literal) => O.some<string | number | boolean>(literal.text)),
    Match.when(ts.isNumericLiteral, (literal) => O.some<string | number | boolean>(Number(literal.text))),
    Match.when({ kind: ts.SyntaxKind.TrueKeyword }, () => O.some<string | number | boolean>(true)),
    Match.when({ kind: ts.SyntaxKind.FalseKeyword }, () => O.some<string | number | boolean>(false)),
    Match.orElse(() => O.none<string | number | boolean>())
  )

const literalSchema = (values: A.NonEmptyReadonlyArray<string | number | boolean>): Rendered => ({
  base: isSingle(values)
    ? `S.Literal(${literalText(A.headNonEmpty(values))})`
    : `LiteralKit([${A.join(A.map(values, literalText), ", ")}])`,
  pipes: [],
  encoded: A.join(A.map(values, literalText), " | "),
  literal: A.some(values, P.isString),
  refs: []
})

const isNullLiteral = (node: ts.LiteralTypeNode): boolean => node.literal.kind === ts.SyntaxKind.NullKeyword

const schemaForLiteral = (node: ts.LiteralTypeNode): Rendered =>
  isNullLiteral(node)
    ? leaf({ base: "S.Null", encoded: "null" })
    : O.match(literalOf(node), {
        onNone: () => leaf({ base: "S.Unknown", encoded: "unknown" }),
        onSome: (value) => literalSchema([value])
      })

/** The SDK's doc comment for a node, on one line, when it has one. */
export const docOf = (node: ts.Node): O.Option<string> =>
  pipe(
    ts.getJSDocCommentsAndTags(node),
    A.filter(ts.isJSDoc),
    A.map((doc) => ts.getTextOfJSDocComment(doc.comment)),
    A.filter(P.isString),
    A.join(" "),
    Str.replace(/\s+/g, " "),
    O.liftPredicate(Str.isNonEmpty),
    O.map(Str.replace(/^\s+|\s+$/g, ""))
  )

/** A property of a type literal or a class as a field, unless it has no type or is the SDK's raw payload. */
export const fieldOf = (reading: Reading<ts.PropertySignature | ts.PropertyDeclaration>): O.Option<GeneratedField> =>
  pipe(
    O.fromUndefinedOr(reading.node.type),
    O.flatMap((type) =>
      pipe(
        textOf(reading.node.name),
        O.filter((name) => name !== "rawData"),
        O.map((name): GeneratedField => ({
          key: keyText(name),
          optional: P.isNotUndefined(reading.node.questionToken),
          rendered: schemaForType({ node: type, state: reading.state }),
          description: docOf(reading.node)
        }))
      )
    )
  )

/** A field's encoded member, as it is written in an interface or a type literal. */
export const encodedMember = (field: GeneratedField): string =>
  field.optional
    ? `readonly ${field.key}?: ${field.rendered.encoded} | undefined`
    : `readonly ${field.key}: ${field.rendered.encoded}`

const schemaForTypeLiteral = (reading: Reading<ts.TypeLiteralNode>): Rendered => {
  const fields = A.getSomes(
    A.map(reading.node.members, (member) =>
      ts.isPropertySignature(member) ? fieldOf({ node: member, state: reading.state }) : O.none<GeneratedField>()
    )
  )
  const indexes = A.getSomes(
    A.map(reading.node.members, (member) =>
      ts.isIndexSignatureDeclaration(member) ? O.fromUndefinedOr(member.type) : O.none<ts.TypeNode>()
    )
  )
  return A.match(fields, {
    onEmpty: () =>
      A.match(indexes, {
        onEmpty: () => recordOf(leaf({ base: "S.Unknown", encoded: "unknown" })),
        onNonEmpty: (types) => recordOf(schemaForType({ node: A.headNonEmpty(types), state: reading.state }))
      }),
    onNonEmpty: (present) => structOf(present)
  })
}

/** The fields of a struct as text, each on its own line with its mark and key annotation. */
export const fieldsText = (fields: ReadonlyArray<GeneratedField>): string =>
  A.join(
    A.map(fields, (field) => {
      const mark = field.rendered.literal
        ? "// literal-case: Box API values, sent and read as box-node-sdk writes them\n"
        : ""
      return `${mark}${field.key}: ${schemaText(fieldSchema(field))},`
    }),
    "\n"
  )

/** A field's schema, its key annotation first and its optionality last. */
export const fieldSchema = (field: GeneratedField): Rendered => {
  const described = O.match(field.description, {
    onNone: () => field.rendered.pipes,
    onSome: (description) =>
      A.append(field.rendered.pipes, `S.annotateKey({ description: ${literalText(description)} })`)
  })
  return { ...field.rendered, pipes: field.optional ? A.append(described, "S.optional") : described }
}

const structOf = (fields: A.NonEmptyReadonlyArray<GeneratedField>): Rendered => ({
  base: `S.Struct({\n${fieldsText(fields)}\n})`,
  pipes: [],
  encoded: `{ ${A.join(A.map(fields, encodedMember), "; ")} }`,
  literal: false,
  refs: A.flatMap(fields, (field) => field.rendered.refs)
})

/** The parts a union type is read into: its literals, its other members, and whether null or undefined is one. */
interface UnionParts {
  readonly nullable: boolean
  readonly undefinable: boolean
  readonly literals: ReadonlyArray<string | number | boolean>
  readonly members: ReadonlyArray<Rendered>
}

const unionPart = (reading: Reading<ts.TypeNode> & { readonly parts: UnionParts }): UnionParts => {
  const parts = reading.parts
  return Match.value(reading.node).pipe(
    Match.when({ kind: ts.SyntaxKind.NullKeyword }, () => ({ ...parts, nullable: true })),
    Match.when({ kind: ts.SyntaxKind.UndefinedKeyword }, () => ({ ...parts, undefinable: true })),
    Match.when(ts.isLiteralTypeNode, (literal) =>
      isNullLiteral(literal)
        ? { ...parts, nullable: true }
        : O.match(literalOf(literal), {
            onNone: () => parts,
            onSome: (value) => ({ ...parts, literals: A.append(parts.literals, value) })
          })
    ),
    Match.orElse((other) => ({
      ...parts,
      members: A.append(parts.members, schemaForType({ node: other, state: reading.state }))
    }))
  )
}

const unionOf = (members: A.NonEmptyReadonlyArray<Rendered>): Rendered =>
  isSingle(members)
    ? A.headNonEmpty(members)
    : {
        base: `S.Union([${A.join(A.map(members, schemaText), ", ")}])`,
        pipes: [],
        encoded: A.join(
          A.map(members, (member) => member.encoded),
          " | "
        ),
        literal: A.some(members, (member) => member.literal),
        refs: A.flatMap(members, (member) => member.refs)
      }

const dedupeRendered = (members: ReadonlyArray<Rendered>): ReadonlyArray<Rendered> =>
  A.dedupeWith(members, (left, right) => schemaText(left) === schemaText(right))

const schemaForUnion = (reading: Reading<ts.UnionTypeNode>): Rendered => {
  const parts = A.reduce(
    reading.node.types,
    { nullable: false, undefinable: false, literals: [], members: [] } satisfies UnionParts as UnionParts,
    (parts, type) => unionPart({ node: type, state: reading.state, parts })
  )
  const literals = A.match(parts.literals, {
    onEmpty: () => A.empty<Rendered>(),
    onNonEmpty: (values) => [literalSchema(A.dedupe(values))]
  })
  const base = A.match(dedupeRendered(A.appendAll(literals, parts.members)), {
    onEmpty: () => leaf({ base: "S.Unknown", encoded: "unknown" }),
    onNonEmpty: unionOf
  })
  const nullable = parts.nullable
    ? piped({ rendered: base, operation: "S.NullOr", encoded: `${base.encoded} | null` })
    : base
  return parts.undefinable
    ? piped({ rendered: nullable, operation: "S.UndefinedOr", encoded: `${nullable.encoded} | undefined` })
    : nullable
}

const withArgument = (
  reading: Reading<ts.TypeReferenceNode> & {
    readonly index: number
    readonly then: (rendered: Rendered) => Rendered
  }
): Rendered =>
  O.match(pipe(O.fromUndefinedOr(reading.node.typeArguments), O.flatMap(A.get(reading.index))), {
    onNone: () => unknownOf({ node: reading.node.getText(), state: reading.state }),
    onSome: (argument) => reading.then(schemaForType({ node: argument, state: reading.state }))
  })

/** The SDK names the driver reads as a fixed schema, each with its encoded type. */
const fixedReferences: ReadonlyArray<readonly [ReadonlyArray<string>, Rendered]> = [
  [["string", "String"], leaf({ base: "S.String", encoded: "string" })],
  [["number", "Number"], leaf({ base: "S.Finite", encoded: "number" })],
  [["boolean", "Boolean"], leaf({ base: "S.Boolean", encoded: "boolean" })],
  [["DateTime"], referenceTo("BoxSdkDateTime")],
  [["Date"], referenceTo("BoxSdkDate")],
  [["SerializedData"], referenceTo("BoxSerializedData")],
  [["CancellationToken"], leaf({ base: "S.instanceOf(AbortSignal)", encoded: "AbortSignal" })]
]

const schemaForName = (reading: Reading<string>): Rendered => {
  const fixed = A.findFirst(fixedReferences, ([names]) => A.contains(names, reading.node))
  if (O.isSome(fixed)) return fixed.value[1]
  return HashSet.has(reading.state.declarationNames, reading.node) ? referenceTo(reading.node) : unknownOf(reading)
}

const schemaForTypeReference = (reading: Reading<ts.TypeReferenceNode>): Rendered =>
  Match.value(typeNameText(reading.node.typeName)).pipe(
    Match.whenOr("Array", "ReadonlyArray", () => withArgument({ ...reading, index: 0, then: arrayOf })),
    Match.when("Record", () => withArgument({ ...reading, index: 1, then: recordOf })),
    Match.when("Promise", () => withArgument({ ...reading, index: 0, then: identity })),
    Match.orElse((name) => schemaForName({ node: name, state: reading.state }))
  )

const schemaForKeyword = (reading: Reading<ts.TypeNode>): Rendered =>
  Match.value(reading.node.kind).pipe(
    Match.when(ts.SyntaxKind.StringKeyword, () => leaf({ base: "S.String", encoded: "string" })),
    Match.when(ts.SyntaxKind.NumberKeyword, () => leaf({ base: "S.Finite", encoded: "number" })),
    Match.when(ts.SyntaxKind.BooleanKeyword, () => leaf({ base: "S.Boolean", encoded: "boolean" })),
    Match.when(ts.SyntaxKind.UndefinedKeyword, () => leaf({ base: "S.Undefined", encoded: "undefined" })),
    Match.when(ts.SyntaxKind.NullKeyword, () => leaf({ base: "S.Null", encoded: "null" })),
    Match.orElse(() => unknownOf({ node: reading.node.getText(), state: reading.state }))
  )

/** A type of the SDK as a schema and the type it encodes to. */
export const schemaForType = (reading: Reading<ts.TypeNode>): Rendered =>
  Match.value(reading.node).pipe(
    Match.when(ts.isParenthesizedTypeNode, (node) => schemaForType({ node: node.type, state: reading.state })),
    Match.when(ts.isArrayTypeNode, (node) => arrayOf(schemaForType({ node: node.elementType, state: reading.state }))),
    Match.when(ts.isTypeOperatorNode, (node) => schemaForType({ node: node.type, state: reading.state })),
    Match.when(ts.isUnionTypeNode, (node) => schemaForUnion({ node, state: reading.state })),
    Match.when(ts.isIntersectionTypeNode, (node) => unknownOf({ node: node.getText(), state: reading.state })),
    Match.when(ts.isLiteralTypeNode, schemaForLiteral),
    Match.when(ts.isTypeLiteralNode, (node) => schemaForTypeLiteral({ node, state: reading.state })),
    Match.when(ts.isTypeReferenceNode, (node) => schemaForTypeReference({ node, state: reading.state })),
    Match.orElse((node) => schemaForKeyword({ node, state: reading.state }))
  )

const memberType = (member: ts.TypeElement): O.Option<ts.TypeNode> =>
  ts.isPropertySignature(member) || ts.isIndexSignatureDeclaration(member) ? O.fromUndefinedOr(member.type) : O.none()

/** Whether a type names a byte or event stream, directly or through a declaration that does. */
export const namesStream = (reading: Reading<ts.TypeNode>): boolean =>
  streamingSignature.test(reading.node.getText()) ||
  Match.value(reading.node).pipe(
    Match.when(ts.isParenthesizedTypeNode, (node) => namesStream({ node: node.type, state: reading.state })),
    Match.when(ts.isArrayTypeNode, (node) => namesStream({ node: node.elementType, state: reading.state })),
    Match.when(ts.isTypeOperatorNode, (node) => namesStream({ node: node.type, state: reading.state })),
    Match.when(ts.isUnionTypeNode, (node) =>
      A.some(node.types, (type) => namesStream({ node: type, state: reading.state }))
    ),
    Match.when(ts.isIntersectionTypeNode, (node) =>
      A.some(node.types, (type) => namesStream({ node: type, state: reading.state }))
    ),
    Match.when(ts.isTypeLiteralNode, (node) =>
      A.some(node.members, (member) =>
        O.exists(memberType(member), (type) => namesStream({ node: type, state: reading.state }))
      )
    ),
    Match.when(
      ts.isTypeReferenceNode,
      (node) =>
        HashSet.has(reading.state.nonJsonDeclarationNames, typeNameText(node.typeName)) ||
        A.some(A.flatten(A.fromOption(O.fromUndefinedOr(node.typeArguments))), (type) =>
          namesStream({ node: type, state: reading.state })
        )
    ),
    Match.orElse(() => false)
  )

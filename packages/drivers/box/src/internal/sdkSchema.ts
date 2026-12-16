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
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { ts } from "ts-morph"

/**
 * One schema as text: its base, the operations piped onto it, its encoded type, and what it refers to.
 *
 * @category models
 */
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

/**
 * One field of a struct: its key, whether it may be missing, its schema and the SDK's words for it.
 *
 * @category models
 */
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

/**
 * A list of literal values long enough to be its own declaration, and the declaration it was first read in.
 *
 * @category models
 */
export interface HoistedKit {
  /** The name the values are declared under. */
  readonly name: string
  /** The declaration, payload or answer the values were first read in. */
  readonly owner: string
  /** The values, in the order the SDK first wrote them. */
  readonly values: A.NonEmptyReadonlyArray<LiteralValue>
}

/**
 * What the generator knows while it reads the SDK: the names it can refer to, the types it could not decode, and the
 * literal lists it declared on their own.
 *
 * @category models
 */
export interface GenerationState {
  /** Every declaration of the SDK that becomes a schema. */
  readonly declarationNames: HashSet.HashSet<string>
  /** Every declaration whose shape names a byte or event stream. */
  readonly nonJsonDeclarationNames: HashSet.HashSet<string>
  /** The types met that became `S.Unknown`. */
  readonly constrainedTypes: MutableHashSet.MutableHashSet<string>
  /** The declaration being read, which names a literal list it is the first to hold. */
  readonly owner: MutableRef.MutableRef<string>
  /** The literal lists declared on their own, by their values as text. */
  readonly kits: MutableHashMap.MutableHashMap<string, HoistedKit>
}

/**
 * A literal value of the SDK: a string, a number or a boolean.
 *
 * @category models
 */
export type LiteralValue = string | number | boolean

/**
 * The fewest values a literal list inside a field or a union has before it is declared on its own.
 *
 * @category constants
 */
export const hoistedKitSize = 8

/** A type node, read in the state it is read in. */
interface Reading<Node> {
  readonly node: Node
  readonly state: GenerationState
}

/**
 * A word of a byte or event stream in a signature.
 *
 * @category constants
 */
export const streamingSignature = /\b(?:ByteStream|EventStream)\b/

const identifierName = /^[A-Za-z_$][A-Za-z0-9_$]*$/

/** What a string literal escapes, each with what is written for it. */
const escapes: ReadonlyArray<readonly [RegExp, string]> = [
  [/\\/g, "\\\\"],
  [/"/g, '\\"'],
  [/\n/g, "\\n"],
  [/\r/g, "\\r"],
  [/\t/g, "\\t"],
  [/\u2028/g, "\\u2028"],
  [/\u2029/g, "\\u2029"]
]

/**
 * A value as a JavaScript literal: a string in double quotes with its quotes, backslashes and line breaks escaped.
 *
 * @category formatting
 */
export const literalText = (value: LiteralValue): string =>
  P.isString(value)
    ? `"${A.reduce(escapes, value, (text, [pattern, written]) => Str.replace(pattern, written)(text))}"`
    : String(value)

/**
 * A key as it is written in an object: an identifier as it is, anything else quoted.
 *
 * @category formatting
 */
export const keyText = (name: string): string => (identifierName.test(name) ? name : literalText(name))

/**
 * The schema as one expression.
 *
 * @category formatting
 */
export const schemaText = (rendered: Rendered): string =>
  A.match(rendered.pipes, {
    onEmpty: () => rendered.base,
    onNonEmpty: (pipes) => `${rendered.base}.pipe(${A.join(pipes, ", ")})`
  })

/** Whether a list holds exactly one item. */
const isSingle = <Item>(items: A.NonEmptyReadonlyArray<Item>): boolean => A.isReadonlyArrayEmpty(A.tailNonEmpty(items))

/**
 * A schema with no pipes, no literal and no reference: a keyword, or a fixed expression.
 *
 * @category constructors
 */
export const leaf = (written: { readonly base: string; readonly encoded: string }): Rendered => ({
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

/**
 * A reference to another declaration of the SDK, suspended so declarations may refer to each other in any order.
 *
 * **Details**
 *
 * The suspension is typed as `S.ConstraintCodec`, which names only the decoded and encoded types: an `S.Opaque`
 * class rebuilds as its inner struct, so it is not an `S.Codec` of itself.
 *
 * @category constructors
 */
export const referenceTo = (name: string): Rendered => ({
  base: `S.suspend((): S.ConstraintCodec<${name}, ${name}.Encoded> => ${name})`,
  pipes: [],
  encoded: `${name}.Encoded`,
  literal: false,
  refs: [name]
})

const textOf = (name: ts.PropertyName): O.Option<string> =>
  ts.isIdentifier(name) || ts.isStringLiteral(name) || ts.isNumericLiteral(name) ? O.some(name.text) : O.none()

/**
 * A qualified type name as it is written.
 *
 * @category formatting
 */
export const typeNameText = (node: ts.EntityName): string =>
  ts.isIdentifier(node) ? node.text : `${typeNameText(node.left)}.${node.right.text}`

/** A literal type's value; `null` stays apart from the values a literal schema takes. */
const literalOf = (node: ts.LiteralTypeNode): O.Option<LiteralValue> =>
  Match.value(node.literal).pipe(
    Match.when(ts.isStringLiteral, (literal) => O.some<LiteralValue>(literal.text)),
    Match.when(ts.isNumericLiteral, (literal) => O.some<LiteralValue>(Number(literal.text))),
    Match.when({ kind: ts.SyntaxKind.TrueKeyword }, () => O.some<LiteralValue>(true)),
    Match.when({ kind: ts.SyntaxKind.FalseKeyword }, () => O.some<LiteralValue>(false)),
    Match.orElse(() => O.none<LiteralValue>())
  )

const literalSchema = (values: A.NonEmptyReadonlyArray<LiteralValue>): Rendered => ({
  base: isSingle(values)
    ? `S.Literal(${literalText(A.headNonEmpty(values))})`
    : `LiteralKit([${A.join(A.map(values, literalText), ", ")}])`,
  pipes: [],
  encoded: A.join(A.map(values, literalText), " | "),
  literal: A.some(values, P.isString),
  refs: []
})

const isNullLiteral = (node: ts.LiteralTypeNode): boolean => node.literal.kind === ts.SyntaxKind.NullKeyword

/**
 * The values of a union written only of two or more literals, none of them `null`.
 *
 * @category getters
 */
export const literalValuesOf = (node: ts.TypeNode): O.Option<A.NonEmptyReadonlyArray<LiteralValue>> =>
  pipe(
    O.liftPredicate(ts.isUnionTypeNode)(node),
    O.filter((union) =>
      A.every(union.types, (type) => ts.isLiteralTypeNode(type) && !isNullLiteral(type) && O.isSome(literalOf(type)))
    ),
    O.flatMap((union) =>
      A.match(
        A.dedupe(A.getSomes(A.map(union.types, (type) => (ts.isLiteralTypeNode(type) ? literalOf(type) : O.none())))),
        { onEmpty: () => O.none(), onNonEmpty: O.some }
      )
    ),
    O.filter((values) => !isSingle(values))
  )

/** A name not yet taken by a declaration of the SDK or a list declared on its own: the base, or it with a number. */
const freshName = (wanted: {
  readonly base: string
  readonly state: GenerationState
  readonly attempt: number
}): string => {
  const name = wanted.attempt === 1 ? wanted.base : `${wanted.base}${wanted.attempt}`
  const taken =
    HashSet.has(wanted.state.declarationNames, name) ||
    pipe(
      MutableHashMap.values(wanted.state.kits),
      A.fromIterable,
      A.some((kit) => kit.name === name)
    )
  return taken ? freshName({ ...wanted, attempt: wanted.attempt + 1 }) : name
}

/**
 * A literal list long enough to stand on its own, as a reference to its declaration: the one already made for the
 * same values, or a new one named for the declaration being read.
 */
const hoistedKit = (reading: {
  readonly values: A.NonEmptyReadonlyArray<LiteralValue>
  readonly state: GenerationState
}): Rendered => {
  const key = A.join(A.map(reading.values, literalText), ",")
  return referenceTo(
    reading.state.kits.pipe(
      MutableHashMap.get(key),
      O.match({
        onNone: () => {
          const owner = MutableRef.get(reading.state.owner)
          const made: HoistedKit = {
            name: freshName({ base: `${owner}Values`, state: reading.state, attempt: 1 }),
            owner,
            values: reading.values
          }
          MutableHashMap.set(reading.state.kits, key, made)
          return made.name
        },
        onSome: (kit) => kit.name
      })
    )
  )
}

const schemaForLiteral = (node: ts.LiteralTypeNode): Rendered =>
  isNullLiteral(node)
    ? leaf({ base: "S.Null", encoded: "null" })
    : O.match(literalOf(node), {
        onNone: () => leaf({ base: "S.Unknown", encoded: "unknown" }),
        onSome: (value) => literalSchema([value])
      })

/**
 * The SDK's doc comment for a node, on one line, when it has one.
 *
 * @category getters
 */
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

/**
 * A property of a type literal or a class as a field, unless it has no type or is the SDK's raw payload.
 *
 * @category getters
 */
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

/**
 * A field's encoded member, as it is written in an interface or a type literal.
 *
 * @category formatting
 */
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

/**
 * The mark that keeps the Box API's own spelling of a literal, on the line before it.
 *
 * @category constants
 */
export const literalMark = "// literal-case: Box API values, sent and read as box-node-sdk writes them\n"

/** A credential or an email address, whose text a model keeps redacted (schema-first SF-2). */
const isSecretKey = (key: string): boolean =>
  /^(?:password|secret|token|apiKey|privateKey|email)$|(?:Password|Secret|Token|ApiKey|PrivateKey|Email)$/.test(key)

/**
 * One field of a struct as text, on its own line with its mark and key annotation.
 *
 * @category formatting
 */
export const fieldText = (field: GeneratedField): string =>
  `${field.rendered.literal ? literalMark : ""}${field.key}: ${schemaText(fieldSchema(field))},`

/**
 * The fields of a struct as text, each on its own line with its mark and key annotation.
 *
 * @category formatting
 */
export const fieldsText = (fields: ReadonlyArray<GeneratedField>): string => A.join(A.map(fields, fieldText), "\n")

/**
 * A field's schema, its key annotation first and its optionality last.
 *
 * @category formatting
 */
export const fieldSchema = (field: GeneratedField): Rendered => {
  const rendered =
    isSecretKey(field.key) && field.rendered.base === "S.String"
      ? { ...field.rendered, base: "S.RedactedFromValue(S.String)" }
      : field.rendered
  const described = O.match(field.description, {
    onNone: () => rendered.pipes,
    onSome: (description) => A.append(rendered.pipes, `S.annotateKey({ description: ${literalText(description)} })`)
  })
  return { ...rendered, pipes: field.optional ? A.append(described, "S.optional") : described }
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
  readonly literals: ReadonlyArray<LiteralValue>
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

/**
 * A union member's text. A literal written in place carries its own mark: the literal-case law reads the mark on the
 * line above an array element, not the one above the declaration that holds the union.
 */
const memberText = (member: Rendered): string =>
  member.literal && (Str.startsWith("LiteralKit(")(member.base) || Str.startsWith("S.Literal(")(member.base))
    ? `\n${literalMark}${schemaText(member)}`
    : schemaText(member)

const unionOf = (members: A.NonEmptyReadonlyArray<Rendered>): Rendered =>
  isSingle(members)
    ? A.headNonEmpty(members)
    : {
        base: `S.Union([${A.join(A.map(members, memberText), ", ")}])`,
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
  const none: UnionParts = { nullable: false, undefinable: false, literals: [], members: [] }
  const parts = A.reduce(reading.node.types, none, (parts, type) =>
    unionPart({ node: type, state: reading.state, parts })
  )
  const literals = A.match(A.dedupe(parts.literals), {
    onEmpty: () => A.empty<Rendered>(),
    onNonEmpty: (values) => [
      values.length >= hoistedKitSize ? hoistedKit({ values, state: reading.state }) : literalSchema(values)
    ]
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
    readonly wrap: (rendered: Rendered) => Rendered
  }
): Rendered =>
  O.match(pipe(O.fromUndefinedOr(reading.node.typeArguments), O.flatMap(A.get(reading.index))), {
    onNone: () => unknownOf({ node: reading.node.getText(), state: reading.state }),
    onSome: (argument) => reading.wrap(schemaForType({ node: argument, state: reading.state }))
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
    Match.whenOr("Array", "ReadonlyArray", () => withArgument({ ...reading, index: 0, wrap: arrayOf })),
    Match.when("Record", () => withArgument({ ...reading, index: 1, wrap: recordOf })),
    Match.when("Promise", () => withArgument({ ...reading, index: 0, wrap: identity })),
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

/**
 * A type of the SDK as a schema and the type it encodes to.
 *
 * @category getters
 */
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

/**
 * Whether a type names a byte or event stream, directly or through a declaration that does.
 *
 * @category predicates
 */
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
        O.fromUndefinedOr(node.typeArguments).pipe(
          O.exists(A.some((type) => namesStream({ node: type, state: reading.state })))
        )
    ),
    Match.orElse(() => false)
  )

/**
 * The schema idiom hint core: a pure scan of one TypeScript file for schema
 * fields whose name reads as a richer value (an instant, duration, byte size,
 * URL, network address, port or version) while their schema decodes to a
 * primitive.
 *
 * **Details**
 *
 * The file is parsed with `oxc-parser`, so comments and JSDoc examples never
 * produce hints, and a file that does not parse cleanly produces none. A field
 * counts only as a property of the fields argument of `S.Struct`,
 * `S.TaggedStruct`, `S.Class`, `S.TaggedClass`, `S.Error` or `S.TaggedError`
 * called through an `effect/Schema` namespace import. Its value must be a
 * primitive head (`S.Number`, `S.String`, ...) reached only through the
 * optional wrappers, `.check` / `.annotate` / `.annotateKey`, or a `.pipe`
 * whose every argument is a type-preserving combinator (`S.check`,
 * `S.brand`, `S.annotate`, `S.annotateKey`, the constructor and decoding
 * defaults, an optional wrapper, or an `annotate` call on a
 * `$`-prefixed identity composer such as `$I`). It may name a top-level
 * `const` once (one hop; an imported identifier is not followed). Anything
 * else, a conversion or collection combinator included, is not a primitive
 * and is never hinted. A namespace alias, identity composer or `const` name
 * bound more than once anywhere in the file is not trusted.
 *
 * A field is hinted only when it is the effective entry of its object: no
 * later spread, no computed key anywhere in the object and no other entry
 * with the same name. A container whose result is rewritten, through a
 * method other than `.check` / `.annotate` / `.annotateKey` or a `.pipe` /
 * `pipe(...)` with an argument outside the allow-list (`.mapFields`,
 * `S.fieldsAssign`, `S.decodeTo`, ...), hints none of its fields.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { constFalse, constTrue, dual, pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as Match from "effect/Match"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type {
  Argument,
  BindingPattern,
  BindingRestElement,
  CallExpression,
  Expression,
  Node,
  ObjectExpression,
  ObjectProperty,
  ParamPattern,
  ParseResult,
  Program,
  Statement
} from "oxc-parser"
import { visitorKeys } from "oxc-parser"

import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
import { syntaxNodeTypes } from "../Laws/internal/tryCode.ts"
import type { SchemaIdiomHintInput, SchemaIdiomTell, SchemaPrimitiveHead } from "./SchemaIdiomHints.schema.ts"
import { HintablePath, SchemaIdiomHint } from "./SchemaIdiomHints.schema.ts"
import { SCHEMA_IDIOM_TELLS, SCHEMA_PRIMITIVE_HEADS } from "./SchemaIdiomTells.data.ts"

const SCHEMA_MODULE = "effect/Schema"

const OPTIONAL_WRAPPERS = HashSet.make(
  "optional",
  "optionalKey",
  "mutableKey",
  "NullOr",
  "UndefinedOr",
  "NullishOr",
  "OptionFromNullOr",
  "OptionFromNullishOr",
  "OptionFromUndefinedOr",
  "OptionFromOptional",
  "OptionFromOptionalKey",
  "OptionFromOptionalNullOr"
)

const PIPE_PRESERVING = HashSet.make(
  "check",
  "brand",
  "annotate",
  "annotateKey",
  "withConstructorDefault",
  "withDecodingDefault",
  "withDecodingDefaultKey",
  "withDecodingDefaultType",
  "withDecodingDefaultTypeKey"
)

const METHOD_PRESERVING = HashSet.make("check", "annotate", "annotateKey")

const DIRECT_CONTAINERS: HashMap.HashMap<string, number> = HashMap.make(["Struct", 0], ["TaggedStruct", 1])

const CURRIED_CONTAINERS: HashMap.HashMap<string, number> = HashMap.make(
  ["Class", 0],
  ["Error", 0],
  ["TaggedClass", 1],
  ["TaggedError", 1]
)

const PRIMITIVE_HEADS: HashMap.HashMap<string, SchemaPrimitiveHead> = HashMap.fromIterable(
  A.map(SCHEMA_PRIMITIVE_HEADS, (head): readonly [string, SchemaPrimitiveHead] => [head.name, head])
)

const byLine: Order.Order<SchemaIdiomHint> = Order.mapInput(Order.Number, (hint: SchemaIdiomHint) => hint.line)

const IDENTITY_COMPOSER_PREFIX = "$"

type ScanScope = {
  readonly aliases: HashSet.HashSet<string>
  readonly definitions: HashMap.HashMap<string, Expression>
  readonly boundOnce: (name: string) => boolean
}

type Carrier = {
  readonly outer: string
  readonly preserving: boolean
}

type Primitive = {
  readonly head: SchemaPrimitiveHead
  readonly via: O.Option<string>
}

type TextSpan = {
  readonly start: number
  readonly end: number
}

type BindingNode = BindingPattern | BindingRestElement | ParamPattern

/**
 * Whether a path is a TypeScript source file the hint reads: `.ts`, `.tsx`,
 * `.mts` or `.cts`, and not a declaration, generated or test file.
 *
 * **Details**
 *
 * `file` — Repository-relative or absolute path.
 *
 * Returns `true` when hints may be computed for the file.
 *
 *
 * @category predicates
 */
export const isSchemaIdiomHintPath = (file: string): boolean => HintablePath.is(file)

const unwrap = (expression: Expression): Expression =>
  Match.type<Expression>().pipe(
    Match.discriminators("type")({
      ParenthesizedExpression: (node) => unwrap(node.expression),
      TSAsExpression: (node) => unwrap(node.expression),
      TSSatisfiesExpression: (node) => unwrap(node.expression),
      TSNonNullExpression: (node) => unwrap(node.expression)
    }),
    Match.orElse((node) => node)
  )(expression)

const argumentExpression = (argument: Argument): O.Option<Expression> =>
  argument.type === "SpreadElement" ? O.none() : O.some(argument)

const isObjectExpression = (expression: Expression): expression is ObjectExpression =>
  expression.type === "ObjectExpression"

const isCallExpression = (expression: Expression): expression is CallExpression => expression.type === "CallExpression"

/** A check of an expression that, under its brackets, is a name `named` accepts in the scope. */
interface NameCheck {
  (scope: ScanScope): (expression: Expression) => boolean
  (expression: Expression, scope: ScanScope): boolean
}

/** The check of an expression that is a name `named` accepts in the scope. */
const nameCheck = (named: (name: string, scope: ScanScope) => boolean): NameCheck =>
  dual(2, (expression: Expression, scope: ScanScope): boolean => {
    const node = unwrap(expression)
    return node.type === syntaxNodeTypes.Identifier && named(node.name, scope)
  })

const isAlias = nameCheck((name, scope) => HashSet.has(scope.aliases, name))

const isIdentityComposer = nameCheck(
  (name, scope) => Str.startsWith(IDENTITY_COMPOSER_PREFIX)(name) && scope.boundOnce(name)
)

const calleeMember = (call: CallExpression): O.Option<readonly [object: Expression, name: string]> => {
  const callee = unwrap(call.callee)
  return callee.type === "MemberExpression" && !callee.computed && callee.property.type === syntaxNodeTypes.Identifier
    ? O.some([callee.object, callee.property.name])
    : O.none()
}

const aliasMember: {
  (scope: ScanScope): (expression: Expression) => O.Option<string>
  (expression: Expression, scope: ScanScope): O.Option<string>
} = dual(2, (expression: Expression, scope: ScanScope): O.Option<string> => {
  const node = unwrap(expression)
  return node.type === "MemberExpression" &&
    !node.computed &&
    node.property.type === syntaxNodeTypes.Identifier &&
    isAlias(node.object, scope)
    ? O.some(node.property.name)
    : O.none()
})

const preservesType =
  (scope: ScanScope) =>
  (argument: Argument): boolean =>
    O.exists(argumentExpression(argument), (expression) =>
      Match.type<Expression>().pipe(
        Match.discriminators("type")({
          MemberExpression: (node) =>
            O.exists(aliasMember(node, scope), (name) => HashSet.has(OPTIONAL_WRAPPERS, name)),
          CallExpression: (node) =>
            O.exists(calleeMember(node), ([object, name]) =>
              isAlias(object, scope)
                ? HashSet.has(PIPE_PRESERVING, name)
                : name === "annotate" && isIdentityComposer(object, scope)
            )
        }),
        Match.orElse(constFalse)
      )(unwrap(expression))
    )

const methodPreserves: {
  (scope: ScanScope, args: ReadonlyArray<Argument>): (name: string) => boolean
  (name: string, scope: ScanScope, args: ReadonlyArray<Argument>): boolean
} = dual(3, (name: string, scope: ScanScope, args: ReadonlyArray<Argument>): boolean =>
  name === "pipe" ? A.every(args, preservesType(scope)) : HashSet.has(METHOD_PRESERVING, name)
)

const annotatedSubject: {
  (scope: ScanScope): (call: CallExpression) => O.Option<Expression>
  (call: CallExpression, scope: ScanScope): O.Option<Expression>
} = dual(2, (call: CallExpression, scope: ScanScope): O.Option<Expression> =>
  call.arguments.length === 3 &&
  O.exists(calleeMember(call), ([object, name]) => name === "annotate" && isIdentityComposer(object, scope))
    ? O.flatMap(A.head(call.arguments), argumentExpression)
    : O.none()
)

const primitiveOf: {
  (scope: ScanScope, hop: boolean): (expression: Expression) => O.Option<Primitive>
  (expression: Expression, scope: ScanScope, hop: boolean): O.Option<Primitive>
} = dual(3, (expression: Expression, scope: ScanScope, hop: boolean): O.Option<Primitive> =>
  Match.type<Expression>().pipe(
    Match.discriminators("type")({
      Identifier: (node) =>
        hop
          ? pipe(
              HashMap.get(scope.definitions, node.name),
              O.flatMap((definition) => primitiveOf(definition, scope, false)),
              O.map(({ head }): Primitive => ({ head, via: O.some(node.name) }))
            )
          : O.none(),
      MemberExpression: (node) =>
        pipe(
          aliasMember(node, scope),
          O.flatMap((name) => HashMap.get(PRIMITIVE_HEADS, name)),
          O.map((head): Primitive => ({ head, via: O.none() }))
        ),
      CallExpression: (node) => {
        const subject = annotatedSubject(node, scope)
        if (O.isSome(subject)) return primitiveOf(subject.value, scope, hop)
        return O.flatMap(calleeMember(node), ([object, name]) =>
          isAlias(object, scope)
            ? HashSet.has(OPTIONAL_WRAPPERS, name) && A.length(node.arguments) === 1
              ? pipe(
                  A.head(node.arguments),
                  O.flatMap(argumentExpression),
                  O.flatMap((argument) => primitiveOf(argument, scope, hop))
                )
              : O.none()
            : methodPreserves(name, scope, node.arguments)
              ? primitiveOf(object, scope, hop)
              : O.none()
        )
      }
    }),
    Match.orElse(() => O.none())
  )(unwrap(expression))
)

const fieldsOf: {
  (scope: ScanScope): (call: CallExpression) => O.Option<ObjectExpression>
  (call: CallExpression, scope: ScanScope): O.Option<ObjectExpression>
} = dual(2, (call: CallExpression, scope: ScanScope): O.Option<ObjectExpression> => {
  const callee = unwrap(call.callee)
  const index =
    callee.type === "CallExpression"
      ? O.flatMap(aliasMember(callee.callee, scope), (name) => HashMap.get(CURRIED_CONTAINERS, name))
      : O.flatMap(aliasMember(callee, scope), (name) => HashMap.get(DIRECT_CONTAINERS, name))
  return pipe(
    index,
    O.filter(() => !call.optional),
    O.flatMap((position) => A.get(call.arguments, position)),
    O.flatMap(argumentExpression),
    O.map(unwrap),
    O.filter(isObjectExpression)
  )
})

const isFieldProperty = (property: ObjectExpression["properties"][number]): property is ObjectProperty =>
  property.type === syntaxNodeTypes.Property && property.kind === "init" && !property.method && !property.computed

const boundNames = (node: BindingNode | null): ReadonlyArray<string> =>
  P.isNull(node)
    ? A.empty()
    : Match.type<BindingNode>().pipe(
        Match.discriminators("type")({
          Identifier: (binding) => A.of(binding.name),
          ObjectPattern: (binding) =>
            A.flatMap(binding.properties, (property) =>
              property.type === "RestElement" ? boundNames(property.argument) : boundNames(property.value)
            ),
          ArrayPattern: (binding) => A.flatMap(binding.elements, boundNames),
          AssignmentPattern: (binding) => boundNames(binding.left),
          RestElement: (binding) => boundNames(binding.argument),
          TSParameterProperty: (binding) => boundNames(binding.parameter)
        }),
        Match.exhaustive
      )(node)

const occurrences = (names: Iterable<string>): HashMap.HashMap<string, number> =>
  Iterable.reduce(names, HashMap.empty<string, number>(), (counts, name) =>
    HashMap.set(
      counts,
      name,
      counts.pipe(HashMap.get(name), O.match({ onNone: () => 1, onSome: (count) => count + 1 }))
    )
  )

const boundOnce =
  (counts: HashMap.HashMap<string, number>) =>
  (name: string): boolean =>
    counts.pipe(HashMap.get(name), O.contains(1))

const schemaAliases = (program: Program): ReadonlyArray<string> =>
  A.flatMap(program.body, (statement) =>
    statement.type === "ImportDeclaration" &&
    statement.source.value === SCHEMA_MODULE &&
    statement.importKind !== "type"
      ? A.flatMap(statement.specifiers, (specifier) =>
          specifier.type === "ImportNamespaceSpecifier" ? A.of(specifier.local.name) : A.empty<string>()
        )
      : A.empty<string>()
  )

type ConstDefinition = readonly [name: string, init: Expression]

/** A declaration's kind that is `const`, the one the hints read. */
// literal-case: ESTree's VariableDeclaration kind
const isConstKind = S.is(S.Literal("const"))

const declaredConsts = (statement: Statement): ReadonlyArray<ConstDefinition> => {
  const declaration = O.fromNullishOr(statement.type === "ExportNamedDeclaration" ? statement.declaration : statement)
  return A.flatMap(A.fromOption(declaration), (node): ReadonlyArray<ConstDefinition> => {
    if (node.type !== "VariableDeclaration" || !isConstKind(node.kind)) return A.empty()
    return A.flatMap(node.declarations, ({ id, init }): ReadonlyArray<ConstDefinition> =>
      id.type === syntaxNodeTypes.Identifier
        ? A.map(A.fromNullishOr(init), (value): ConstDefinition => [id.name, value])
        : A.empty()
    )
  })
}

const propertyName = (property: Pick<ObjectProperty, "key">): O.Option<string> =>
  Match.type<ObjectProperty["key"]>().pipe(
    Match.when({ type: "Identifier" }, (key) => O.some(key.name)),
    Match.when({ type: "Literal", value: P.isString }, (key) => O.some(key.value)),
    Match.orElse(() => O.none())
  )(property.key)

const isComputedProperty = (property: ObjectExpression["properties"][number]): boolean =>
  property.type === syntaxNodeTypes.Property && property.computed

const isSpread = (property: ObjectExpression["properties"][number]): boolean => property.type === "SpreadElement"

const effectiveFields = (fields: ObjectExpression): ReadonlyArray<ObjectProperty> => {
  if (A.some(fields.properties, isComputedProperty)) {
    return A.empty()
  }
  const lastSpread = A.findLastIndex(fields.properties, isSpread)
  const named = occurrences(
    A.flatMap(fields.properties, (property) =>
      property.type === syntaxNodeTypes.Property ? A.fromOption(propertyName(property)) : A.empty<string>()
    )
  )
  return A.filter(
    A.filter(fields.properties, (_, index) => !O.exists(lastSpread, (spread) => index <= spread)),
    (property): property is ObjectProperty =>
      isFieldProperty(property) && O.exists(propertyName(property), boundOnce(named))
  )
}

const computedReceiver = (call: CallExpression): O.Option<CallExpression> => {
  const callee = unwrap(call.callee)
  return callee.type === "MemberExpression" && callee.computed
    ? pipe(O.some(unwrap(callee.object)), O.filter(isCallExpression))
    : O.none()
}

const spanKey = (node: CallExpression): string => `${node.start}:${node.end}`

const isPipeCall = (call: CallExpression): boolean => {
  const callee = unwrap(call.callee)
  return (
    (callee.type === syntaxNodeTypes.Identifier && callee.name === "pipe") ||
    O.exists(calleeMember(call), ([, name]) => name === "pipe")
  )
}

const carrierOf =
  (scope: ScanScope) =>
  (call: CallExpression): O.Option<readonly [inner: string, carrier: Carrier]> => {
    const outer = spanKey(call)
    const subject = annotatedSubject(call, scope).pipe(O.map(unwrap), O.filter(isCallExpression))
    if (O.isSome(subject)) return O.some([spanKey(subject.value), { outer, preserving: true }])
    const asReceiver = O.flatMap(calleeMember(call), ([object, name]) =>
      pipe(
        O.some(unwrap(object)),
        O.filter(isCallExpression),
        O.map((receiver): readonly [string, Carrier] => [
          spanKey(receiver),
          { outer, preserving: methodPreserves(name, scope, call.arguments) }
        ])
      )
    )
    const asComputedReceiver = O.map(computedReceiver(call), (receiver): readonly [string, Carrier] => [
      spanKey(receiver),
      { outer, preserving: false }
    ])
    return asReceiver.pipe(
      O.orElse(() => asComputedReceiver),
      O.orElse(() =>
        isPipeCall(call)
          ? pipe(
              A.head(call.arguments),
              O.flatMap(argumentExpression),
              O.map(unwrap),
              O.filter(isCallExpression),
              O.map((first): readonly [string, Carrier] => [
                spanKey(first),
                { outer, preserving: A.every(A.drop(call.arguments, 1), preservesType(scope)) }
              ])
            )
          : O.none()
      )
    )
  }

const rewrittenBy =
  (carriers: HashMap.HashMap<string, Carrier>) =>
  (key: string): boolean =>
    carriers.pipe(
      HashMap.get(key),
      O.exists((carrier) => !carrier.preserving || rewrittenBy(carriers)(carrier.outer))
    )

const lineStartsOf = (text: string): ReadonlyArray<number> =>
  A.scan(Str.split(text, "\n"), 0, (start, line) => start + Str.length(line) + 1)

const lineAt: {
  (offset: number): (starts: ReadonlyArray<number>) => number
  (starts: ReadonlyArray<number>, offset: number): number
} = dual(2, (starts: ReadonlyArray<number>, offset: number): number =>
  A.length(A.takeWhile(starts, (start) => start <= offset))
)

const tellFor: {
  (head: SchemaPrimitiveHead): (field: string) => O.Option<SchemaIdiomTell>
  (field: string, head: SchemaPrimitiveHead): O.Option<SchemaIdiomTell>
} = dual(2, (field: string, head: SchemaPrimitiveHead): O.Option<SchemaIdiomTell> =>
  A.findFirst(SCHEMA_IDIOM_TELLS, (tell) => tell.namePattern.test(field) && A.contains(tell.decodes, head.decodes))
)

const uniqueSpanOf =
  (text: string) =>
  (fragment: string): ReadonlyArray<TextSpan> =>
    pipe(
      O.all([Str.indexOf(fragment)(text), Str.lastIndexOf(fragment)(text)]),
      O.filter(([first, last]) => first === last),
      O.map(([start]): TextSpan => ({ start, end: start + Str.length(fragment) })),
      A.fromOption
    )

const covers =
  (property: ObjectProperty) =>
  (span: TextSpan): boolean =>
    span.start <= property.start && property.end <= span.end

/**
 * Compute the name-tell hints of one TypeScript file.
 *
 * **Details**
 *
 * Returns no hints for a path {@link isSchemaIdiomHintPath} rejects, a file
 * that does not parse cleanly, or one that does not import `effect/Schema` as
 * a namespace. With `written` fragments, a field is hinted only when its
 * whole `key: value` span lies inside a fragment that occurs exactly once in
 * the text; a fragment that occurs twice or not at all scopes nothing.
 * Resolution still reads the whole file. Hints are sorted by line.
 *
 * `input` — The file path, its full text and the optional just-written fragments.
 *
 * Returns the advisory hints, in line order.
 *
 *
 * @category getters
 */
export const schemaIdiomHints = (input: SchemaIdiomHintInput): ReadonlyArray<SchemaIdiomHint> =>
  isSchemaIdiomHintPath(input.file)
    ? schemaIdiomHintsOfParse(input, parseIdiomSource(input.file, input.text))
    : A.empty()

/** Traverse the parser's child fields in the same order as its visitor. */
function* syntaxNodes(program: Program): Generator<Node> {
  const isChild = (value: unknown): value is Node => P.hasProperty(value, "type")
  const pending: Array<Node> = [program]
  for (let node = pending.pop(); node !== undefined; node = pending.pop()) {
    yield node
    const children = A.flatMap(R.get(visitorKeys, node.type).pipe(O.getOrElse(A.empty<string>)), (key) => {
      const field: unknown = Object.getOwnPropertyDescriptor(node, key)?.value
      return A.isArray(field) ? A.filter(field, isChild) : isChild(field) ? [field] : []
    })
    for (const child of A.reverse(children)) pending.push(child)
  }
}

const bindingsAt = (node: Node): ReadonlyArray<string> =>
  Match.value(node).pipe(
    Match.discriminators("type")({
      VariableDeclarator: ({ id }) => boundNames(id),
      ClassDeclaration: ({ id }) => boundNames(id),
      ClassExpression: ({ id }) => boundNames(id),
      TSImportEqualsDeclaration: ({ id }) => boundNames(id),
      TSEnumDeclaration: ({ id }) => boundNames(id),
      FunctionDeclaration: ({ id, params }) => A.appendAll(boundNames(id), A.flatMap(params, boundNames)),
      FunctionExpression: ({ id, params }) => A.appendAll(boundNames(id), A.flatMap(params, boundNames)),
      TSDeclareFunction: ({ id, params }) => A.appendAll(boundNames(id), A.flatMap(params, boundNames)),
      TSEmptyBodyFunctionExpression: ({ params }) => A.flatMap(params, boundNames),
      ArrowFunctionExpression: ({ params }) => A.flatMap(params, boundNames),
      CatchClause: ({ param }) => boundNames(param),
      ImportSpecifier: ({ local }) => boundNames(local),
      ImportDefaultSpecifier: ({ local }) => boundNames(local),
      ImportNamespaceSpecifier: ({ local }) => boundNames(local),
      TSModuleDeclaration: ({ id }) => (id.type === syntaxNodeTypes.Identifier ? boundNames(id) : [])
    }),
    Match.orElse(A.empty<string>)
  )

/**
 * Compute the name-tell hints of one TypeScript file from its existing parse, so the idiom hook parses an edited file
 * once for every scanner.
 *
 * **Details**
 *
 * The caller has already accepted the path with {@link isSchemaIdiomHintPath}; otherwise this behaves as
 * {@link schemaIdiomHints}: a parse with errors, or a file that does not import `effect/Schema` as a namespace, has no
 * hints.
 *
 * `input` — The file path, its full text and the optional just-written fragments.
 *
 * `parsed` — The `oxc-parser` result for exactly that text.
 *
 * Returns the advisory hints, in line order.
 *
 *
 * @category getters
 */
export const schemaIdiomHintsOfParse: {
  /**
   * Data-last. Skipping hints while a schema declaration is unfinished.
   *
   * **Example** (Skipping hints while a schema declaration is unfinished)
   *
   * ```ts
   * import { schemaIdiomHintsOfParse } from "./SchemaIdiomHints.rules.ts"
   * import * as O from "effect/Option"
   * import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
   * import { SchemaIdiomHintInput } from "./SchemaIdiomHints.schema.ts"
   *
   * const input = SchemaIdiomHintInput.make({ file: "row.ts", text: "export const Row =", written: O.none() })
   * const parsed = parseIdiomSource(input.file, input.text)
   * schemaIdiomHintsOfParse(parsed)(input) // => []
   * ```
   */
  (parsed: ParseResult): (input: SchemaIdiomHintInput) => ReadonlyArray<SchemaIdiomHint>
  /**
   * Data-first. Identifying a timestamp represented by a date string.
   *
   * **Example** (Identifying a timestamp represented by a date string)
   *
   * ```ts
   * import { schemaIdiomHintsOfParse } from "./SchemaIdiomHints.rules.ts"
   * import * as O from "effect/Option"
   * import { parseIdiomSource } from "../IdiomHook/IdiomHook.rules.ts"
   * import { SchemaIdiomHintInput } from "./SchemaIdiomHints.schema.ts"
   *
   * const input = SchemaIdiomHintInput.make({ file: "row.ts", text: "import * as S from \"effect/Schema\"; export const Row = S.Struct({ createdAt: S.DateFromString });", written: O.none() })
   * const parsed = parseIdiomSource(input.file, input.text)
   * schemaIdiomHintsOfParse(input, parsed)[0]?.kind // => "Instant"
   * ```
   */
  (input: SchemaIdiomHintInput, parsed: ParseResult): ReadonlyArray<SchemaIdiomHint>
} = dual(2, (input: SchemaIdiomHintInput, parsed: ParseResult): ReadonlyArray<SchemaIdiomHint> => {
  if (A.isReadonlyArrayNonEmpty(parsed.errors)) {
    return A.empty()
  }
  const program = parsed.program
  const once = boundOnce(occurrences(Iterable.flatMap(syntaxNodes(program), bindingsAt)))
  const aliases = HashSet.fromIterable(A.filter(schemaAliases(parsed.program), once))
  if (HashSet.size(aliases) === 0) {
    return A.empty()
  }
  const calls = A.filter(syntaxNodes(program), (node): node is CallExpression => node.type === "CallExpression")
  const scope: ScanScope = {
    aliases,
    definitions: HashMap.fromIterable(A.filter(A.flatMap(parsed.program.body, declaredConsts), ([name]) => once(name))),
    boundOnce: once
  }
  const rewritten = rewrittenBy(HashMap.fromIterable(A.filterMap(calls, Filter.fromPredicateOption(carrierOf(scope)))))
  const starts = lineStartsOf(input.text)
  const spans = O.map(input.written, A.flatMap(uniqueSpanOf(input.text)))
  const containers = A.filter(calls, (call: CallExpression) => !rewritten(spanKey(call)))
  const properties = A.filter(
    A.flatMap(containers, (call) =>
      O.match(fieldsOf(call, scope), {
        onNone: A.empty<ObjectProperty>,
        onSome: effectiveFields
      })
    ),
    (property) => O.match(spans, { onNone: constTrue, onSome: A.some(covers(property)) })
  )
  const hints = A.filterMap(
    properties,
    Filter.fromPredicateOption((property) =>
      pipe(
        O.Do,
        O.bind("field", () => propertyName(property)),
        O.bind("primitive", () => primitiveOf(property.value, scope, true)),
        O.bind("tell", ({ field, primitive }) =>
          tellFor(field, primitive.head).pipe(
            O.orElse(() =>
              field === "day" ? O.flatMap(primitive.via, (name) => tellFor(name, primitive.head)) : O.none()
            )
          )
        ),
        O.map(({ field, primitive, tell }) =>
          SchemaIdiomHint.make({
            line: lineAt(starts, property.key.start),
            field,
            schemaIdentifier: primitive.via,
            kind: tell.kind,
            readsAs: tell.readsAs,
            wire: primitive.head.wire,
            shipped: tell.shipped
          })
        )
      )
    )
  )
  return A.sort(hints, byLine)
})

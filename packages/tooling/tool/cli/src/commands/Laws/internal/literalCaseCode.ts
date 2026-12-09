/**
 * What the law for PascalCase members (`LiteralCase.check.ts`) reads in one file, from its syntax tree (SF-12): each
 * string member of a schema's literal call, each key of an `S.TaggedUnion` and each key of a `Data.TaggedEnum`, that
 * is not PascalCase. PascalCase is a capital, then letters and digits (`^[A-Z][A-Za-z0-9]*$`), with each word of it
 * cased as one, an acronym too: the member is the word `pascalWord` makes of it, so `HTTPError`, `CSV` and `LF` are
 * refused (`HttpError`, `Csv`, `Lf`), a single capital (`M`) is not. The empty string is never refused. The calls it
 * reads, each by the name its import gives:
 *
 * **Details**
 *
 * - `LiteralKit([...])`, imported from `@beep/schema/LiteralKit`: each string of its list.
 * - On `effect/Schema`'s namespace, whatever its local name: `S.Literals([...])`, each string of its list;
 *   `S.Literal("x")`, `S.tag("x")`, `S.tagDefaultOmit("x")` and `S.TaggedStruct("x", …)`, the string it is handed
 *   first; `S.TaggedUnion({ x: …, "y": … })`, each key of the object it is handed, named or quoted;
 *   `S.TaggedClass<…>()("x", …)`, `S.TaggedError<…>()("x", …)` and `S.TaggedErrorClass<…>()("x", …)`, the string the
 *   second call is handed first.
 * - On `effect/Data`'s namespace: `Data.TaggedError("x")` and `Data.TaggedClass("x")`, the string handed first; and
 *   each key of the type literal handed to `Data.TaggedEnum<{ … }>`, named or quoted.
 *
 * A string is a string literal, or a template with no `${}`. A mark is a line comment `// literal-case: <why>`, and it
 * keeps one call: the first call, in the order of the source, that has a member to refuse and whose first line is
 * directly below the mark, or the first line of what holds it is: the nearest statement, property, class field or
 * array element above it, with no function and no other call the law reads in between. So a mark above a class keeps
 * the class's tag and none of its fields' members, a mark above a struct keeps none of its fields', and a mark above
 * one line that holds two such calls keeps the first; each other call carries a mark of its own. A mark whose why is
 * empty keeps nothing and is refused itself, wherever it is.
 *
 * What it does not see, each passed as no place (the trait `literals-are-pascal-case` judges them):
 *
 * - A plain TypeScript union of string literals (`type Mode = "a" | "b"`), and its `Encoded` mirror.
 * - A computed member: a name or a call in the list (`LiteralKit([first, ...rest])`, `S.Literal(word)`), a computed
 *   or spread key of an `S.TaggedUnion`.
 * - A member built by spreading another kit's `.literals` (`LiteralKit([...Other.literals, "x"])`): the spread is not
 *   read, the strings beside it are.
 * - A `Data.TaggedEnum` written through a type alias elsewhere (`Data.TaggedEnum<Cases>`).
 * - A call on a namespace or a `LiteralKit` the file does not import as named above (a relative import of the kit, a
 *   re-export).
 * - A mark whose why is a word and nothing else: whether a kept member really is a third party's is the trait's.
 *
 * The file is read the way the `try` law reads one (`tryCode.ts`): refused at the place being read when the scan before
 * parsing or the parser cannot read it, never passed in silence.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Stopped, Unread } from "./budget.ts"
import { bare } from "./idiomsCode.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import { children, identifierName, isNode, nodes, readProgram, sourceOf, syntaxNodeTypes } from "./tryCode.ts"

/**
 * One member that is not PascalCase: its line, from 1, the member as written, and the word to write instead.
 *
 * @category models
 */
export interface LiteralCasePlace {
  readonly line: number
  readonly member: string
  readonly word: string
}

/**
 * What reading one file gives: its places and its empty marks, or where and why the law stopped.
 *
 * @category models
 */
export interface LiteralCaseRead {
  /** Each member that is not PascalCase, in order of line; none when the law stopped. */
  readonly found: ReadonlyArray<LiteralCasePlace>
  /** The line of each mark whose why is empty, in order. */
  readonly emptyMarks: ReadonlyArray<number>
  /** Where the law stopped reading and why (`budget.ts`): then nothing else of the file is said. */
  readonly unread: O.Option<{ readonly line: number; readonly unread: Unread }>
}

/** A PascalCase member: a capital, then letters and digits. */
const pascal = /^[A-Z][A-Za-z0-9]*$/

/** The words of a member: runs split on anything not a letter or a digit, and on each camelCase hump. */
const wordsIn = /[A-Z]+(?![a-z])|[A-Z]?[a-z]+|[0-9]+/g

/** The mark that keeps a call's spelling, with its why. */
const mark = /^\s*literal-case:(.*)$/

/** The escape each character `quoted` writes as one is written with. */
const escapes: Readonly<Record<string, string>> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\r": "\\r", "\t": "\\t" }

/**
 * Whether a word has PascalCase's shape: a capital, then letters and digits. A word `pascalWord` makes has it when it
 * has a letter; a member needs more (`isPascalCase`).
 *
 * **Example** (Whether a word has PascalCase's shape: a capital, then letters and digits)
 *
 * ```ts
 * import { isPascalWord } from "./literalCaseCode.ts"
 *
 * isPascalWord("SignIn") // => true
 * ```
 *
 * @category predicates
 */
export const isPascalWord = (word: string): boolean => pascal.test(word)

/**
 * A member as the law prints it: quoted, with a quote, a backslash, a tab and a line end written as escapes, so a
 * member that is only white space is seen.
 *
 * **Example** (Quoting a newline in generated source)
 *
 * ```ts
 * import { quoted } from "./literalCaseCode.ts"
 *
 * quoted("a\nb") // => "\"a\\nb\""
 * ```
 *
 * @category formatting
 */
export const quoted = (member: string): string =>
  `"${A.join(
    A.map(Str.split("")(member), (said) => O.getOrElse(R.get(escapes, said), () => said)),
    ""
  )}"`

/**
 * The PascalCase word for a member: each of its words cased as one, an acronym too.
 *
 * **Example** (The PascalCase word for a member: each of its words cased as one, an acronym too)
 *
 * ```ts
 * import { pascalWord } from "./literalCaseCode.ts"
 *
 * pascalWord("sign-in") // => "SignIn"
 * pascalWord("HTTPError") // => "HttpError"
 * ```
 *
 * @category formatting
 */
export const pascalWord = (member: string): string =>
  A.join(
    A.map(A.fromIterable(Str.matchAll(wordsIn)(member)), ([word]) =>
      Str.concat(Str.toUpperCase(Str.slice(0, 1)(word)), Str.toLowerCase(Str.slice(1)(word)))
    ),
    ""
  )

/**
 * Whether a member is PascalCase, or empty, which is never refused: a capital, then letters and digits, each word of
 * it cased as one, an acronym too: `Csv`, never `CSV`.
 *
 * **Example** (Recognizing a PascalCase error name)
 *
 * ```ts
 * import { isPascalCase } from "./literalCaseCode.ts"
 *
 * isPascalCase("HttpError") // => true
 * isPascalCase("HTTPError") // => false
 * ```
 *
 * @category predicates
 */
export const isPascalCase = (member: string): boolean =>
  Str.isEmpty(member) || (isPascalWord(member) && pascalWord(member) === member)

/** The member a string node says, with where it starts: a string literal, or a template with no `${}`. */
const stringAt = (node: unknown): O.Option<{ readonly member: string; readonly at: number }> => {
  const value = bare(node)
  if (!isNode(value)) return O.none()
  if (value.type === syntaxNodeTypes.Literal)
    return O.map(O.liftPredicate(value["value"], P.isString), (member) => ({ member, at: value.start }))
  if (value.type !== "TemplateLiteral" || !A.isReadonlyArrayEmpty(nodes(value["expressions"]))) return O.none()
  return O.flatMap(A.head(nodes(value["quasis"])), (quasi) =>
    P.isObject(quasi["value"]) && P.isString(quasi["value"]["cooked"])
      ? O.some({ member: quasi["value"]["cooked"], at: value.start })
      : O.none()
  )
}

/** The local names an import gives: a namespace's of `module`, or `name`'s of `module`. */
const importedAs = (input: {
  readonly imports: ReadonlyArray<Node>
  readonly module: string
  readonly name: O.Option<string>
}): ReadonlyArray<string> =>
  A.flatMap(
    A.filter(input.imports, (statement) => sourceOf(statement) === input.module),
    (statement: Node) =>
      A.filterMap(nodes(statement["specifiers"]), (specifier) =>
        O.match(input.name, {
          onNone: () =>
            specifier.type === "ImportNamespaceSpecifier"
              ? Result.fromOption(identifierName(specifier["local"]), () => undefined)
              : Result.failVoid,
          onSome: (name) =>
            specifier.type === "ImportSpecifier" &&
            O.exists(identifierName(specifier["imported"]), (said) => said === name)
              ? Result.fromOption(identifierName(specifier["local"]), () => undefined)
              : Result.failVoid
        })
      )
  )

/** A member read by name on one of `owners` (`S.tag`, not `S["tag"]`): the name read. */
const memberOn = (at: { readonly node: unknown; readonly owners: ReadonlyArray<string> }): O.Option<string> => {
  const owners = at.owners
  const member = bare(at.node)
  return isNode(member) &&
    member.type === "MemberExpression" &&
    member["computed"] !== true &&
    O.exists(identifierName(bare(member["object"])), (owner) => A.contains(owners, owner))
    ? identifierName(member["property"])
    : O.none()
}

/** The strings of a list handed first, or the string handed first. */
const firstArgument = (call: Node): O.Option<Node> => A.head(nodes(call["arguments"]))

const listed = (call: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> =>
  firstArgument(call).pipe(
    O.map(bare),
    O.match({
      onNone: () => [],
      onSome: (list) =>
        isNode(list) && list.type === "ArrayExpression"
          ? A.filterMap(nodes(list["elements"]), Filter.fromPredicateOption(stringAt))
          : []
    })
  )

const first = (call: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> =>
  firstArgument(call).pipe(O.flatMap(stringAt), A.fromOption)

/** The members of a schema call made once (`S.Literal("x")`), by the member read. */
const onceCalls: ReadonlyArray<string> = ["Literal", "tag", "tagDefaultOmit", "TaggedStruct"]

/** The schema calls made twice whose second call names the tag (`S.TaggedClass<X>()("X", …)`). */
const twiceCalls: ReadonlyArray<string> = ["TaggedClass", "TaggedError", "TaggedErrorClass"]

/** The `Data` calls that name a tag (`Data.TaggedError("X")`). */
const dataCalls: ReadonlyArray<string> = ["TaggedError", "TaggedClass"]

/** The key a property or a property of a type literal is written with, named or quoted; none when computed. */
const keyOf = (member: Node): O.Option<{ readonly member: string; readonly at: number }> => {
  if (member["computed"] === true) return O.none()
  const key = member["key"]
  return O.orElse(stringAt(key), () =>
    O.map(identifierName(key), (name) => ({ member: name, at: isNode(key) ? key.start : member.start }))
  )
}

/** The keys of the object handed first (`S.TaggedUnion({ A: …, "b": … })`), each named or quoted. */
const keyed = (call: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> =>
  firstArgument(call).pipe(
    O.map(bare),
    O.match({
      onNone: () => [],
      onSome: (object) =>
        isNode(object) && object.type === "ObjectExpression"
          ? A.filterMap(nodes(object["properties"]), (property) =>
              property.type === syntaxNodeTypes.Property
                ? Result.fromOption(keyOf(property), () => undefined)
                : Result.failVoid
            )
          : []
    })
  )

/** Whether a node is a statement or a declaration: a mark above its first line keeps the call it holds. */
const isStatement = (node: Node): boolean =>
  Str.endsWith("Statement")(node.type) || Str.endsWith("Declaration")(node.type)

/** Whether a node is a property, a class field or a property of a type literal. */
const isProperty = (node: Node): boolean =>
  node.type === syntaxNodeTypes.Property || node.type === "PropertyDefinition" || node.type === "TSPropertySignature"

/** Whether a node is a function written as an expression: what its body holds is held by nothing outside it. */
const isFunction = (node: Node): boolean =>
  node.type === "ArrowFunctionExpression" || node.type === "FunctionExpression"

/** A node with the start of what holds it, when something does. */
interface Held {
  readonly node: Node
  readonly holder: O.Option<number>
}

/**
 * Every node of a tree once, each with the start of its nearest statement, property, class field or array element,
 * when no function and no call the law reads (`reads`) stands between them.
 */
function* heldNodes(input: { readonly program: Node; readonly reads: (node: Node) => boolean }): Generator<Held> {
  const heldChildren = (held: Held): Iterable<Held> => {
    const elements = held.node.type === "ArrayExpression" ? nodes(held.node["elements"]) : []
    const inherited = input.reads(held.node) ? O.none<number>() : held.holder
    return Iterable.map(children(held.node), (node) => ({
      node,
      holder:
        isStatement(node) || isProperty(node) || A.contains(elements, node)
          ? O.some(node.start)
          : isFunction(node)
            ? O.none<number>()
            : inherited
    }))
  }
  const left: Array<Held> = [{ node: input.program, holder: O.none() }]
  for (let held = left.pop(); held !== undefined; held = left.pop()) {
    yield held
    for (const child of heldChildren(held)) left.push(child)
  }
}

/** A line comment's text and where it starts; none for a block comment. */
const lineComment = (comment: unknown): O.Option<{ readonly value: string; readonly start: number }> =>
  P.isObject(comment) && comment["type"] === "Line" && P.isString(comment["value"]) && P.isNumber(comment["start"])
    ? O.some({ value: comment["value"], start: comment["start"] })
    : O.none()

const byLine: Order.Order<LiteralCasePlace> = Order.mapInput(Order.Number, (place: LiteralCasePlace) => place.line)

/**
 * Every member in `source` that is not PascalCase and carries no mark, and every mark with no why, or where and why it
 * was not read.
 *
 * **Example** (Finding a lowercase schema literal)
 *
 * ```ts
 * import { readLiteralCase } from "./literalCaseCode.ts"
 *
 * readLiteralCase({ file: "src/a.ts", source: 'import * as S from "effect/Schema"\nS.Literal("sign-in")' }).found // => [{ line: 2, member: "sign-in", word: "SignIn" }]
 * ```
 *
 * @category converting
 */
export const readLiteralCase = (input: { readonly file: string; readonly source: string }): LiteralCaseRead => {
  const { file, source } = input
  const lineAt = linesOf(source)
  const unreadAt = (stopped: Stopped): LiteralCaseRead => ({
    found: [],
    emptyMarks: [],
    unread: O.some({ line: lineAt(stopped.at), unread: stopped.unread })
  })
  const whole = readProgram({ file, source })
  if (Result.isFailure(whole)) return unreadAt(whole.failure)
  const program = whole.success.program

  // Each line comment that is a mark: its line, and whether it says why.
  const marks = A.filterMap(whole.success.comments, (comment) =>
    lineComment(comment).pipe(
      O.flatMap(({ value, start }) =>
        O.map(Str.match(mark)(value), (said) => ({
          line: lineAt(start),
          why: O.exists(A.get(said, 1), (why) => Str.isNonEmpty(Str.trim(why)))
        }))
      ),
      Result.fromOption(() => undefined)
    )
  )
  const markedLines = A.map(
    A.filter(marks, ({ why }) => why),
    ({ line }) => line
  )
  const imports = A.filter(nodes(program["body"]), (statement) => statement.type === "ImportDeclaration")
  const schemas = importedAs({ imports, module: "effect/Schema", name: O.none() })
  const datas = importedAs({ imports, module: "effect/Data", name: O.none() })
  const kits = importedAs({ imports, module: "@beep/schema/LiteralKit", name: O.some("LiteralKit") })

  /** Whether a type's name is `Data.TaggedEnum`, by a name the file imports `effect/Data` under. */
  const isTaggedEnumName = (typeName: unknown): boolean =>
    isNode(typeName) &&
    typeName.type === "TSQualifiedName" &&
    O.exists(identifierName(typeName["left"]), (owner) => A.contains(datas, owner)) &&
    O.exists(identifierName(typeName["right"]), (name) => name === "TaggedEnum")

  /** The cases a `Data.TaggedEnum<{ … }>` type declares, each with where its key starts. */
  const taggedEnumMembers = (node: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> => {
    if (!isTaggedEnumName(node["typeName"])) return []
    const cases = isNode(node["typeArguments"]) ? A.head(nodes(node["typeArguments"]["params"])) : O.none()
    return O.match(cases, {
      onNone: () => [],
      onSome: (literal) =>
        literal.type === "TSTypeLiteral"
          ? A.filterMap(nodes(literal["members"]), (member) =>
              member.type === "TSPropertySignature"
                ? Result.fromOption(keyOf(member), () => undefined)
                : Result.failVoid
            )
          : []
    })
  }

  /** The calls the law reads, each by what its callee is, with how its members are read, in the order they are tried. */
  const callRules: ReadonlyArray<{
    readonly when: (callee: unknown) => boolean
    readonly read: (call: Node) => ReadonlyArray<{ readonly member: string; readonly at: number }>
  }> = [
    { when: (callee) => O.exists(identifierName(callee), (name) => A.contains(kits, name)), read: listed },
    {
      when: (callee) => O.exists(memberOn({ node: callee, owners: schemas }), (name) => name === "Literals"),
      read: listed
    },
    {
      when: (callee) => O.exists(memberOn({ node: callee, owners: schemas }), (name) => A.contains(onceCalls, name)),
      read: first
    },
    {
      when: (callee) => O.exists(memberOn({ node: callee, owners: schemas }), (name) => name === "TaggedUnion"),
      read: keyed
    },
    {
      when: (callee) => O.exists(memberOn({ node: callee, owners: datas }), (name) => A.contains(dataCalls, name)),
      read: first
    },
    {
      when: (callee) =>
        isNode(callee) &&
        callee.type === "CallExpression" &&
        O.exists(memberOn({ node: callee["callee"], owners: schemas }), (name) => A.contains(twiceCalls, name)),
      read: first
    }
  ]

  /** The members a call declares, by the first rule its callee meets. */
  const callMembers = (node: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> => {
    const callee = bare(node["callee"])
    return A.flatMap(O.toArray(A.findFirst(callRules, (rule) => rule.when(callee))), (rule) => rule.read(node))
  }

  /** The members a node declares, when it is one of the calls or the type the law reads. */
  const membersOf = (node: Node): ReadonlyArray<{ readonly member: string; readonly at: number }> => {
    if (node.type === "TSTypeReference") return taggedEnumMembers(node)
    return node.type === "CallExpression" ? callMembers(node) : []
  }

  // Each call the law reads that has a member to refuse, in the order of the source.
  const read = A.sort(
    A.filterMap(heldNodes({ program, reads: (node) => A.isReadonlyArrayNonEmpty(membersOf(node)) }), (held) => {
      const refusable = A.filter(membersOf(held.node), ({ member }) => !isPascalCase(member))
      return A.isReadonlyArrayEmpty(refusable) ? Result.failVoid : Result.succeed({ held, refusable })
    }),
    Order.mapInput(Order.Number, ({ held }: { readonly held: Held }) => held.node.start)
  )
  // A mark keeps one call: the first below it, directly or through what holds the call.
  const [, findings] = A.mapAccum(read, HashSet.empty<number>(), (used, { held, refusable }) => {
    const above = held.holder.pipe(
      A.fromOption,
      A.append(held.node.start),
      A.map((at) => lineAt(at) - 1)
    )
    const kept = A.findFirst(above, (line) => A.contains(markedLines, line) && !HashSet.has(used, line))
    return O.isSome(kept)
      ? [HashSet.add(used, kept.value), []]
      : [
          used,
          A.map(refusable, ({ member, at }): LiteralCasePlace => ({
            line: lineAt(at),
            member,
            word: pascalWord(member)
          }))
        ]
  })
  const found = A.flatten(findings)
  const emptyMarks = A.sort(
    A.map(
      A.filter(marks, ({ why }) => !why),
      ({ line }) => line
    ),
    Order.Number
  )
  return { found: A.sort(found, byLine), emptyMarks, unread: O.none() }
}

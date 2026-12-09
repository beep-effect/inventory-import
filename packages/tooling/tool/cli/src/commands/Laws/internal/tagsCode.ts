/**
 * The places one file tells a tagged value's case by its `_tag` by hand, or builds one by hand: `x._tag === "Saving"`,
 * `x?._tag !== "None"`, a `switch` on `x._tag`, the same through anything that holds the tag (a name it was read or
 * assigned into, a list or a record it was put in, spread into or read back out of, a loop over such a list, tags
 * joined, `x._tag ?? ""`, a template, a method of it, what a function that hands it back answers, a method of a record
 * included), a tag handed to a call, a tag used as a key, a sentence that names a tag compared or handed to an
 * expectation, `P.isTagged` (it takes any value, so its tag is never checked), and an object literal with a `_tag`
 * key. Read from the syntax tree, the parser's plain data, as records of unknown values: a comparison split over
 * lines, or written with `==`, is the same node. Each expression is judged once where it is read, and kept: one judged
 * again along every way to it took a time that doubled with each call of a chain. Every judgement spends the file's
 * budget (`budget.ts`); the walks of the tree keep their own list, so no file nests them past the stack; a file that
 * needs more steps, judgements or reads deeper inside one another, or that the scan or the parser refuses, is refused
 * at the place being read.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { $I } from "../../../internal/identity.ts"
import type { Budget, Stopped } from "./budget.ts"
import {
  Unread,
  budgetOf,
  maxDepth,
  maxNesting,
  parseFailure,
  scanSpent,
  scanStopped,
  tagsStepsPerCharacter,
  unreadable
} from "./budget.ts"
import { linesOf } from "./lines.ts"
import type { Node } from "./tryCode.ts"
import {
  child,
  children,
  functionBodyNodes,
  isFunction,
  isNode,
  nameOf,
  nodes,
  syntaxNodeTypes,
  typeIs
} from "./tryCode.ts"

/** The budget of the file being read: one file at a time, read from start to end without a pause. */
const reading = MutableRef.make(budgetOf({ length: 0, perCharacter: tagsStepsPerCharacter }))
/** `read()` as one read inside another of the file being read, at `node`. */
const counted: {
  <A>(fallback: A, read: () => A): (node: Node) => A
  <A>(node: Node, fallback: A, read: () => A): A
} = dual(3, <A>(node: Node, fallback: A, read: () => A): A => reading.current.within(node.start, fallback, read))
/** Counts `count` steps of the file being read. */
const tick = (options: { readonly count?: number; readonly at?: number }): boolean => reading.current.tick(options)

/** The comparisons that tell one case from another, each by its operator. */
// literal-case: JavaScript's equality operators, as the syntax tree's BinaryExpression gives them
const Comparison = LiteralKit(["===", "!==", "==", "!="])

/**
 * How a _tag is told apart or built by hand
 *
 * **Details**
 *
 * How a `_tag` is told apart or built by hand: a comparison by its operator, a tag handed to a call, a method
 * of a tag, a record read by a tag, an object built with a `_tag` key, or `P.isTagged` with a tag as a string.
 *
 * @category models
 */
export const HowKind = LiteralKit([
  ...Comparison.literals,
  "Argument",
  "Method",
  "Key",
  "ObjectLiteral",
  "IsTagged"
]).pipe(
  $I.annotate("HowKind", { description: "How a _tag is told apart or built by hand" }),
  withStatics((schema) => ({
    sayHow: schema.match({
      "===": (how) => `_tag ${how}`,
      "!==": (how) => `_tag ${how}`,
      "==": (how) => `_tag ${how}`,
      "!=": (how) => `_tag ${how}`,
      Argument: () => "a _tag handed to a call",
      Method: () => "a method called on a _tag",
      Key: () => "a record read by a _tag",
      ObjectLiteral: () => "an object built with a _tag key: use the case's own constructor or .make",
      IsTagged: () =>
        "P.isTagged with a tag as a string: it takes any value, so a misspelled tag compiles. Use the type's guards, match or Match.valueTags"
    })
  }))
)

export type HowKind = typeof HowKind.Type

export declare namespace HowKind {
  /**
   * The encoded value of `HowKind`, written out.
   *
   * @category models
   */
  export type Encoded = "===" | "!==" | "==" | "!=" | "Argument" | "Method" | "Key" | "ObjectLiteral" | "IsTagged"
}

/** The string a literal holds, if it holds one. */
const stringOf = (node: Node): O.Option<string> =>
  node.type === syntaxNodeTypes.Literal ? O.liftPredicate(node["value"], P.isString) : O.none()

/** The string or the whole number a literal holds, as a key: `"k"` in `o["k"]`, `"0"` in `list[0]`. */
const literalKey = (node: Node): O.Option<string> =>
  node.type === syntaxNodeTypes.Literal && P.isNumber(node["value"]) && Number.isInteger(node["value"])
    ? O.some(`${node["value"]}`)
    : stringOf(node)

/** The name a property or a member is written with: `_tag` in `x._tag`, `x["_tag"]`, `{ _tag: "A" }`, `{ "_tag": "A" }`. */
const keyOf: {
  (key: string): (holder: Node) => O.Option<string>
  (holder: Node, key: string): O.Option<string>
} = dual(2, (holder: Node, key: string): O.Option<string> =>
  O.flatMap(child(holder, key), (written) =>
    holder["computed"] === true
      ? literalKey(written)
      : written.type === syntaxNodeTypes.Identifier
        ? O.some(nameOf(written))
        : literalKey(written)
  )
)

const isTagKey: {
  (key: string): (holder: Node) => boolean
  (holder: Node, key: string): boolean
} = dual(2, (holder: Node, key: string): boolean => O.exists(keyOf(holder, key), (name) => name === "_tag"))
/** True for `isTagged` as a key: `P.isTagged`, `P["isTagged"]`, `{ isTagged }`. */
const isTaggedKey: {
  (key: string): (holder: Node) => boolean
  (holder: Node, key: string): boolean
} = dual(2, (holder: Node, key: string): boolean => O.exists(keyOf(holder, key), (name) => name === "isTagged"))

const wrappers = [
  "ChainExpression",
  "ParenthesizedExpression",
  "TSNonNullExpression",
  "TSAsExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion"
]

/** The value under the wrappers that do not change it: brackets, `?.`, a non-null mark, a type assertion. A step each. */
const unwrapped = (node: Node): Node => {
  let inner = node
  while (A.contains(wrappers, inner.type) && tick({})) {
    const next = child(inner, "expression")
    if (O.isNone(next)) return inner
    inner = next.value
  }
  return inner
}

/** True for `x._tag`, `x?._tag` and `x["_tag"]`, in brackets or not. */
const isTagRead = (value: Node): boolean => {
  const node = unwrapped(value)
  return node.type === "MemberExpression" && isTagKey(node, "property")
}

/**
 * A list or a record written in place, each of its places with what it holds (a list's by position: "0", "1").
 * `tag` and `sentence` say whether one is somewhere in it, kept when it is made: a record kept in two places of the
 * next one, and that one in two of the one after, is looked into once.
 */
interface Fields {
  readonly fields: Readonly<Record<string, Held>>
  readonly tag: boolean
  readonly sentence: boolean
}

/**
 * What a name one function (or the file) binds holds: a tag read by hand (`tag` in `const tag = x._tag`), a function
 * that hands a tag back (`tagOf` in `const tagOf = (e) => e._tag`), a sentence that names a tag (a template with words,
 * tags joined), `P.isTagged` under another name (`const { isTagged } = P`, `const is = P.isTagged`), a list or a record
 * of these (`const o = { k: x._tag }`, `const t = [x._tag]`), or none of them.
 */
type Held = Data.TaggedEnum<{
  readonly Tag: {}
  readonly Reader: {}
  readonly Sentence: {}
  readonly IsTagged: {}
  readonly Neither: {}
  readonly Fields: Fields
}>
const Held = Data.taggedEnum<Held>()
const tagHeld: Held = Held.Tag()
const readerHeld: Held = Held.Reader()
const sentenceHeld: Held = Held.Sentence()
const isTaggedHeld: Held = Held.IsTagged()
const neither: Held = Held.Neither()

/**
 * The place of a list no position names: what a spread put in it, and everything after the spread (`[...tags]`,
 * `[n, ...rest, x._tag]`). Read for any position the list has no own place for.
 */
const anyPlace = "…"

const isFields = Held.$is("Fields")
const fieldOf: {
  (key: string): (held: Held) => Held
  (held: Held, key: string): Held
} = dual(2, (held: Held, key: string): Held =>
  isFields(held)
    ? R.get(held.fields, key).pipe(
        O.orElse(() => R.get(held.fields, anyPlace)),
        O.getOrElse((): Held => neither)
      )
    : neither
)
/** True for a tag, or a list or a record with one somewhere in it. */
const holdsTag = (held: Held): boolean => Held.$is("Tag")(held) || (isFields(held) && held.tag)
/** True for a sentence that names a tag, or a list or a record with one somewhere in it. */
const holdsSentence = (held: Held): boolean => Held.$is("Sentence")(held) || (isFields(held) && held.sentence)
const fieldsOf = (places: ReadonlyArray<readonly [string, Held]>): Held => {
  const fields = R.fromEntries(places)
  const held = R.values(fields)
  return Held.Fields({ fields, tag: A.some(held, holdsTag), sentence: A.some(held, holdsSentence) })
}

/**
 * One reading of a file. What an expression is, is judged once in each `Env` it is read in and kept there, so a chain
 * of calls or a nest of choices costs its length and not its paths.
 */
interface Pass {
  /** The declared functions an earlier pass found to hand a tag back after it had taken one for not doing so. */
  readonly readers: WeakSet<Node>
  /** The declared functions taken for not handing a tag back before they were read: one that calls itself. */
  readonly assumed: WeakSet<Node>
  /** Those set aside because judgements were too deep inside one another, read when the file has been. */
  readonly aside: MutableRef.MutableRef<ReadonlyArray<{ readonly declaration: Node; readonly env: Env }>>
  /** True when one taken for not handing a tag back does: what was judged on it is judged again, in another pass. */
  readonly again: MutableRef.MutableRef<boolean>
}

/** What a name is bound to from one point of its function on: what it holds, or the function declared under it. */
type Bound = Data.TaggedEnum<{
  readonly Holds: { readonly from: number; readonly held: Held }
  readonly Declares: { readonly from: number; readonly declaration: Node }
}>
const Bound = Data.taggedEnum<Bound>()

/** The names one function (or the file) binds, read in one place: each with what it holds, in the order written. */
interface Names {
  readonly outer: Env | undefined
  readonly bound: MutableHashMap.MutableHashMap<string, ReadonlyArray<Bound>>
}

/** What the names of one function hold at one point of it, over the ones it is written in; and what was judged there. */
interface Env {
  readonly pass: Pass
  readonly names: Names
  readonly at: number
  /** The parameters and the declared functions alone, which a declared function is read in. */
  readonly start: Env | undefined
  readonly judged: WeakMap<Node, Judged>
  /** Each function written here, with its own names at the end of it. */
  readonly inside: WeakMap<Node, Env>
  readonly declared: WeakMap<Node, boolean | "BeingRead">
}

/** What one expression is, in one place: each answer kept once it has been asked for. */
interface Judged {
  readonly carries?: boolean
  readonly names?: boolean
  readonly held?: Held
}

const envOf: {
  (pass: Pass, at: number, start: Env | undefined): (names: Names) => Env
  (names: Names, pass: Pass, at: number, start: Env | undefined): Env
} = dual(4, (names: Names, pass: Pass, at: number, start: Env | undefined): Env => ({
  pass,
  names,
  at,
  start,
  judged: new WeakMap(),
  inside: new WeakMap(),
  declared: new WeakMap()
}))

/** What was judged of an expression in one place, empty when nothing has been. */
const judgedOf: {
  (env: Env): (node: Node) => Judged
  (node: Node, env: Env): Judged
} = dual(2, (node: Node, env: Env): Judged => {
  const known = env.judged.get(node)
  if (known !== undefined) return known
  const fresh: Judged = {}
  env.judged.set(node, fresh)
  return fresh
})

/**
 * The names a pattern binds out of a value that holds `held`: a `_tag` taken out (`{ _tag }`, `{ _tag: kind }`) is a
 * tag; a place taken out of a list or a record (`const [t] = [x._tag]`, `const { k } = { k: x._tag }`) holds what
 * that place holds; anything taken out of a list of tags is a tag.
 */
const namesIn: {
  (held: Held): (pattern: Node) => ReadonlyArray<readonly [string, Held]>
  (pattern: Node, held: Held): ReadonlyArray<readonly [string, Held]>
} = dual(2, (pattern: Node, held: Held): ReadonlyArray<readonly [string, Held]> =>
  counted(pattern, [], () => namesInNow(pattern, held))
)
const namesInNow: {
  (held: Held): (pattern: Node) => ReadonlyArray<readonly [string, Held]>
  (pattern: Node, held: Held): ReadonlyArray<readonly [string, Held]>
} = dual(2, (pattern: Node, held: Held): ReadonlyArray<readonly [string, Held]> => {
  if (pattern.type === syntaxNodeTypes.Identifier) return [[nameOf(pattern), held]]
  if (pattern.type === "AssignmentPattern") {
    return O.match(child(pattern, "left"), { onNone: () => [], onSome: (left) => namesIn(left, held) })
  }
  if (pattern.type === "RestElement") {
    return O.match(child(pattern, "argument"), { onNone: () => [], onSome: (rest) => namesIn(rest, neither) })
  }
  if (pattern.type === "ArrayPattern") {
    // By position, holes counted: `const [, t] = [n, x._tag]` takes the second.
    const elements: ReadonlyArray<unknown> = A.isArray(pattern["elements"]) ? pattern["elements"] : []
    return A.flatMap(elements, (each, index) =>
      isNode(each) ? namesIn(each, Held.$is("Tag")(held) ? held : fieldOf(held, `${index}`)) : []
    )
  }
  if (pattern.type === "ObjectPattern") {
    return A.flatMap(nodes(pattern["properties"]), (property) =>
      property.type === "RestElement"
        ? namesIn(property, neither)
        : O.match(child(property, "value"), {
            onNone: () => [],
            onSome: (value) =>
              namesIn(
                value,
                isTagKey(property, "key")
                  ? tagHeld
                  : isTaggedKey(property, "key")
                    ? isTaggedHeld
                    : O.match(keyOf(property, "key"), {
                        onNone: (): Held => neither,
                        onSome: (key) => fieldOf(held, key)
                      })
              )
          })
    )
  }
  return O.match(child(pattern, "parameter"), { onNone: () => [], onSome: (inner) => namesIn(inner, held) })
})

/** What a name holds in one place: what the innermost function that binds it there last gave it. */
const heldBy: {
  (name: string): (env: Env) => Held
  (env: Env, name: string): Held
} = dual(2, (env: Env, name: string): Held => {
  let here: Env | undefined = env
  while (here !== undefined && tick({})) {
    const at = here.at
    const bound = here.names.bound.pipe(
      MutableHashMap.get(name),
      O.flatMap((all) => A.findLast(all, (each) => each.from <= at))
    )
    if (O.isSome(bound)) {
      const start = here.start ?? here
      return Bound.$match(bound.value, {
        Holds: ({ held }) => held,
        Declares: ({ declaration }): Held => (declaredReads(declaration, start) ? readerHeld : neither)
      })
    }
    here = here.names.outer
  }
  return neither
})

/** The next link of a chain: what a member is read from, what is called, the left of a sum, the rest of a choice. */
const nextLink = (node: Node): Node | undefined => {
  const key =
    node.type === "MemberExpression"
      ? "object"
      : node.type === "CallExpression"
        ? "callee"
        : typeIs(node, ["BinaryExpression", "LogicalExpression"])
          ? "left"
          : node.type === "ConditionalExpression"
            ? "alternate"
            : ""
  return child(node, key).pipe(O.map(unwrapped), O.getOrUndefined)
}

/**
 * The links under one, deepest first, whose answer is not known yet: judged in that order, each finds the answer of
 * the one under it, so a chain of thousands is followed by a loop and never by a call inside a call.
 */
// literal-case: `carries` and `names` are the keys of Judged that the walk reads an answer under
const linksUnder: {
  (env: Env, asked: "carries" | "names"): (node: Node) => ReadonlyArray<Node>
  (node: Node, env: Env, asked: "carries" | "names"): ReadonlyArray<Node>
} = dual(3, (node: Node, env: Env, asked: "carries" | "names"): ReadonlyArray<Node> => {
  const links = Iterable.unfold(nextLink(node), (next): O.Option<readonly [Node, Node | undefined]> => {
    if (next === undefined || !tick({}) || isFunction(next) || env.judged.get(next)?.[asked] !== undefined) {
      return O.none()
    }
    return O.some([next, nextLink(next)])
  })
  return A.reverse(links)
})

/** What a member read out of a list or a record holds: `o.k`, `o["k"]`, `t[0]`. */
const memberHeld: {
  (env: Env): (member: Node) => Held
  (member: Node, env: Env): Held
} = dual(2, (member: Node, env: Env): Held =>
  O.match(keyOf(member, "property"), {
    onNone: (): Held => neither,
    onSome: (key) =>
      O.match(child(member, "object"), {
        onNone: (): Held => neither,
        onSome: (object) => fieldOf(heldOf(object, env), key)
      })
  })
)

/**
 * True for a value a tag flows into: `x._tag`, a name it was read into, a place of a list or a record it was put in,
 * `x._tag ?? ""`, a choice or a template with it, a method of it (`x._tag.toLowerCase()`), what a function that hands
 * a tag back answers (`kindOf(x)`, `k.of(x)`, `Effect.map(e, (error) => error._tag)`), tags joined (`A.join([x._tag],
 * "")`, `[x._tag].join("")`: with no words between them a joined tag is the tag, with words it is still compared as
 * one), and what `yield*` or `await` takes out of any of these.
 */
const carriesTag: {
  (env: Env): (value: Node) => boolean
  (value: Node, env: Env): boolean
} = dual(2, (value: Node, env: Env): boolean =>
  counted(value, false, () => {
    const node = unwrapped(value)
    const judged = judgedOf(node, env)
    if (judged.carries === undefined) {
      for (const link of linksUnder(node, env, "carries")) carriesTag(link, env)
      const carries = carriesNow(node, env)
      env.judged.set(node, { ...judgedOf(node, env), carries })
      return carries
    }
    return judged.carries
  })
)

const carriesIn: {
  (key: string, env: Env): (node: Node) => boolean
  (node: Node, key: string, env: Env): boolean
} = dual(3, (node: Node, key: string, env: Env): boolean => {
  const inner = child(node, key)
  return O.isSome(inner) && carriesTag(inner.value, env)
})

/** A node read in the names it is written among. */
interface Reading {
  readonly node: Node
  readonly env: Env
}

/** A call a tag flows out of: a method of a value that carries one, or a call of or with a function that reads one. */
const callCarries = ({ node, env }: Reading): boolean => {
  const callee = O.map(child(node, "callee"), unwrapped)
  if (O.isNone(callee)) return false
  if (callee.value.type === "MemberExpression" && carriesIn(callee.value, "object", env)) return true
  return readsTagOut(callee.value, env) || A.some(nodes(node["arguments"]), (argument) => readsTagOut(argument, env))
}

/** Whether a tag flows into a node, by the node's type. */
const carriesByType: Readonly<Record<string, (reading: Reading) => boolean>> = {
  [syntaxNodeTypes.Identifier]: ({ node, env }) => Held.$is("Tag")(heldBy(env, nameOf(node))),
  LogicalExpression: ({ node, env }) => carriesIn(node, "left", env) || carriesIn(node, "right", env),
  BinaryExpression: ({ node, env }) =>
    node["operator"] === "+" && (carriesIn(node, "left", env) || carriesIn(node, "right", env)),
  ConditionalExpression: ({ node, env }) => carriesIn(node, "consequent", env) || carriesIn(node, "alternate", env),
  // `${x._tag}` alone is the tag; with words around it, it is a sentence that names it (a message, a key).
  TemplateLiteral: ({ node, env }) => isBareTemplate(node) && templateHoldsTag(node, env),
  AwaitExpression: ({ node, env }) => carriesIn(node, "argument", env),
  YieldExpression: ({ node, env }) => carriesIn(node, "argument", env),
  SequenceExpression: ({ node, env }) =>
    O.exists(A.last(nodes(node["expressions"])), (inner) => carriesTag(inner, env)),
  MemberExpression: ({ node, env }) => carriesIn(node, "object", env) || Held.$is("Tag")(memberHeld(node, env)),
  CallExpression: callCarries
}

const carriesNow: {
  (env: Env): (node: Node) => boolean
  (node: Node, env: Env): boolean
} = dual(2, (node: Node, env: Env): boolean => {
  if (isTagRead(node)) return true
  if (isJoin(node)) return A.some(joinedLists(node), (list) => holdsTag(heldOf(list, env)))
  return O.exists(R.get(carriesByType, node.type), (carries) => carries({ node, env }))
})

/** True for a template with no words of its own: `${x._tag}`, `${a}${b}`. */
const isBareTemplate = (template: Node): boolean =>
  A.every(nodes(template["quasis"]), (quasi) =>
    O.liftPredicate(quasi["value"], P.isObject).pipe(
      O.flatMap((value) => O.liftPredicate(value["raw"], P.isString)),
      O.exists(Str.isEmpty)
    )
  )

/** True for a template one of whose parts a tag flows into. */
const templateHoldsTag: {
  (env: Env): (template: Node) => boolean
  (template: Node, env: Env): boolean
} = dual(2, (template: Node, env: Env): boolean =>
  A.some(nodes(template["expressions"]), (inner) => carriesTag(inner, env))
)

/** The name a call is made by: `join` in `A.join(…)`, `names.join(…)`, `names["join"](…)` and `join(…)`. */
const calledAs = (callee: Node): string =>
  callee.type === "MemberExpression" ? O.getOrElse(keyOf(callee, "property"), () => "") : nameOf(callee)

/** True for a call that joins a list into words: `A.join(list, ", ")`, `list.join(", ")`. */
const isJoin = (node: Node): boolean =>
  typeIs(node, ["CallExpression", "NewExpression"]) &&
  child(node, "callee").pipe(
    O.map(unwrapped),
    O.exists((callee) => calledAs(callee) === "join")
  )

/** The list a join joins: what the method is called on (`list.join(…)`), or the first argument (`A.join(list, …)`). */
const joinedLists = (join: Node): ReadonlyArray<Node> =>
  A.appendAll(
    child(join, "callee").pipe(
      O.map(unwrapped),
      O.filter((callee) => callee.type === "MemberExpression"),
      O.flatMap((callee) => child(callee, "object")),
      O.toArray
    ),
    A.take(nodes(join["arguments"]), 1)
  )

/**
 * True for a sentence that names a tag: a template with words around one (`${x._tag}:1`), sentences joined, a name
 * one was put in, and a choice of these. Handed on (a message, a key) it passes; compared, or handed to an
 * expectation, it tells a case. Tags joined are the tag itself (`carriesTag`).
 */
const namesTag: {
  (env: Env): (value: Node) => boolean
  (value: Node, env: Env): boolean
} = dual(2, (value: Node, env: Env): boolean =>
  counted(value, false, () => {
    const node = unwrapped(value)
    const judged = judgedOf(node, env)
    if (judged.names === undefined) {
      for (const link of linksUnder(node, env, "names")) namesTag(link, env)
      const names = namesNow(node, env)
      env.judged.set(node, { ...judgedOf(node, env), names })
      return names
    }
    return judged.names
  })
)

/** Whether the part of a node under a key names a tag. */
const namesUnder = ({ node, env, key }: Reading & { readonly key: string }): boolean =>
  O.exists(child(node, key), (inner) => namesTag(inner, env))

/** Whether a node names a tag, by the node's type. */
const namesByType: Readonly<Record<string, (reading: Reading) => boolean>> = {
  TemplateLiteral: ({ node, env }) => templateHoldsTag(node, env),
  [syntaxNodeTypes.Identifier]: ({ node, env }) => Held.$is("Sentence")(heldBy(env, nameOf(node))),
  MemberExpression: ({ node, env }) => Held.$is("Sentence")(memberHeld(node, env)),
  LogicalExpression: (reading) => namesUnder({ ...reading, key: "left" }) || namesUnder({ ...reading, key: "right" }),
  ConditionalExpression: (reading) =>
    namesUnder({ ...reading, key: "consequent" }) || namesUnder({ ...reading, key: "alternate" }),
  BinaryExpression: (reading) =>
    reading.node["operator"] === "+" &&
    (namesUnder({ ...reading, key: "left" }) || namesUnder({ ...reading, key: "right" }))
}

const namesNow: {
  (env: Env): (node: Node) => boolean
  (node: Node, env: Env): boolean
} = dual(2, (node: Node, env: Env): boolean =>
  O.match(R.get(namesByType, node.type), {
    onNone: () => isJoin(node) && A.some(joinedLists(node), (list) => holdsSentence(heldOf(list, env))),
    onSome: (names) => names({ node, env })
  })
)

/**
 * True for a value that holds a tag: the tag itself (read, joined, flowed into a name), or a list or a record with one
 * somewhere in it (`[x._tag]`, `{ k: x._tag }`, `[...tags]`). Each check treats it as the tag.
 */
const holdsTagIn: {
  (env: Env): (value: Node) => boolean
  (value: Node, env: Env): boolean
} = dual(2, (value: Node, env: Env): boolean => holdsTag(heldOf(value, env)))

/** True for a function that hands a tag back, written in place or named: `(error) => error._tag`, `tagOf`, `k.of`. */
const readsTagOut: {
  (env: Env): (value: Node) => boolean
  (value: Node, env: Env): boolean
} = dual(2, (value: Node, env: Env): boolean => {
  const node = unwrapped(value)
  if (node.type === syntaxNodeTypes.Identifier) return Held.$is("Reader")(heldBy(env, nameOf(node)))
  if (node.type === "MemberExpression") return Held.$is("Reader")(memberHeld(node, env))
  return typeIs(node, ["ArrowFunctionExpression", "FunctionExpression"]) && returnsTag(node, env)
})

/** What one place of a list or a record holds, as written: `x._tag`, a function that hands one back, a sentence. */
const heldOf: {
  (env: Env): (value: Node) => Held
  (value: Node, env: Env): Held
} = dual(2, (value: Node, env: Env): Held =>
  counted(value, neither, () => {
    const node = unwrapped(value)
    const judged = judgedOf(node, env)
    if (judged.held === undefined) {
      const held = heldNow(node, env)
      env.judged.set(node, { ...judgedOf(node, env), held })
      return held
    }
    return judged.held
  })
)

/** What a node holds when a tag flows into it, it hands one back, or it names one; none when it does none of these. */
const tagJudged = ({ node, env }: Reading): O.Option<Held> => {
  if (carriesTag(node, env)) return O.some(tagHeld)
  if (readsTagOut(node, env)) return O.some(readerHeld)
  return namesTag(node, env) ? O.some(sentenceHeld) : O.none()
}

/**
 * What a list holds, by position, up to the first spread: after it no place is known, so what the spreads and the
 * places after them hold is held by any place (`[...tags]`, `[...rest, x._tag]`).
 */
const arrayHeld = ({ node, env }: Reading): Held => {
  const elements: ReadonlyArray<unknown> = A.isArray(node["elements"]) ? node["elements"] : []
  const isSpread = (each: unknown): boolean => isNode(each) && each.type === "SpreadElement"
  const known = A.takeWhile(elements, (each) => !isSpread(each))
  const after = A.drop(elements, known.length)
  const unplaced = A.some(after, (each) =>
    isNode(each)
      ? isSpread(each)
        ? O.exists(child(each, "argument"), (inner) => holdsTagIn(inner, env))
        : holdsTagIn(each, env)
      : false
  )
  return fieldsOf(
    A.appendAll(
      A.flatMap(known, (each, index) => (isNode(each) ? [[`${index}`, heldOf(each, env)] as const] : [])),
      unplaced ? [[anyPlace, tagHeld] as const] : []
    )
  )
}

/** What a record holds, key by key, with what its spreads hold. */
const objectHeld = ({ node, env }: Reading): Held => {
  const entries = A.flatMap(nodes(node["properties"]), (property): ReadonlyArray<readonly [string, Held]> => {
    if (property.type === "SpreadElement") {
      const spread = O.match(child(property, "argument"), {
        onNone: (): Held => neither,
        onSome: (inner) => heldOf(inner, env)
      })
      return isFields(spread) ? R.toEntries(spread.fields) : []
    }
    return O.match(keyOf(property, "key"), {
      onNone: () => [],
      onSome: (key) =>
        O.match(child(property, "value"), {
          onNone: () => [],
          onSome: (inner) => [[key, heldOf(inner, env)] as const]
        })
    })
  })
  tick({ count: entries.length })
  return fieldsOf(entries)
}

/** What a node holds as written, by the node's type. */
const heldByType: Readonly<Record<string, (reading: Reading) => Held>> = {
  [syntaxNodeTypes.Identifier]: ({ node, env }) => heldBy(env, nameOf(node)),
  MemberExpression: ({ node, env }) => memberHeld(node, env),
  ArrayExpression: arrayHeld,
  ObjectExpression: objectHeld
}

const heldNow: {
  (env: Env): (node: Node) => Held
  (node: Node, env: Env): Held
} = dual(2, (node: Node, env: Env): Held => {
  const judged = tagJudged({ node, env })
  if (O.isSome(judged)) return judged.value
  if (node.type === "MemberExpression" && isTaggedKey(node, "property")) return isTaggedHeld
  return O.match(R.get(heldByType, node.type), {
    onNone: () => neither,
    onSome: (held) => held({ node, env })
  })
})

/** True for a function whose answer a tag flows into, read among its own names over the ones it is written in. */
const returnsTag: {
  (outer: Env): (fn: Node) => boolean
  (fn: Node, outer: Env): boolean
} = dual(2, (fn: Node, outer: Env): boolean =>
  counted(fn, false, () => {
    const body = child(fn, "body")
    if (O.isNone(body)) return false
    const inner = insideOf(fn, outer)
    return body.value.type === "BlockStatement"
      ? A.some(
          A.filter(functionBodyNodes(body.value), (node) => tick({}) && node.type === "ReturnStatement"),
          (returned) => O.exists(child(returned, "argument"), (answer) => carriesTag(answer, inner))
        )
      : carriesTag(body.value, inner)
  })
)

/**
 * How deep judgements that follow names, or reads of any kind, go inside one another before a declared function met
 * there is set aside, and read by itself later: half the depth a file may reach, so one read again from the top has
 * room for as much.
 */
const asideDepth = maxDepth / 2
const asideNesting = maxNesting / 2

/** A declared function met too deep is set aside, to be read by itself later; whether it was. */
const setAside = ({ declaration, start }: { readonly declaration: Node; readonly start: Env }): boolean => {
  if (reading.current.depth() < asideDepth && reading.current.nesting() < asideNesting) return false
  start.pass.assumed.add(declaration)
  start.pass.aside.current = [...start.pass.aside.current, { declaration, env: start }]
  return true
}

/**
 * A declared function read now, marked as being read while it is; when it hands a tag back after it was taken for
 * not doing so, the file is read again.
 */
const readDeclared = ({ declaration, start }: { readonly declaration: Node; readonly start: Env }): boolean => {
  const pass = start.pass
  if (!tick({})) return false
  start.declared.set(declaration, "BeingRead")
  const reads = reading.current.following(declaration.start, false, () => returnsTag(declaration, start))
  start.declared.set(declaration, reads)
  if (reads && pass.assumed.has(declaration)) {
    pass.readers.add(declaration)
    pass.again.current = true
  }
  return reads
}

/**
 * True for a declared function that hands a tag back, read among the parameters and the declared functions it is
 * written with (hoisted: it may be called before it is written, and hand back what one declared after it does). One
 * that is being read already (it calls itself, directly or through another) is taken for not handing a tag back; when
 * it does, the file is read again with that known (`Pass.again`), so at most once more for each such function.
 */
const declaredReads: {
  (start: Env): (declaration: Node) => boolean
  (declaration: Node, start: Env): boolean
} = dual(2, (declaration: Node, start: Env): boolean => {
  const pass = start.pass
  if (pass.readers.has(declaration)) return true
  const known = start.declared.get(declaration)
  if (known === "BeingRead") pass.assumed.add(declaration)
  if (known !== undefined) return known === true
  if (setAside({ declaration, start })) return false
  return readDeclared({ declaration, start })
})

/** What one declaration binds, read where it is written (the outer names, and what was bound before it). */
const declared: {
  (env: Env): (declaration: Node) => ReadonlyArray<readonly [string, Held]>
  (declaration: Node, env: Env): ReadonlyArray<readonly [string, Held]>
} = dual(2, (declaration: Node, env: Env): ReadonlyArray<readonly [string, Held]> =>
  A.flatMap(nodes(declaration["declarations"]), (declarator) =>
    O.match(child(declarator, "id"), {
      onNone: () => [],
      onSome: (id) =>
        namesIn(
          id,
          O.match(child(declarator, "init"), { onNone: (): Held => neither, onSome: (init) => heldOf(init, env) })
        )
    })
  )
)

/**
 * What an assignment puts in the names it sets (`t = x._tag`, `t += x._tag`, `t ??= x._tag`, `[t] = [x._tag]`,
 * `({ k: t } = { k: x._tag })`): what the value holds, when it holds anything. A later assignment of a plain value
 * does not take it back: the tag was in the name once.
 */
const assigned: {
  (env: Env): (assignment: Node) => ReadonlyArray<readonly [string, Held]>
  (assignment: Node, env: Env): ReadonlyArray<readonly [string, Held]>
} = dual(2, (assignment: Node, env: Env): ReadonlyArray<readonly [string, Held]> =>
  child(assignment, "left").pipe(
    O.map(unwrapped),
    O.match({
      onNone: () => [],
      onSome: (left) => {
        if (!typeIs(left, ["Identifier", "ArrayPattern", "ObjectPattern"])) return []
        const held = O.match(child(assignment, "right"), {
          onNone: (): Held => neither,
          onSome: (right) => heldOf(right, env)
        })
        return A.filter(namesIn(left, held), ([, each]) => !Held.$is("Neither")(each))
      }
    })
  )
)

/**
 * What a loop over a list binds (`for (const t of A.map(xs, (e) => e._tag))`, `for (t of tags)`): a tag, when the
 * list holds one anywhere.
 */
const iterated: {
  (env: Env): (loop: Node) => ReadonlyArray<readonly [string, Held]>
  (loop: Node, env: Env): ReadonlyArray<readonly [string, Held]>
} = dual(2, (loop: Node, env: Env): ReadonlyArray<readonly [string, Held]> => {
  const held: Held = O.exists(child(loop, "right"), (list) => holdsTagIn(list, env)) ? tagHeld : neither
  return O.match(child(loop, "left"), {
    onNone: () => [],
    onSome: (left) =>
      left.type === "VariableDeclaration"
        ? A.flatMap(nodes(left["declarations"]), (declarator) =>
            O.match(child(declarator, "id"), { onNone: () => [], onSome: (id) => namesIn(id, held) })
          )
        : namesIn(unwrapped(left), held)
  })
})

/** What a function binds, as at its end (`namesOf`), read once for each place the function is read in. */
const insideOf: {
  (outer: Env): (fn: Node) => Env
  (fn: Node, outer: Env): Env
} = dual(2, (fn: Node, outer: Env): Env => {
  const known = outer.inside.get(fn)
  if (known !== undefined) return known
  const inside = namesOf(fn, outer.pass, outer)
  outer.inside.set(fn, inside)
  return inside
})

/** Each name a function's parameters take, bound from the start as holding nothing. */
const paramBindings = (holder: Node): ReadonlyArray<readonly [string, Bound]> =>
  A.flatMap(nodes(holder["params"]), (param) =>
    A.map(namesIn(param, neither), ([name, held]) => [name, Bound.Holds({ from: 0, held })] as const)
  )

/** The body a holder's names are read in: the program itself, or a function's body. */
const bodyOf = (holder: Node): O.Option<Node> => (holder.type === "Program" ? O.some(holder) : child(holder, "body"))

/** What an assignment, a loop over a list or a declaration binds, read where it is written. */
const givenBy = ({ node, env }: Reading): ReadonlyArray<readonly [string, Held]> =>
  node.type === "AssignmentExpression"
    ? assigned(node, env)
    : node.type === "ForOfStatement"
      ? iterated(node, env)
      : declared(node, env)

/**
 * What a function (or the file's top level, `holder` the program) binds, as at its end: its parameters, its function
 * declarations (hoisted), then its declarations and assignments in the order written, each read among those before it.
 */
const namesOf: {
  (pass: Pass, outer: Env | undefined): (holder: Node) => Env
  (holder: Node, pass: Pass, outer: Env | undefined): Env
} = dual(3, (holder: Node, pass: Pass, outer: Env | undefined): Env => {
  const names: Names = { outer, bound: MutableHashMap.empty() }
  const bind: {
    (bound: Bound): (name: string) => void
    (name: string, bound: Bound): void
  } = dual(2, (name: string, bound: Bound): void => {
    tick({})
    const all = names.bound.pipe(MutableHashMap.get(name), O.getOrUndefined)
    if (all === undefined) MutableHashMap.set(names.bound, name, [bound])
    else MutableHashMap.set(names.bound, name, [...all, bound])
  })
  for (const [name, bound] of paramBindings(holder)) bind(name, bound)
  const body = bodyOf(holder)
  const found = O.match(body, {
    onNone: (): ReadonlyArray<Node> => [],
    onSome: (inside) =>
      A.filter(functionBodyNodes(inside), (node) => {
        tick({})
        return typeIs(node, ["VariableDeclaration", "FunctionDeclaration", "AssignmentExpression", "ForOfStatement"])
      })
  })
  // A loop's own declaration (`const t` in `for (const t of tags)`) is bound by the loop, from the list it walks.
  const loopHeads = new WeakSet(
    Iterable.flatMap(found, (node) => {
      if (node.type === "FunctionDeclaration") {
        for (const id of O.toArray(child(node, "id"))) bind(nameOf(id), Bound.Declares({ from: 0, declaration: node }))
      }
      return node.type === "ForOfStatement" ? O.toArray(child(node, "left")) : []
    })
  )
  const start = envOf(names, pass, 0, undefined)
  let env = start
  for (const node of found) {
    if (node.type === "FunctionDeclaration" || loopHeads.has(node)) continue
    const given = givenBy({ node, env })
    if (!A.isReadonlyArrayNonEmpty(given)) continue
    const from = env.at + 1
    for (const [name, held] of given) bind(name, Bound.Holds({ from, held }))
    env = envOf(names, pass, from, start)
  }
  return env
})

/** The next link of a chain towards its root: a member's object, or a call's callee. */
const chainLink = (node: Node): O.Option<Node> =>
  node.type === "MemberExpression"
    ? child(node, "object")
    : node.type === "CallExpression"
      ? child(node, "callee")
      : O.none<Node>()

/** Whether a chain's root is `expect`. */
const isExpect = (node: Node): boolean => node.type === syntaxNodeTypes.Identifier && nameOf(node) === "expect"

/**
 * Says of each callee whether it is an expectation or one of its matchers: `expect(…)`, `expect(…).toBe(…)`,
 * `expect(…).not.toEqual(…)`. Each link of a chain is kept, so a chain is followed to its root once.
 */
const expectations = (): ((callee: Node) => boolean) => {
  const known = new WeakMap<Node, boolean>()
  return (callee) => {
    const path: Array<Node> = []
    let answer: boolean | undefined
    let node = unwrapped(callee)
    while (answer === undefined) {
      if (!tick({})) return false
      answer = known.get(node)
      if (answer !== undefined) break
      path.push(node)
      const next = chainLink(node)
      if (O.isNone(next)) answer = isExpect(node)
      else node = unwrapped(next.value)
    }
    for (const link of path) known.set(link, answer)
    return answer
  }
}

/** One place a `_tag` is told apart or built by hand. */
class ByHand extends S.Opaque<ByHand, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line from one" })),
    how: HowKind.pipe(S.annotateKey({ description: "The syntax used to construct or distinguish a tag" }))
  }).pipe($I.annotate("ByHand", { description: "One tag told apart or built by hand" }))
) {}

/**
 * A file’s tag findings and budget evidence
 *
 * **Details**
 *
 * What reading one file gives: the places, or where and why the law stopped; and what it spent, either way.
 *
 * @category models
 */
export const TagsRead = S.TaggedUnion({
  Read: {
    found: S.Array(ByHand).pipe(S.annotateKey({ description: "The places found" })),
    ...scanSpent
  },
  Stopped: { ...scanStopped, ...scanSpent }
}).pipe($I.annotate("TagsRead", { description: "A file’s tag findings and budget evidence" }))

export type TagsRead = typeof TagsRead.Type

export declare namespace TagsRead {
  /**
   * Narrows `TagsRead` to records whose `_tag` is `"Read"`.
   *
   * @category models
   */
  export type Read = Extract<TagsRead, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `TagsRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `TagsRead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly found: ReadonlyArray<{ readonly line: number; readonly how: HowKind }>
      readonly steps: number
      readonly deepest: number
      readonly nestedMost: number
    }
  }
  /**
   * Narrows `TagsRead` to records whose `_tag` is `"Stopped"`.
   *
   * @category models
   */
  export type Stopped = Extract<TagsRead, { readonly _tag: "Stopped" }>
  /**
   * The wire representation of the `Stopped` case of `TagsRead` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stopped {
    /**
     * The `Stopped` case of `TagsRead` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Stopped"
      readonly line: number
      readonly unread: Unread.Encoded
      readonly steps: number
      readonly deepest: number
      readonly nestedMost: number
    }
  }
  /**
   * The encoded form accepted by the `TagsRead` schema.
   *
   * @category models
   */
  export type Encoded = Read.Encoded | Stopped.Encoded
}

/**
 * One tag told apart or built by hand
 *
 * @category models
 */
export type { ByHand }

/** Reads each declared function set aside in a pass, by itself, including those set aside while reading them. */
const readAside = (pass: Pass): void => {
  for (let index = 0; index < pass.aside.current.length; index += 1) {
    const next = pass.aside.current[index]
    if (next !== undefined) declaredReads(next.declaration, next.env)
  }
}

/**
 * Every place `source` tells a `_tag` apart or builds one by hand, and the steps it took to say so.
 *
 * **Example** (Finding a hand-written tag comparison)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readTags } from "./tagsCode.ts"
 *
 * const report = readTags({ file: "Step.tsx", source: 'if (state._tag === "Idle") stop()' })
 * const found = report._tag === "Read" ? report.found : []
 * A.map(found, (at) => [at.line, at.how]) // => [[1, "==="]]
 * ```
 *
 * @category getters
 */
export const readTags = (input: { readonly file: string; readonly source: string }): TagsRead => {
  const lineAt = linesOf(input.source)
  const unreadAt: {
    (options: { readonly budget?: Budget }): (stopped: Stopped) => TagsRead
    (stopped: Stopped, options: { readonly budget?: Budget }): TagsRead
  } = dual(2, (stopped: Stopped, { budget }: { readonly budget?: Budget }): TagsRead =>
    TagsRead.cases.Stopped.make({
      line: lineAt(stopped.at),
      unread: stopped.unread,
      steps: budget === undefined ? 0 : budget.steps(),
      deepest: budget === undefined ? 0 : budget.deepest(),
      nestedMost: budget === undefined ? 0 : budget.nestedMost()
    })
  )
  const refused = unreadable(input.source)
  if (refused !== undefined) return unreadAt(refused, {})
  const parsed = parseSync(input.file, input.source)
  const failed = parseFailure(parsed.errors)
  if (O.isSome(failed)) return unreadAt(failed.value, {})
  const program: unknown = parsed.program
  if (!isNode(program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) }, {})
  const budget = budgetOf({ length: input.source.length, perCharacter: tagsStepsPerCharacter })
  reading.current = budget
  const readers = new WeakSet<Node>()
  for (;;) {
    const pass: Pass = { readers, assumed: new WeakSet(), aside: MutableRef.make([]), again: MutableRef.make(false) }
    const found = placesIn(program, pass, lineAt)
    readAside(pass)
    const stopped = budget.stopped()
    if (stopped !== undefined) return unreadAt(stopped, { budget })
    if (!pass.again.current) {
      return TagsRead.cases.Read.make({
        found,
        steps: budget.steps(),
        deepest: budget.deepest(),
        nestedMost: budget.nestedMost()
      })
    }
  }
}

const spreadArguments = (argument: Node): ReadonlyArray<Node> =>
  counted(argument, [], () => {
    const value = unwrapped(argument)
    if (value.type === "SpreadElement") return O.toArray(child(value, "argument"))
    return value.type === "ArrayExpression" ? A.flatMap(nodes(value["elements"]), spreadArguments) : [argument]
  })

interface ReadingPlace {
  readonly node: Node
  readonly here: Env
  readonly lineAt: (offset: number) => number
  readonly isExpectation: (callee: Node) => boolean
}

function* callPlaces(input: ReadingPlace): Generator<ByHand> {
  const { node, here, lineAt, isExpectation } = input
  const carries = (inner: Node): boolean => holdsTagIn(inner, here)
  // Passing a tag directly, joined, in a list or record, or spread into the call all counts.
  const handed = A.flatMap(nodes(node["arguments"]), spreadArguments)
  for (const argument of handed) {
    if (carries(argument)) yield ByHand.make({ line: lineAt(argument.start), how: HowKind.Enum.Argument })
  }
  // `P.isTagged(x, "Text")` accepts unknown. A type's own guard or match checks the name against its cases.
  if (O.exists(child(node, "callee"), (called) => Held.$is("IsTagged")(heldOf(called, here)))) {
    yield ByHand.make({ line: lineAt(node.start), how: HowKind.Enum.IsTagged })
  }
  // An expectation compares the first value handed to expect and every value handed to its matchers.
  const compared = child(node, "callee").pipe(
    O.map(unwrapped),
    O.match({
      onNone: () => [],
      onSome: (callee) =>
        callee.type === syntaxNodeTypes.Identifier && nameOf(callee) === "expect"
          ? A.flatMap(A.take(nodes(node["arguments"]), 1), spreadArguments)
          : isExpectation(callee)
            ? handed
            : []
    })
  )
  for (const argument of compared) {
    if (namesTag(argument, here)) yield ByHand.make({ line: lineAt(argument.start), how: HowKind.Enum.Argument })
  }
  // A method of the tag itself: `x._tag.startsWith("Sav")`.
  const method = child(node, "callee").pipe(
    O.map(unwrapped),
    O.filter((callee) => callee.type === "MemberExpression")
  )
  if (O.exists(method, (callee) => O.exists(child(callee, "object"), carries))) {
    yield ByHand.make({ line: lineAt(node.start), how: HowKind.Enum.Method })
  }
}

const comparisonAt = (input: ReadingPlace): O.Option<ByHand> => {
  const { node, here, lineAt } = input
  const operator = node["operator"]
  if (!Comparison.is(operator)) return O.none()
  // A side may carry the tag itself or name it in a larger value, like a string interpolation.
  const tells = (inner: Node): boolean => holdsTagIn(inner, here) || namesTag(inner, here)
  return A.some(A.getSomes([child(node, "left"), child(node, "right")]), tells)
    ? O.some(ByHand.make({ line: lineAt(node.start), how: operator }))
    : O.none()
}

const readsTagKey = (input: ReadingPlace): boolean =>
  input.node["computed"] === true && O.exists(child(input.node, "property"), (inner) => holdsTagIn(inner, input.here))

function* placesAt(input: ReadingPlace): Generator<ByHand> {
  const { node, lineAt } = input
  if (node.type === "BinaryExpression") yield* O.toArray(comparisonAt(input))
  if (typeIs(node, ["CallExpression", "NewExpression"])) yield* callPlaces(input)
  // A record read by the tag: `({ Idle: stop, Saving: wait })[x._tag]`.
  if (node.type === "MemberExpression" && readsTagKey(input)) {
    yield ByHand.make({ line: lineAt(node.start), how: HowKind.Enum.Key })
  }
  if (node.type !== "ObjectExpression") return
  const tags = A.filter(
    nodes(node["properties"]),
    (property) => property.type === syntaxNodeTypes.Property && isTagKey(property, "key")
  )
  yield* Iterable.map(tags, (property) =>
    ByHand.make({ line: lineAt(property.start), how: HowKind.Enum.ObjectLiteral })
  )
}

/** One pass over a file: every node, each judged among the names of the function it is written in. */
const placesIn: {
  (pass: Pass, lineAt: (offset: number) => number): (program: Node) => ReadonlyArray<ByHand>
  (program: Node, pass: Pass, lineAt: (offset: number) => number): ReadonlyArray<ByHand>
} = dual(3, (program: Node, pass: Pass, lineAt: (offset: number) => number): ReadonlyArray<ByHand> => {
  const places = function* (): Generator<ByHand> {
    const isExpectation = expectations()
    const left: Array<{ readonly node: Node; readonly outer: Env }> = []
    const within: {
      (outer: Env): (node: Node) => void
      (node: Node, outer: Env): void
    } = dual(2, (node: Node, outer: Env): void => {
      for (const next of A.reverse(children(node))) left.push({ node: next, outer })
    })
    within(program, namesOf(program, pass, undefined))
    for (let at = left.pop(); at !== undefined && tick({ count: 1, at: at.node.start }); at = left.pop()) {
      const { node } = at
      const here = isFunction(node) ? insideOf(node, at.outer) : at.outer
      yield* placesAt({ node, here, lineAt, isExpectation })
      within(node, here)
    }
  }
  return A.fromIterable(places())
})

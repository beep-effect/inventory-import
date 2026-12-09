/**
 * The refs of one screen, read from its syntax tree: each `ref` an element is given, each function handed to
 * `useAtomSubscribe`, and whether it is the same value on every draw. The tree is the parser's plain data, read here as
 * records of unknown values. A name is judged by where the file binds it, never by how its line is written. Every
 * node walked, judgement, name followed and path compared spends the file's budget (`budget.ts`); the walks of the
 * tree keep their own list, so no file nests them past the stack; a file that needs more is refused at the place
 * being read, with the verdicts it would have had left unsaid, and so is one the scan or the parser refuses.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Data from "effect/Data"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as MutableRef from "effect/MutableRef"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { parseSync } from "oxc-parser"

import { $I } from "../../../internal/identity.ts"
import type { Stopped } from "./budget.ts"
import { Unread, budgetOf, parseFailure, refsStepsPerCharacter, scanSpent, scanStopped, unreadable } from "./budget.ts"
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
const reading = MutableRef.make(budgetOf({ length: 0, perCharacter: refsStepsPerCharacter }))
/** `read()` as one read inside another of the file being read, at `node`. */
const nestedIn: {
  <A>(fallback: A, read: () => A): (node: Node) => A
  <A>(node: Node, fallback: A, read: () => A): A
} = dual(3, <A>(node: Node, fallback: A, read: () => A): A => reading.current.within(node.start, fallback, read))
/** `judge()` as one judgement of the file being read that follows a name, at `node`. */
const following: {
  <A>(fallback: A, judge: () => A): (node: Node) => A
  <A>(node: Node, fallback: A, judge: () => A): A
} = dual(3, <A>(node: Node, fallback: A, judge: () => A): A => reading.current.following(node.start, fallback, judge))
/** Counts one step of the file being read. */
const tick = (options: { readonly count?: number; readonly at?: number }): boolean => reading.current.tick(options)

/** How a file binds a name. */
type Binding = Data.TaggedEnum<{
  /**
   * At the file's top level, or imported: made once. `hooks` says it is imported from a module of hooks
   * (`isHookModule`), `fn` is the function a top-level declaration is, `init` what a declaration gives it and `prop`
   * the key it is taken out by, `reassigned` says a function sets the name again (a `let` that holds what the last
   * draw gave it is made on every draw all the same), and `filled` holds each place under it a function writes into
   * (`refs[id] ??= …` writes into the whole record, `[]`; `big.a[id] = …` into `["a"]`): a cache by hand, whose
   * entries a draw made.
   */
  readonly Module: {
    readonly hooks: boolean
    readonly fn: O.Option<Node>
    readonly init: O.Option<Node>
    readonly prop: O.Option<string>
    readonly reassigned: boolean
    readonly filled: ReadonlyArray<ReadonlyArray<string>>
  }
  /** A parameter of a function (a component's props), or a name taken out of one in the parameter list. */
  readonly Param: { readonly prop: O.Option<string> }
  /**
   * The first parameter of a function handed to a list's `map`, `forEach`, `filter` or their kin: one element of
   * `list`, which is read in `listScopes`, the scopes the call is written in. `prop` is the key it is taken out by.
   */
  readonly Element: {
    readonly list: Node
    readonly listScopes: ReadonlyArray<Scope>
    readonly prop: O.Option<string>
  }
  /** A function declared inside another function: made again each time that one runs. */
  readonly InnerFunction: {}
  /**
   * A `const`, `let` or `var` inside a function: `init` is what it is given, `prop` the key when it is taken out of it,
   * `also` what the function assigns it afterwards (`r = refs`).
   */
  readonly Inner: {
    readonly init: O.Option<Node>
    readonly prop: O.Option<string>
    readonly also: ReadonlyArray<Node>
  }
}>
const Binding = Data.taggedEnum<Binding>()
const isModule = Binding.$is("Module")

/** The names one function (or the file) binds. */
type Scope = Readonly<Record<string, Binding>>

/** The names a pattern binds, each with the key it is taken out by when the pattern takes an object apart. */
const namesIn = (pattern: Node): ReadonlyArray<{ readonly name: string; readonly prop: O.Option<string> }> =>
  nestedIn(pattern, [], () => namesInNow(pattern))
const namesInNow = (pattern: Node): ReadonlyArray<{ readonly name: string; readonly prop: O.Option<string> }> => {
  if (pattern.type === syntaxNodeTypes.Identifier) return [{ name: nameOf(pattern), prop: O.none() }]
  if (pattern.type === "AssignmentPattern")
    return O.match(child(pattern, "left"), { onNone: () => [], onSome: namesIn })
  if (pattern.type === "RestElement") {
    return O.match(child(pattern, "argument"), { onNone: () => [], onSome: namesIn })
  }
  if (pattern.type === "ArrayPattern") return A.flatMap(nodes(pattern["elements"]), namesIn)
  if (pattern.type === "ObjectPattern") {
    return A.flatMap(nodes(pattern["properties"]), (property) => {
      if (property.type === "RestElement") return namesIn(property)
      const key = O.map(child(property, "key"), nameOf)
      return O.match(child(property, "value"), {
        onNone: () => [],
        onSome: (value) => A.map(namesIn(value), (found) => ({ name: found.name, prop: key }))
      })
    })
  }
  // `(props: Props)` with a type, as the parser wraps a parameter that has an accessibility modifier.
  return O.match(child(pattern, "parameter"), { onNone: () => [], onSome: namesIn })
}

/**
 * Every node of a function's body, not looking inside the functions written in it, that `keep` holds, in the order
 * written: a step each, walked by a list of the nodes left, never by a call inside a call.
 */
const ownNodes: {
  (keep: (node: Node) => boolean): (body: Node) => ReadonlyArray<Node>
  (body: Node, keep: (node: Node) => boolean): ReadonlyArray<Node>
} = dual(2, (body: Node, keep: (node: Node) => boolean): ReadonlyArray<Node> =>
  A.filter(
    Iterable.takeWhile(functionBodyNodes(body), (node) => tick({ count: 1, at: node.start })),
    keep
  )
)

/** Every declaration a function's body holds, not looking inside the functions written in it. */
const declarationsIn = (body: Node): ReadonlyArray<Node> =>
  ownNodes(body, (node) => typeIs(node, ["VariableDeclaration", "FunctionDeclaration"]))

const bind = (entries: ReadonlyArray<readonly [string, Binding]>): Scope => R.fromEntries(entries)

/** A list a function is handed to as the callback of its `map` (or kin), and the scopes that call is written in. */
interface ElementOf {
  readonly list: Node
  readonly listScopes: ReadonlyArray<Scope>
}

/** What one function binds: its parameters (the first an element of the list it maps over), and what its body declares. */
const scopeOf: {
  (options: { readonly element?: O.Option<ElementOf> }): (fn: Node) => Scope
  (fn: Node, options: { readonly element?: O.Option<ElementOf> }): Scope
} = dual(2, (fn: Node, { element = O.none() }: { readonly element?: O.Option<ElementOf> }): Scope => {
  // What the function assigns its own names after declaring them: `r = refs` makes `r` another name for `refs`.
  const assignments = O.match(child(fn, "body"), {
    onNone: (): ReadonlyArray<Node> => [],
    onSome: (body) =>
      ownNodes(
        body,
        (node) =>
          node.type === "AssignmentExpression" &&
          child(node, "left").pipe(
            O.map(unwrapped),
            O.exists((left) => left.type === syntaxNodeTypes.Identifier)
          )
      )
  })
  const assignedTo = (name: string): ReadonlyArray<Node> =>
    A.flatMap(assignments, (assignment) =>
      tick({}) &&
      child(assignment, "left").pipe(
        O.map(unwrapped),
        O.exists((left) => nameOf(left) === name)
      )
        ? O.toArray(child(assignment, "right"))
        : []
    )
  return bind([
    ...A.flatMap(nodes(fn["params"]), (param, index) =>
      A.map(namesIn(param), (found): readonly [string, Binding] =>
        index === 0 && O.isSome(element)
          ? [
              found.name,
              Binding.Element({ list: element.value.list, listScopes: element.value.listScopes, prop: found.prop })
            ]
          : [found.name, Binding.Param({ prop: found.prop })]
      )
    ),
    ...O.match(child(fn, "body"), {
      onNone: () => [],
      onSome: (body) =>
        A.flatMap(declarationsIn(body), (declaration): ReadonlyArray<readonly [string, Binding]> => {
          if (declaration.type === "FunctionDeclaration") {
            return O.match(child(declaration, "id"), {
              onNone: () => [],
              onSome: (id) => [[nameOf(id), Binding.InnerFunction()] as const]
            })
          }
          return A.flatMap(nodes(declaration["declarations"]), (declarator) =>
            O.match(child(declarator, "id"), {
              onNone: () => [],
              onSome: (id) =>
                A.map(
                  namesIn(id),
                  (found) =>
                    [
                      found.name,
                      Binding.Inner({
                        init: child(declarator, "init"),
                        prop: found.prop,
                        also: assignedTo(found.name)
                      })
                    ] as const
                )
            })
          )
        })
    })
  ])
})

const wrappers = [
  "TSAsExpression",
  "TSNonNullExpression",
  "TSSatisfiesExpression",
  "TSTypeAssertion",
  "ParenthesizedExpression"
]

/** The value under the wrappers that do not change it: a type assertion, a non-null mark, parentheses. A step each. */
const unwrapped = (node: Node): Node => {
  let inner = node
  while (A.contains(wrappers, inner.type) && tick({})) {
    const next = child(inner, "expression")
    if (O.isNone(next)) return inner
    inner = next.value
  }
  return inner
}

/** A member read (`a.b.c`): the name it starts from and each property after it, a step each. */
const memberOf = (node: Node): O.Option<{ readonly root: Node; readonly path: ReadonlyArray<string> }> => {
  if (node.type !== "MemberExpression") return O.none()
  const properties = A.unfold(O.some(node), (member) => {
    if (O.isNone(member) || !tick({})) return O.none()
    const property = child(member.value, "property").pipe(
      O.map(nameOf),
      O.getOrElse(() => "")
    )
    const object = O.map(child(member.value, "object"), unwrapped)
    const next = O.filter(object, (inner) => inner.type === "MemberExpression")
    return O.some([{ property, root: O.isNone(next) ? object : O.none() }, next])
  })
  return O.flatMap(A.last(properties), ({ root }) =>
    O.map(root, (node) => ({ root: node, path: A.reverse(A.map(properties, (part) => part.property)) }))
  )
}

/** What a scope chain says of a name, with the depth of the scope that binds it (0 is the file's top level). */
const lookUpAt: {
  (name: string): (scopes: ReadonlyArray<Scope>) => O.Option<{ readonly binding: Binding; readonly at: number }>
  (scopes: ReadonlyArray<Scope>, name: string): O.Option<{ readonly binding: Binding; readonly at: number }>
} = dual(
  2,
  (scopes: ReadonlyArray<Scope>, name: string): O.Option<{ readonly binding: Binding; readonly at: number }> =>
    !tick({ count: scopes.length })
      ? O.none()
      : O.flatMap(
          A.findLastIndex(scopes, (scope) => R.has(scope, name)),
          (at) =>
            O.flatMap(O.fromUndefinedOr(scopes[at]), (scope) =>
              O.map(R.get(scope, name), (binding) => ({ binding, at }))
            )
        )
)

const lookUp: {
  (name: string): (scopes: ReadonlyArray<Scope>) => O.Option<Binding>
  (scopes: ReadonlyArray<Scope>, name: string): O.Option<Binding>
} = dual(2, (scopes: ReadonlyArray<Scope>, name: string): O.Option<Binding> =>
  O.map(lookUpAt(scopes, name), (found) => found.binding)
)

/** The name a call is made by: `useRef` in `useRef(null)` and in `React.useRef(null)`. */
const calleeName = (callee: Node): string =>
  callee.type === "MemberExpression"
    ? child(callee, "property").pipe(
        O.map(nameOf),
        O.getOrElse(() => "")
      )
    : nameOf(callee)

const namedAsHook = (name: string): boolean => /^use[A-Z0-9]/.test(name)

/** The modules whose `use…` exports are hooks wherever they are imported: React's and the atoms' bindings. */
const hookLibraries = ["react", "react-dom", "@effect/atom-react"]

/**
 * The modules whose `use…` exports are hooks: React's, the atoms' bindings, a module the repository names as one of
 * hooks (`hookModules`, each by its exact specifier: the vendored kit's hooks, a package's `*.hook.ts` export; or by
 * a package's pattern key of hooks, `@inventory/review/*.hook`, which every specifier with its start and its end
 * matches), and a file of ours named `*.hook.ts` imported by its path. A `use…` name from anywhere else, a module that
 * merely sits in a `hooks` or `components` folder among them, is only a name: what it gives is judged as any other
 * call's answer.
 */
const isHookModule =
  (hookModules: ReadonlyArray<string>) =>
  (source: string): boolean =>
    A.contains(hookLibraries, source) ||
    A.some(hookModules, (module) => {
      const [start = "", end, ...more] = Str.split("*")(module)
      return P.isUndefined(end) || A.isReadonlyArrayNonEmpty(more)
        ? module === source
        : source.length >= start.length + end.length && Str.startsWith(start)(source) && Str.endsWith(end)(source)
    }) ||
    (Str.startsWith(".")(source) && /\.hook(\.tsx?)?$/.test(source))

/**
 * True for a call of a hook (`useRef(null)`, `useAtomValue(scope)`, `React.useRef()`, `AtomReact.useAtomValue(x)`): a
 * `use…` name imported, by name or through a namespace, from a module of hooks. What it holds, it holds across draws.
 */
const isHookCall: {
  (scopes: ReadonlyArray<Scope>): (node: Node) => boolean
  (node: Node, scopes: ReadonlyArray<Scope>): boolean
} = dual(
  2,
  (node: Node, scopes: ReadonlyArray<Scope>): boolean =>
    node.type === "CallExpression" &&
    O.exists(child(node, "callee"), (called) => {
      const callee = unwrapped(called)
      if (!namedAsHook(calleeName(callee))) return false
      const root = callee.type === "MemberExpression" ? O.map(memberOf(callee), (found) => found.root) : O.some(callee)
      return O.exists(
        root,
        (name) =>
          name.type === syntaxNodeTypes.Identifier &&
          O.exists(lookUp(scopes, nameOf(name)), (binding) => isModule(binding) && binding.hooks)
      )
    })
)

/**
 * Whether a handed value is steady, a prop, or refused
 *
 * **Details**
 *
 * What a value handed to a ref (or to a subscription) is: steady, a prop the caller decides, or refused with why.
 *
 * @category models
 */
export const Verdict = S.Union([
  S.Struct({ kind: S.tag("Steady") }),
  S.Struct({ kind: S.tag("Prop"), name: S.String }),
  S.Struct({ kind: S.tag("Refused"), why: S.String })
]).pipe(
  S.toTaggedUnion("kind"),
  $I.annotate("RefCallbackVerdict", { description: "Whether a handed value is steady, a prop, or refused" })
)
export type Verdict = typeof Verdict.Type
export declare namespace Verdict {
  /**
   * The encoded value of `Verdict`, written out.
   *
   * @category models
   */
  export type Encoded =
    | { readonly kind: "Steady" }
    | { readonly kind: "Prop"; readonly name: string }
    | { readonly kind: "Refused"; readonly why: string }
}

const steady: Verdict = Verdict.cases.Steady.make({})
const refused = (why: string): Verdict => Verdict.cases.Refused.make({ why })

/** How many names deep a value is followed; past it, nothing is shown steady, so it is refused. */
const maxDepth = 8
const tooDeep = refused(`followed more than ${maxDepth} names deep: hand the ref a name the file binds nearer to it`)

/** The list methods whose callback is given one element at a time: `rows.map(fn)` and `A.map(rows, fn)`. */
const iterators = [
  "map",
  "flatMap",
  "forEach",
  "filter",
  "filterMap",
  "find",
  "findFirst",
  "findLast",
  "findIndex",
  "findLastIndex",
  "some",
  "every"
]

/** A list method's callback and its list: the method's object and its first argument, or its two arguments. */
const iteratorCallback = ({
  call,
  callee
}: {
  readonly call: Node
  readonly callee: Node
}): O.Option<{ readonly fn: Node; readonly list: Node }> => {
  const [first, second] = nodes(call["arguments"])
  if (first !== undefined && isFunction(first)) {
    return O.map(child(callee, "object"), (list) => ({ fn: first, list }))
  }
  return first !== undefined && second !== undefined && isFunction(second)
    ? O.some({ fn: second, list: first })
    : O.none()
}

/** The callback a call hands each element of a list to, and that list: `rows.map(fn)` and `A.map(rows, fn)`. */
const elementCallback = (call: Node): O.Option<{ readonly fn: Node; readonly list: Node }> => {
  if (call.type !== "CallExpression") return O.none()
  return O.flatMap(child(call, "callee"), (called) => {
    const callee = unwrapped(called)
    if (callee.type !== "MemberExpression" || !A.contains(iterators, calleeName(callee))) return O.none()
    return iteratorCallback({ call, callee })
  })
}

/** A literal, `undefined` or `this`: a value that is the same on every draw. */
const isSteadyValue = (node: Node): boolean =>
  node.type === syntaxNodeTypes.Literal ||
  (node.type === syntaxNodeTypes.Identifier && nameOf(node) === "undefined") ||
  node.type === "ThisExpression"

/** A name read with the keys after it, in the scopes it is written in, and the place read under it. */
interface NameRead {
  readonly name: string
  readonly path: ReadonlyArray<string>
  readonly scopes: ReadonlyArray<Scope>
  readonly depth: number
  readonly readPath: ReadonlyArray<string>
}

/** A module variable: steady, unless a function sets it again or fills the place read in it. */
const moduleVerdict = ({
  name,
  binding,
  readPath
}: {
  readonly name: string
  readonly binding: { readonly reassigned: boolean; readonly filled: ReadonlyArray<ReadonlyArray<string>> }
  readonly readPath: ReadonlyArray<string>
}): Verdict => {
  if (binding.reassigned) {
    return refused(`${name} is a module variable a function sets again: it holds what the last draw gave it`)
  }
  // Only a write into the place read, or into what holds it, or under it: `a[id] = …` leaves `b.lead` alone.
  return A.some(binding.filled, (written) => overlaps(written, readPath))
    ? refused(`${name} is a module record a function fills in place: a cache by hand, holding what a draw made`)
    : steady
}

/** What a caller hands down is the caller's to keep steady, at any depth: every place that hands it is judged. */
const paramVerdict = ({
  prop: given,
  path
}: {
  readonly prop: O.Option<string>
  readonly path: ReadonlyArray<string>
}): Verdict => {
  const prop = O.getOrElse(given, () => path[0] ?? "")
  return O.isSome(given) || A.isReadonlyArrayNonEmpty(path) ? Verdict.cases.Prop.make({ name: prop }) : steady
}

/** One element of a list is as steady as the list: a list made in the draw makes what it holds in the draw. */
const elementVerdict = ({
  name,
  list,
  listScopes,
  depth
}: {
  readonly name: string
  readonly list: Node
  readonly listScopes: ReadonlyArray<Scope>
  readonly depth: number
}): Verdict => {
  const from = judge(list, listScopes, { depth: depth + 1 })
  return Verdict.guards.Refused(from) ? refused(`${name} is an element of a list: ${from.why}`) : from
}

/**
 * A ref object's `.current` is what it held when the draw read it; `useRef` is for a DOM node, never a function kept
 * across draws by hand.
 */
const hookVerdict = ({
  name,
  path,
  prop
}: {
  readonly name: string
  readonly path: ReadonlyArray<string>
  readonly prop: O.Option<string>
}): Verdict => {
  const current = A.contains(path, "current") || O.exists(prop, (key) => key === "current")
  return current
    ? refused(`${name} reads .current of a useRef during the draw: useRef holds a DOM node, never a function`)
    : steady
}

/** Another name for something else (`const actions = props.actions`, `const { attach } = region`). */
const aliasVerdict = ({
  init,
  where,
  depth,
  prop
}: {
  readonly init: Node
  readonly where: ReadonlyArray<Scope>
  readonly depth: number
  readonly prop: O.Option<string>
}): Verdict => {
  const from = judge(init, where, { depth: depth + 1 })
  // Taken out of the props: the prop's own name is the one a caller writes.
  return Verdict.guards.Prop(from) && O.isSome(prop) && init.type === syntaxNodeTypes.Identifier
    ? Verdict.cases.Prop.make({ name: prop.value })
    : from
}

/** A function or an object written as a name's value inside the component: new on every draw. */
const madeInDraw = ({ name, init }: { readonly name: string; readonly init: Node }): O.Option<Verdict> => {
  if (typeIs(init, ["ArrowFunctionExpression", "FunctionExpression"])) {
    return O.some(refused(`${name} is a function made inside the component: a new one on every draw`))
  }
  return init.type === "ObjectExpression"
    ? O.some(refused(`${name} is an object made inside the component: what it holds is new on every draw`))
    : O.none()
}

/** A call of a helper this file declares, judged by what it returns. */
const helperVerdict = ({
  name,
  init,
  where,
  depth
}: {
  readonly name: string
  readonly init: Node
  readonly where: ReadonlyArray<Scope>
  readonly depth: number
}): Verdict => {
  const from = judgeCall(init, where, depth + 1)
  return Verdict.guards.Refused(from) ? refused(`${name} is given ${from.why}`) : from
}

/** What a name declared inside the component is given, read where it is declared. */
const initVerdict = ({
  name,
  path,
  prop,
  init,
  where,
  depth
}: {
  readonly name: string
  readonly path: ReadonlyArray<string>
  readonly prop: O.Option<string>
  readonly init: Node
  readonly where: ReadonlyArray<Scope>
  readonly depth: number
}): Verdict => {
  if (isHookCall(init, where)) return hookVerdict({ name, path, prop })
  if (typeIs(init, ["Identifier", "MemberExpression"])) return aliasVerdict({ init, where, depth, prop })
  const made = madeInDraw({ name, init })
  if (O.isSome(made)) return made.value
  if (init.type === "CallExpression" && isLocalHelperCall(init, where))
    return helperVerdict({ name, init, where, depth })
  return refused(`${name} is made inside the component from a call or an expression, again on every draw`)
}

/** A `const`, `let` or `var` inside the component: judged by what it is given, where it is declared. */
const innerVerdict = ({
  read,
  at,
  binding
}: {
  readonly read: NameRead
  readonly at: number
  readonly binding: { readonly init: O.Option<Node>; readonly prop: O.Option<string> }
}): Verdict => {
  const { name, path, scopes, depth } = read
  if (O.isNone(binding.init)) return refused(`${name} is declared inside the component with no value`)
  const init = unwrapped(binding.init.value)
  // What it is given is read where it is declared.
  const where = A.take(scopes, at + 1)
  return initVerdict({ name, path, prop: binding.prop, init, where, depth })
}

/** How a name is bound, judged: a module's, an inner function, a parameter, a list's element or an inner value. */
const judgeBinding = ({
  read,
  at,
  binding
}: {
  readonly read: NameRead
  readonly at: number
  readonly binding: Binding
}): Verdict => {
  const { name, path, depth } = read
  if (isModule(binding)) return moduleVerdict({ name, binding, readPath: read.readPath })
  if (Binding.$is("InnerFunction")(binding)) {
    return refused(`${name} is a function declared inside the component: made again on every draw`)
  }
  if (Binding.$is("Param")(binding)) return paramVerdict({ prop: binding.prop, path })
  if (depth > maxDepth) return tooDeep
  if (Binding.$is("Element")(binding)) {
    return elementVerdict({ name, list: binding.list, listScopes: binding.listScopes, depth })
  }
  return innerVerdict({ read, at, binding })
}

/** A name, read in the scopes it is written in; one the file does not bind is a global. */
const judgeName = (read: NameRead): Verdict =>
  O.match(lookUpAt(read.scopes, read.name), {
    // Not bound in the file: a global.
    onNone: () => steady,
    onSome: ({ at, binding }): Verdict => judgeBinding({ read, at, binding })
  })

/** Judges a value in the scopes it is written in, innermost last. */
const judge: {
  (scopes: ReadonlyArray<Scope>, options: { readonly depth?: number }): (value: Node) => Verdict
  (value: Node, scopes: ReadonlyArray<Scope>, options: { readonly depth?: number }): Verdict
} = dual(3, (value: Node, scopes: ReadonlyArray<Scope>, { depth = 0 }: { readonly depth?: number }): Verdict =>
  following(value, steady, () => judgeNow(value, scopes, depth))
)
const judgeNow: {
  (scopes: ReadonlyArray<Scope>, depth: number): (value: Node) => Verdict
  (value: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict
} = dual(3, (value: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict => {
  const node = unwrapped(value)
  if (typeIs(node, ["ArrowFunctionExpression", "FunctionExpression"])) {
    return refused("a function written where it is handed over is a new function on every draw")
  }
  if (typeIs(node, ["ConditionalExpression", "LogicalExpression"])) {
    return refused("a ref switched on and off by a condition is an effect on that condition under another name")
  }
  if (node.type === "CallExpression") return judgeCall(node, scopes, depth)
  if (isSteadyValue(node)) return steady
  // The place read under its name, as far as its keys are written out: `["lead"]` in `b.lead`, `[]` in `refs[id]`.
  const readPath = A.head(placesOf(node)).pipe(
    O.map((place) => place.path),
    O.getOrElse((): ReadonlyArray<string> => [])
  )
  if (node.type === syntaxNodeTypes.Identifier)
    return judgeName({ name: nameOf(node), path: [], scopes, depth, readPath })
  return O.match(memberOf(node), {
    onNone: () => refused("not a name: give the ref a module-level function, or one an atom or a hook holds"),
    onSome: ({ path, root }) =>
      root.type === syntaxNodeTypes.Identifier
        ? judgeName({ name: nameOf(root), path, scopes, depth, readPath })
        : root.type === "ThisExpression"
          ? steady
          : judge(root, scopes, { depth: depth + 1 })
  })
})

/** The function this file declares at its top level that a call calls by name, if it does. */
const localFunction: {
  (scopes: ReadonlyArray<Scope>): (call: Node) => O.Option<Node>
  (call: Node, scopes: ReadonlyArray<Scope>): O.Option<Node>
} = dual(2, (call: Node, scopes: ReadonlyArray<Scope>): O.Option<Node> =>
  O.flatMap(child(call, "callee"), (called) => {
    const callee = unwrapped(called)
    if (callee.type !== syntaxNodeTypes.Identifier) return O.none()
    return O.flatMap(lookUp(scopes, nameOf(callee)), (binding) => (isModule(binding) ? binding.fn : O.none()))
  })
)

/** True for a call, by a `use…` name, of a function this file declares: what it returns is judged where it is written. */
const isLocalHelperCall: {
  (scopes: ReadonlyArray<Scope>): (call: Node) => boolean
  (call: Node, scopes: ReadonlyArray<Scope>): boolean
} = dual(
  2,
  (call: Node, scopes: ReadonlyArray<Scope>): boolean =>
    O.exists(child(call, "callee"), (callee) => namedAsHook(calleeName(unwrapped(callee)))) &&
    O.isSome(localFunction(call, scopes))
)

/**
 * Judges a call's answer. A hook's holds across draws. Anything else answers anew on every draw, a function named
 * `use…` that is not a hook among them: one this file declares is judged by what it returns.
 */
const judgeCall: {
  (scopes: ReadonlyArray<Scope>, depth: number): (call: Node) => Verdict
  (call: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict
} = dual(3, (call: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict =>
  following(call, steady, () => judgeCallNow(call, scopes, depth))
)
const judgeCallNow: {
  (scopes: ReadonlyArray<Scope>, depth: number): (call: Node) => Verdict
  (call: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict
} = dual(3, (call: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict => {
  if (isHookCall(call, scopes)) return steady
  const name = child(call, "callee").pipe(
    O.map((callee) => calleeName(unwrapped(callee))),
    O.getOrElse(() => "")
  )
  if (!namedAsHook(name)) {
    return refused("a call makes its answer again on every draw (a function returned from a call, `.bind`)")
  }
  return O.match(localFunction(call, scopes), {
    onNone: () =>
      refused(
        `${name} is named as a hook but is not one from react, @effect/atom-react or a module of hooks: its answer is new on every draw`
      ),
    onSome: (fn) => {
      const from = depth > maxDepth ? tooDeep : judgeReturns(fn, scopes, depth + 1)
      return Verdict.guards.Refused(from) ? refused(`${name} is not a hook, and what it returns: ${from.why}`) : from
    }
  })
})

/** Judges what a function this file declares returns, in its own scope over the file's top level. */
const judgeReturns: {
  (scopes: ReadonlyArray<Scope>, depth: number): (fn: Node) => Verdict
  (fn: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict
} = dual(3, (fn: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict =>
  following(fn, steady, () => judgeReturnsNow(fn, scopes, depth))
)
const judgeReturnsNow: {
  (scopes: ReadonlyArray<Scope>, depth: number): (fn: Node) => Verdict
  (fn: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict
} = dual(3, (fn: Node, scopes: ReadonlyArray<Scope>, depth: number): Verdict => {
  const own = A.append(A.take(scopes, 1), scopeOf(fn, {}))
  const answers = O.match(child(fn, "body"), {
    onNone: () => [],
    onSome: (body) =>
      body.type === "BlockStatement"
        ? A.filterMap(
            ownNodes(body, (node) => node.type === "ReturnStatement"),
            Filter.fromPredicateOption((returned) => child(returned, "argument"))
          )
        : [body]
  })
  const verdicts = A.map(answers, (answer) => judge(answer, own, { depth: depth }))
  const first = O.getOrElse(
    A.findFirst(verdicts, (verdict) => !Verdict.guards.Steady(verdict)),
    () => steady
  )
  return Verdict.guards.Prop(first) ? refused("it hands back what it is given") : first
})

/**
 * What functions do to the names of the file's top level: set them again, or write into what they hold (`filledAt`:
 * each place under a name a function writes into, `[]` for the whole of it).
 */
interface Written {
  readonly reassigned: ReadonlyArray<string>
  readonly filledAt: (name: string) => ReadonlyArray<ReadonlyArray<string>>
}

/**
 * The names the file's top level binds, each with whether it is imported from a module of hooks or the function it
 * declares, and what functions do to it.
 */
const topLevel: {
  (written: Written, hookModules: ReadonlyArray<string>): (program: Node) => Scope
  (program: Node, written: Written, hookModules: ReadonlyArray<string>): Scope
} = dual(3, (program: Node, written: Written, hookModules: ReadonlyArray<string>): Scope =>
  bind(
    A.flatMap(nodes(program["body"]), (statement): ReadonlyArray<readonly [string, Binding]> => {
      const declared = O.getOrElse(child(statement, "declaration"), () => statement)
      const filled = written.filledAt
      if (declared.type === "ImportDeclaration") {
        const source = O.flatMap(child(declared, "source"), (literal) => O.liftPredicate(literal["value"], P.isString))
        const hooks = O.exists(source, isHookModule(hookModules))
        return A.map(nodes(declared["specifiers"]), (specifier) => {
          const name = child(specifier, "local").pipe(
            O.map(nameOf),
            O.getOrElse(() => "")
          )
          return [
            name,
            Binding.Module({
              hooks,
              fn: O.none(),
              init: O.none(),
              prop: O.none(),
              reassigned: false,
              filled: filled(name)
            })
          ] as const
        })
      }
      if (declared.type === "VariableDeclaration") {
        const constant = declared["kind"] === "const"
        return A.flatMap(nodes(declared["declarations"]), (declarator) =>
          O.match(child(declarator, "id"), {
            onNone: () => [],
            onSome: (id) =>
              A.map(namesIn(id), (found): readonly [string, Binding] => [
                found.name,
                Binding.Module({
                  hooks: false,
                  fn: child(declarator, "init").pipe(O.map(unwrapped), O.filter(isFunction)),
                  init: child(declarator, "init"),
                  prop: found.prop,
                  reassigned: !constant && A.contains(written.reassigned, found.name),
                  filled: filled(found.name)
                })
              ])
          })
        )
      }
      return O.match(child(declared, "id"), {
        onNone: () => [],
        onSome: (id) => [
          [
            nameOf(id),
            Binding.Module({
              hooks: false,
              fn: O.liftPredicate(declared, isFunction),
              init: O.none(),
              prop: O.none(),
              reassigned: false,
              filled: filled(nameOf(id))
            })
          ] as const
        ]
      })
    })
  )
)

/**
 * A place a value is read from or written into: the name it starts from and the keys after it, as far as they are
 * written out. `open` says a key after them is not (`refs[id]`, `big[k].x`): what is past it may be any place.
 */
interface Place {
  readonly root: string
  readonly path: ReadonlyArray<string>
  readonly open: boolean
}

/** A member's key when it is written out: `a` in `x.a`, `"a"` in `x["a"]`, `0` in `x[0]`; none in `x[id]`. */
const writtenKey = (member: Node): O.Option<string> =>
  member["computed"] === true
    ? O.flatMap(child(member, "property"), (key) =>
        key.type === syntaxNodeTypes.Literal && (P.isString(key["value"]) || P.isNumber(key["value"]))
          ? O.some(`${key["value"]}`)
          : O.none()
      )
    : O.map(child(member, "property"), nameOf)

const placeExpression = (value: Node): Node => {
  let bare = value
  for (;;) {
    const node = bare.type === "ChainExpression" ? O.getOrElse(child(bare, "expression"), () => bare) : bare
    const inner = unwrapped(node)
    if (inner === bare) break
    bare = inner
  }
  return bare
}

/**
 * The places a value stands for: a name (`refs`), a member read (`big.a`, `Object["assign"]`, `refs[id]`), either
 * side of `??`, `||` and `&&` (`refs ?? {}`), and either branch of a choice. Anything else is a value made there.
 */
const placesOf = (value: Node): ReadonlyArray<Place> => {
  const walk = function* () {
    // What is left to read, each with the keys read after it, the nearest first: walked by a list, a step each.
    const pending: Array<{ readonly node: Node; readonly after: KeysAfter }> = [{ node: value, after: undefined }]
    for (let at = pending.pop(); at !== undefined && tick({}); at = pending.pop()) {
      const bare = placeExpression(at.node)
      const after = at.after
      const push = (...keys: ReadonlyArray<string>): void => {
        for (const key of A.reverse(keys))
          for (const next of O.toArray(child(bare, key))) pending.push({ node: next, after })
      }
      if (bare.type === syntaxNodeTypes.Identifier) yield keyed(nameOf(bare), after)
      else if (bare.type === "LogicalExpression") push("left", "right")
      else if (bare.type === "ConditionalExpression") push("consequent", "alternate")
      else if (bare.type === "MemberExpression") {
        const object = child(bare, "object")
        O.match(object, {
          onNone: () => undefined,
          onSome: (node) => {
            pending.push({ node, after: { key: writtenKey(bare), next: after } })
          }
        })
      }
    }
  }
  return A.fromIterable(walk())
}

/** The keys read after a value, the nearest first: none in `x[id]`. */
type KeysAfter = { readonly key: O.Option<string>; readonly next: KeysAfter } | undefined

/** The place a name stands for with `after` read from it: open from the first key not written out. */
const keyed: {
  (after: KeysAfter): (root: string) => Place
  (root: string, after: KeysAfter): Place
} = dual(2, (root: string, after: KeysAfter): Place => {
  const keys = A.unfold(after, (next) =>
    next === undefined || !tick({}) ? O.none() : O.some([next.key, O.isNone(next.key) ? undefined : next.next])
  )
  return { root, path: A.getSomes(keys), open: O.exists(A.last(keys), O.isNone) }
})

/** A place followed by more keys: `base` then `prop` (a key a pattern took it out by) then `rest`'s keys. */
const extended: {
  (prop: O.Option<string>, rest: Place): (base: Place) => Place
  (base: Place, prop: O.Option<string>, rest: Place): Place
} = dual(3, (base: Place, prop: O.Option<string>, rest: Place): Place => {
  if (base.open) return base
  const withProp = O.match(prop, { onNone: () => base, onSome: (key) => ({ ...base, path: A.append(base.path, key) }) })
  return { root: withProp.root, path: A.appendAll(withProp.path, rest.path), open: rest.open }
})

/** True when `path` begins with `prefix`: each key compared is a step. */
const startsWith: {
  (prefix: ReadonlyArray<string>): (path: ReadonlyArray<string>) => boolean
  (path: ReadonlyArray<string>, prefix: ReadonlyArray<string>): boolean
} = dual(
  2,
  (path: ReadonlyArray<string>, prefix: ReadonlyArray<string>): boolean =>
    tick({ count: prefix.length + 1 }) &&
    prefix.length <= path.length &&
    A.every(prefix, (key, index) => path[index] === key)
)

/** True when a write into one place reaches what the other holds: one is the other, holds it, or is held by it. */
const overlaps: {
  (read: ReadonlyArray<string>): (written: ReadonlyArray<string>) => boolean
  (written: ReadonlyArray<string>, read: ReadonlyArray<string>): boolean
} = dual(
  2,
  (written: ReadonlyArray<string>, read: ReadonlyArray<string>): boolean =>
    startsWith(read, written) || startsWith(written, read)
)

/**
 * Each path once, in the order found; none once the budget is spent. Two paths are the same when their keys are, each
 * key written after its length, so no two paths share a spelling: one look each, where comparing every pair grew with
 * the square of the writes into one record.
 */
const samePathsOnce = (paths: ReadonlyArray<ReadonlyArray<string>>): ReadonlyArray<ReadonlyArray<string>> => {
  const unique = function* (): Generator<Result.Result<ReadonlyArray<string>, void>> {
    const seen = MutableHashSet.empty<string>()
    for (const path of paths) {
      if (!tick({ count: path.length + 1 })) {
        yield Result.fail(undefined)
        return
      }
      const spelled = A.join(
        A.map(path, (key) => `${key.length}:${key}`),
        ""
      )
      if (MutableHashSet.has(seen, spelled)) continue
      MutableHashSet.add(seen, spelled)
      yield Result.succeed(path)
    }
  }
  return Result.getOrElse(Result.all(unique()), A.empty)
}

/** A value assigned to a top-level name somewhere in the file (`r = refs`), with the scopes it is written in. */
interface TopAssigned {
  readonly name: string
  readonly value: Node
  readonly scopes: ReadonlyArray<Scope>
}

/** How many other names a place is followed through to the top level. */
const maxAliases = 8

/**
 * The places at the file's top level (or a global's, `Object`) a place stands for. A top-level name is itself and
 * whatever it was given or assigned (`const shared = kept`, `const b = big.b`, `const { assign } = Object`); a name
 * inside a function is what it was given or assigned (`const r = refs`, `r = refs`, `const r = refs ?? {}`), followed
 * to the top; a parameter or an element of a list stands for no place of the file. Only what is the same object is
 * followed: `const a = big.a` is `big`'s place `["a"]`, never `big` itself, so a write into `a` reaches `big.a` and
 * not `big.b`.
 */
const resolved: {
  (
    scopes: ReadonlyArray<Scope>,
    topAssigned: ReadonlyArray<TopAssigned>,
    options: { readonly depth?: number; readonly followed?: ReadonlyArray<string> }
  ): (place: Place) => ReadonlyArray<Place>
  (
    place: Place,
    scopes: ReadonlyArray<Scope>,
    topAssigned: ReadonlyArray<TopAssigned>,
    options: { readonly depth?: number; readonly followed?: ReadonlyArray<string> }
  ): ReadonlyArray<Place>
} = dual(
  4,
  (
    place: Place,
    scopes: ReadonlyArray<Scope>,
    topAssigned: ReadonlyArray<TopAssigned>,
    { depth = 0, followed = [] }: { readonly depth?: number; readonly followed?: ReadonlyArray<string> }
  ): ReadonlyArray<Place> =>
    reading.current.following(undefined, [], () =>
      O.match(lookUpAt(scopes, place.root), {
        onNone: () => [place],
        onSome: ({ at, binding }): ReadonlyArray<Place> => {
          // A name already followed on this path (`cache = cache ?? make()`) adds nothing new: following it again would
          // branch once per such assignment at every step, which grew without bound on a lazily filled module variable.
          const key = `${at}:${place.root}`
          if (depth > maxAliases || A.contains(followed, key)) return isModule(binding) ? [place] : []
          const where = A.take(scopes, at + 1)
          const through: {
            (sourceScopes: ReadonlyArray<Scope>, prop: O.Option<string>): (source: Node) => ReadonlyArray<Place>
            (source: Node, sourceScopes: ReadonlyArray<Scope>, prop: O.Option<string>): ReadonlyArray<Place>
          } = dual(3, (source: Node, sourceScopes: ReadonlyArray<Scope>, prop: O.Option<string>) =>
            A.flatMap(placesOf(source), (from) =>
              resolved(extended(from, prop, place), sourceScopes, topAssigned, {
                depth: depth + 1,
                followed: [...followed, key]
              })
            )
          )
          if (isModule(binding)) {
            const given = A.flatMap(O.toArray(binding.init), (init) => through(init, where, binding.prop))
            const assigned = A.flatMap(
              A.filter(topAssigned, (each) => each.name === place.root),
              (each: TopAssigned) => through(each.value, each.scopes, O.none())
            )
            return A.prepend(A.appendAll(given, assigned), place)
          }
          if (!Binding.$is("Inner")(binding)) return []
          return A.appendAll(
            A.flatMap(O.toArray(binding.init), (init) => through(init, where, binding.prop)),
            A.flatMap(binding.also, (value) => through(value, where, O.none()))
          )
        }
      })
    )
)

/** The calls that write into the object they are handed first: `Object.assign(refs, { [id]: fn })` and its kin. */
const writesInto = [
  "Object.assign",
  "Object.defineProperty",
  "Object.defineProperties",
  "Reflect.set",
  "Reflect.defineProperty"
]

/**
 * One thing a walk of a file finds a function do to its top level: a name assigned again, a value assigned to a
 * top-level name, a write into a place under one, or a call that may write into its first argument.
 */
type Finding = Data.TaggedEnum<{
  readonly Reassigned: { readonly name: string }
  readonly Assigned: TopAssigned
  readonly Write: { readonly target: Node; readonly scopes: ReadonlyArray<Scope> }
  readonly Call: { readonly call: Node; readonly scopes: ReadonlyArray<Scope> }
}>
const Finding = Data.taggedEnum<Finding>()

/**
 * What the functions of a file do to its top level's names: assign one again (`current = next`, `count++`), or write
 * into what one holds (`refs[id] = …`, `refs[id] ??= …`, `refs.count++`, `delete refs[id]`,
 * `Object.assign(refs, { [id]: fn })`, under any name for `Object.assign`: `Object["assign"]`, `const { assign } =
 * Object`), directly or through another name for it (`const r = refs; r[id] ??= fn`, `r = refs`, `refs ?? {}`).
 */
const writtenInFunctions: {
  (top: Scope): (program: Node) => Written
  (program: Node, top: Scope): Written
} = dual(2, (program: Node, top: Scope): Written => {
  const nameWrites = function* (input: {
    readonly node: Node
    readonly target: Node
    readonly scopes: ReadonlyArray<Scope>
  }): Generator<Finding> {
    const { node, target, scopes } = input
    for (const { name } of namesIn(unwrapped(target))) {
      if (!O.exists(lookUpAt(scopes, name), (bound) => bound.at === 0)) continue
      if (scopes.length > 1) yield Finding.Reassigned({ name })
      // `r = refs`, wherever it is written, makes `r` another name for `refs`.
      if (unwrapped(target).type !== syntaxNodeTypes.Identifier) continue
      for (const value of O.toArray(child(node, "right"))) yield Finding.Assigned({ name, value, scopes })
    }
  }
  const modifies = (node: Node): boolean =>
    (node.type === "UnaryExpression" && node["operator"] === "delete") ||
    typeIs(node, ["AssignmentExpression", "UpdateExpression"])
  const writesAt = function* (input: {
    readonly node: Node
    readonly scopes: ReadonlyArray<Scope>
  }): Generator<Finding> {
    const { node, scopes } = input
    if (!modifies(node)) return
    const target = child(node, node.type === "AssignmentExpression" ? "left" : "argument")
    if (O.isNone(target)) return
    if (unwrapped(target.value).type === "MemberExpression") {
      if (scopes.length > 1) yield Finding.Write({ target: target.value, scopes })
      return
    }
    yield* nameWrites({ node, target: target.value, scopes })
  }
  const walk = function* (): Generator<Finding> {
    // Every node, a step each, walked by a list of the nodes left with the scopes they are written in.
    const pending: Array<{ readonly node: Node; readonly scopes: ReadonlyArray<Scope> }> = [
      { node: program, scopes: [top] }
    ]
    for (let at = pending.pop(); at !== undefined && tick({ count: 1, at: at.node.start }); at = pending.pop()) {
      const { node, scopes } = at
      const here = isFunction(node) ? A.append(scopes, scopeOf(node, {})) : scopes
      yield* writesAt({ node, scopes: here })
      if (here.length > 1 && node.type === "CallExpression") yield Finding.Call({ call: node, scopes: here })
      for (const next of A.reverse(children(node))) pending.push({ node: next, scopes: here })
    }
  }
  const findings = A.fromIterable(walk())
  const reassigned = A.map(A.filter(findings, Finding.$is("Reassigned")), ({ name }) => name)
  const topAssigned = A.filter(findings, Finding.$is("Assigned"))
  const writes: ReadonlyArray<{ readonly target: Node; readonly scopes: ReadonlyArray<Scope> }> = A.filter(
    findings,
    Finding.$is("Write")
  )
  const calls = A.filter(findings, Finding.$is("Call"))
  const placesIn: {
    (scopes: ReadonlyArray<Scope>): (value: Node) => ReadonlyArray<Place>
    (value: Node, scopes: ReadonlyArray<Scope>): ReadonlyArray<Place>
  } = dual(2, (value: Node, scopes: ReadonlyArray<Scope>): ReadonlyArray<Place> =>
    A.flatMap(placesOf(value), (place) => resolved(place, scopes, topAssigned, {}))
  )
  // A call writes into its first argument when what it calls is `Object.assign` or its kin, under any name.
  const filling = A.flatMap(calls, ({ call, scopes }) =>
    O.exists(child(call, "callee"), (callee) =>
      A.some(
        placesIn(callee, scopes),
        (place) => !place.open && A.contains(writesInto, A.join([place.root, ...place.path], "."))
      )
    )
      ? A.map(A.take(nodes(call["arguments"]), 1), (target) => ({ target, scopes }))
      : []
  )
  const slots = A.flatMap(A.appendAll(writes, filling), ({ target, scopes }) => placesIn(target, scopes))
  // The slots under each name, found once: a name's places are compared with those under the same name only.
  const slotsUnder = A.groupBy(slots, (slot) => slot.root)
  const filledAt = (name: string): ReadonlyArray<ReadonlyArray<string>> =>
    samePathsOnce(
      A.flatMap(resolved({ root: name, path: [], open: false }, [top], topAssigned, {}), (own) =>
        A.flatMap(
          reading.current.stopped() !== undefined
            ? []
            : O.getOrElse(R.get(slotsUnder, own.root), (): ReadonlyArray<Place> => []),
          (slot: Place): ReadonlyArray<ReadonlyArray<string>> => {
            if (own.open) return overlaps(slot.path, own.path) ? [[]] : []
            if (startsWith(slot.path, own.path)) return [A.drop(slot.path, own.path.length)]
            return startsWith(own.path, slot.path) ? [[]] : []
          }
        )
      )
    )
  return { reassigned, filledAt }
})

/** One place a screen hands a value over: where, what it is handed as, and the verdict. */
class Handed extends S.Opaque<Handed, { readonly brand: unique symbol }>()(
  S.Struct({
    line: S.Int.pipe(S.annotateKey({ description: "The line from one" })),
    as: S.String.pipe(S.annotateKey({ description: "The JSX attribute or hook receiving the value" })),
    verdict: Verdict
  }).pipe($I.annotate("Handed", { description: "A value handed to a ref, another attribute or a subscription" }))
) {}

/**
 * A screen’s ref decisions and budget evidence
 *
 * **Details**
 *
 * What one screen's tree says: every ref and subscription judged, and every other attribute, for a second look; or
 * where and why the law stopped. What it spent either way.
 *
 * @category models
 */
export const ScreenRefs = S.TaggedUnion({
  Read: {
    refs: S.Array(Handed).pipe(S.annotateKey({ description: "The refs and subscriptions in the screen" })),
    attributes: S.Array(Handed).pipe(
      S.annotateKey({ description: "Other JSX attributes for inspection by their consumers" })
    ),
    ...scanSpent
  },
  Stopped: { ...scanStopped, ...scanSpent }
}).pipe($I.annotate("ScreenRefs", { description: "A screen’s ref decisions and budget evidence" }))

export type ScreenRefs = typeof ScreenRefs.Type

export declare namespace ScreenRefs {
  /**
   * Narrows `ScreenRefs` to records whose `_tag` is `"Read"`.
   *
   * @category models
   */
  export type Read = Extract<ScreenRefs, { readonly _tag: "Read" }>
  /**
   * The wire representation of the `Read` case of `ScreenRefs` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Read {
    /**
     * The `Read` case of `ScreenRefs` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Read"
      readonly refs: ReadonlyArray<{ readonly line: number; readonly as: string; readonly verdict: Verdict.Encoded }>
      readonly attributes: ReadonlyArray<{
        readonly line: number
        readonly as: string
        readonly verdict: Verdict.Encoded
      }>
      readonly steps: number
      readonly deepest: number
      readonly nestedMost: number
    }
  }
  /**
   * Narrows `ScreenRefs` to records whose `_tag` is `"Stopped"`.
   *
   * @category models
   */
  export type Stopped = Extract<ScreenRefs, { readonly _tag: "Stopped" }>
  /**
   * The wire representation of the `Stopped` case of `ScreenRefs` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Stopped {
    /**
     * The `Stopped` case of `ScreenRefs` in its serialized form.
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
   * The encoded form accepted by the `ScreenRefs` schema.
   *
   * @category models
   */
  export type Encoded = Read.Encoded | Stopped.Encoded
}

/**
 * A value handed to a ref, another attribute or a subscription
 *
 * @category models
 */
export type { Handed }

/**
 * Reads one screen. A file too large or too deep for the parser, or one it reads with errors, gives nothing but why.
 * `hookModules` names, each by its exact specifier, the modules of the repository whose `use…` exports are hooks
 * besides React's and the atoms' (`@inventory/ui/hooks/use-data-table`).
 *
 * **Example** (Locating a callback ref that focuses its element)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import { readScreen } from "./refCallbacksCode.ts"
 *
 * const source = "const List = () => <p ref={(node) => node?.focus()} />"
 * const report = readScreen({ file: "List.tsx", source })
 * const refs = report._tag === "Read" ? report.refs : []
 * A.map(refs, (ref) => [ref.as, ref.verdict.kind]) // => [["ref", "Refused"]]
 * ```
 *
 * @category getters
 */
export const readScreen = (input: {
  readonly file: string
  readonly source: string
  readonly hookModules?: ReadonlyArray<string>
}): ScreenRefs => {
  const { file, source } = input
  const hookModules = input.hookModules ?? []
  const lineAt = linesOf(source)
  const unreadAt: {
    (counts: {
      readonly steps?: number
      readonly deepest?: number
      readonly nestedMost?: number
    }): (stopped: Stopped) => ScreenRefs
    (
      stopped: Stopped,
      counts: { readonly steps?: number; readonly deepest?: number; readonly nestedMost?: number }
    ): ScreenRefs
  } = dual(
    2,
    (
      stopped: Stopped,
      {
        deepest = 0,
        nestedMost = 0,
        steps = 0
      }: { readonly steps?: number; readonly deepest?: number; readonly nestedMost?: number }
    ): ScreenRefs =>
      ScreenRefs.cases.Stopped.make({
        line: lineAt(stopped.at),
        unread: stopped.unread,
        steps,
        deepest,
        nestedMost
      })
  )
  const refusedUnparsed = unreadable(source)
  if (refusedUnparsed !== undefined) return unreadAt(refusedUnparsed, {})
  const parsed = parseSync(file, source)
  const failed = parseFailure(parsed.errors)
  if (O.isSome(failed)) return unreadAt(failed.value, {})
  const program: unknown = parsed.program
  if (!isNode(program)) return unreadAt({ at: 0, unread: Unread.cases.Unparsed.make({ message: "no program" }) }, {})
  const budget = budgetOf({ length: source.length, perCharacter: refsStepsPerCharacter })
  reading.current = budget
  const top = topLevel(
    program,
    writtenInFunctions(program, topLevel(program, { reassigned: [], filledAt: () => [] }, hookModules)),
    hookModules
  )
  const handedAt = (input: {
    readonly node: Node
    readonly scopes: ReadonlyArray<Scope>
  }): O.Option<Result.Result<Handed, Handed>> => {
    const { node, scopes } = input
    const as = child(node, "name").pipe(
      O.map(nameOf),
      O.getOrElse(() => "")
    )
    const held = O.flatMap(child(node, "value"), (value) =>
      value.type === "JSXExpressionContainer" ? child(value, "expression") : O.none()
    )
    return held.pipe(
      O.filter((value) => value.type !== "JSXEmptyExpression"),
      O.map((value) => {
        const handed = Handed.make({ line: lineAt(node.start), as, verdict: judge(value, scopes, {}) })
        return as === "ref" ? Result.succeed(handed) : Result.fail(handed)
      })
    )
  }
  const subscriptionAt = (input: { readonly node: Node; readonly scopes: ReadonlyArray<Scope> }): O.Option<Handed> => {
    const { node, scopes } = input
    // `useAtomSubscribe(atom, fn)` and `AtomReact.useAtomSubscribe(atom, fn)` alike.
    if (!O.exists(child(node, "callee"), (callee) => calleeName(unwrapped(callee)) === "useAtomSubscribe")) {
      return O.none()
    }
    return O.map(A.get(nodes(node["arguments"]), 1), (heard) =>
      Handed.make({ line: lineAt(heard.start), as: "useAtomSubscribe", verdict: judge(heard, scopes, {}) })
    )
  }
  const handedOn = (input: {
    readonly node: Node
    readonly scopes: ReadonlyArray<Scope>
  }): O.Option<Result.Result<Handed, Handed>> => {
    if (input.node.type === "JSXAttribute") return handedAt(input)
    if (input.node.type === "CallExpression") return O.map(subscriptionAt(input), Result.succeed)
    return O.none()
  }
  const walk = function* (): Generator<Result.Result<Handed, Handed>> {
    // Every node, a step each, walked by a list of the nodes left with their scopes and the list each is an element of.
    const pending: Array<{
      readonly node: Node
      readonly scopes: ReadonlyArray<Scope>
      readonly element: O.Option<ElementOf>
    }> = [{ node: program, scopes: [top], element: O.none() }]
    for (let at = pending.pop(); at !== undefined && tick({ count: 1, at: at.node.start }); at = pending.pop()) {
      const { element, node, scopes } = at
      const here = isFunction(node) ? A.append(scopes, scopeOf(node, { element: element })) : scopes
      yield* O.toArray(handedOn({ node, scopes: here }))
      const callback = elementCallback(node)
      for (const next of A.reverse(children(node))) {
        pending.push({
          node: next,
          scopes: here,
          element: O.flatMap(callback, ({ fn, list }) => (fn === next ? O.some({ list, listScopes: here }) : O.none()))
        })
      }
    }
  }
  const [refs, attributes] = A.separate(walk())
  const stopped = budget.stopped()
  const steps = budget.steps()
  const deepest = budget.deepest()
  const nestedMost = budget.nestedMost()
  return stopped === undefined
    ? ScreenRefs.cases.Read.make({ refs, attributes, steps, deepest, nestedMost })
    : unreadAt(stopped, { steps, deepest, nestedMost })
}

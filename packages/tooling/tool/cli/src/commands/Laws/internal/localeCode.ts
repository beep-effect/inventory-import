/**
 * Syntax read by the locale laws. Offsets count occurrences so two utilities on one line occupy two ledger places.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as Iterable from "effect/Iterable"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { isSelectMessage, isVariableRef } from "messageformat"
import { cstKey, messageFromCST, parseCST } from "messageformat/cst"

import type { ListedSource } from "./listed.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, nodesIn, specifierName, stringValueOf, syntaxNodeTypes } from "./tryCode.ts"

/** Run a reader on every node, collecting its offsets, including repeated places on a line. */
const offsetsIn =
  (program: Node) =>
  (read: (node: Node) => ReadonlyArray<number>): ReadonlyArray<number> =>
    A.flatMap(
      nodesIn({ program, pick: (node) => O.liftPredicate(read(node), A.isReadonlyArrayNonEmpty) }),
      ({ form }) => form
    )

const member = (node: Node): string => specifierName(child(node, "property"))
const textOf = (node: Node): string => O.getOrElse(stringValueOf(node), () => "")
const property = (node: Node): string => specifierName(child(node, "key"))

/** Language tags with a region or script, and the two bare language tags the app uses. */
const localeTag =
  /^(?:en|es|[a-z]{2,3}-(?:[A-Z][a-z]{3}(?:-(?:[A-Z]{2}|\d{3}))?|[A-Z]{2}|\d{3})(?:-[A-Za-z0-9]{1,8})*)$/i
const localeMethods = ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]

const literalText = (node: Node): string => {
  const value = node["value"]
  return node.type === "TemplateElement" && P.isObject(value) && "cooked" in value && P.isString(value.cooked)
    ? value.cooked
    : textOf(node)
}

const unwrapped = (node: Node): Node =>
  O.match(child(node, "expression"), {
    onNone: () => node,
    onSome: (inner) =>
      /^(?:ParenthesizedExpression|TSAsExpression|TSSatisfiesExpression|TSTypeAssertion)$/.test(node.type)
        ? unwrapped(inner)
        : node
  })

const constants = (program: Node) =>
  A.flatMap(
    nodesIn({
      program,
      pick: (node) => O.liftPredicate(node, (n) => n.type === "VariableDeclaration" && n["kind"] === "const")
    }),
    ({ form }) => nodes(form["declarations"])
  )

/** Only follow unambiguous local constant initializers. */
const localValues = (declarations: ReadonlyArray<Node>) => {
  const values = A.reduce(declarations, HashMap.empty<string, O.Option<Node>>(), (values, decl) => {
    const name = specifierName(child(decl, "id"))
    const value = decl["init"]
    if (Str.isEmpty(name) || !isNode(value)) return values
    return HashMap.set(values, name, HashMap.has(values, name) ? O.none() : O.some(value))
  })
  return (node: Node) =>
    values.pipe(
      HashMap.get(nameOf(node)),
      O.flatten,
      O.getOrElse(() => node)
    )
}

const intlConstructor =
  /^(?:Collator|DateTimeFormat|DisplayNames|DurationFormat|ListFormat|Locale|NumberFormat|PluralRules|RelativeTimeFormat|Segmenter)$/
const intlObject = (node: Node) =>
  nameOf(node) === "Intl" || (member(node) === "Intl" && specifierName(child(node, "object")) === "globalThis")

const intlCalls = (declarations: ReadonlyArray<Node>) => {
  const bindings = A.flatMap(declarations, (decl) => {
    const value = decl["init"]
    const id = decl["id"]
    return isNode(value) && isNode(id) ? [{ value: unwrapped(value), id }] : []
  })
  const owners = HashSet.fromIterable(
    A.flatMap(bindings, ({ value, id }) =>
      id.type === syntaxNodeTypes.Identifier && intlObject(value) ? [nameOf(id)] : []
    )
  )
  const constructors = HashSet.fromIterable(
    A.flatMap(bindings, ({ value, id }) => [
      ...(id.type === syntaxNodeTypes.Identifier &&
      intlConstructor.test(member(value)) &&
      O.exists(child(value, "object"), intlObject)
        ? [nameOf(id)]
        : []),
      ...(intlObject(value)
        ? A.flatMap(nodes(id["properties"]), (field) =>
            intlConstructor.test(property(field)) ? [specifierName(child(field, "value"))] : []
          )
        : [])
    ])
  )
  return (callee: Node) => {
    const called = unwrapped(callee)
    return (
      HashSet.has(constructors, nameOf(called)) ||
      (intlConstructor.test(member(called)) &&
        O.exists(child(called, "object"), (obj) => intlObject(obj) || HashSet.has(owners, nameOf(obj))))
    )
  }
}

// ICU accepts an unassigned four-letter script such as "Only". Ask for its registered name
// so a class or slug shaped like a tag does not become a locale finding.
const scripts = new Intl.DisplayNames([], { type: "script", fallback: "none" })
const regions = new Intl.DisplayNames([], { type: "region", fallback: "none" })
const supportedLanguage = (text: string) =>
  O.exists(O.liftThrowable((tag: string) => Intl.NumberFormat.supportedLocalesOf(tag))(text), A.isReadonlyArrayNonEmpty)
/** A script subtag, when there is one, is a script `Intl` names. */
const knownScript = (script: string | undefined): boolean => script === undefined || scripts.of(script) !== undefined

/** A region subtag, when there is one shaped like a region, is a region `Intl` names. */
const knownRegion = (region: string | undefined): boolean =>
  region === undefined || !/^(?:[a-z]{2}|[0-9]{3})$/i.test(region) || regions.of(region) !== undefined

/** Whether a canonical tag's script and region, read from its second and third subtags, are known. */
const knownSubtags = (canonical: string): boolean => {
  const [, second, third] = Str.split(canonical, "-")
  const script = second?.length === 4 ? second : undefined
  const region = script === undefined ? second : third
  return knownScript(script) && knownRegion(region)
}

const knownTag = (text: string) => {
  if (!localeTag.test(text)) return false
  const canonical = O.flatMap(O.liftThrowable(Intl.getCanonicalLocales)(text), A.head)
  if (O.isNone(canonical)) return false
  return knownSubtags(canonical.value) && supportedLanguage(text)
}

const catalogType = /^(?:(?:\w+)\.)?(?:Catalog|Translation|Book)\s*<\s*typeof\s+[\w.]+\s*>$/
const catalogFile = /\.catalog\.[cm]?tsx?$/
const inLocale = Str.startsWith("packages/foundation/primitive/locale/")

/** A bare language code in a name or a property for locales, languages or tags: each such value, or each of a list's. */
const languageOffsets = (node: Node): ReadonlyArray<number> => {
  const binding = node.type === "VariableDeclarator" ? specifierName(child(node, "id")) : property(node)
  if (!/(?:locale|language|lang|languageTag)s?$|^tags?$/i.test(binding)) return []
  const value = node.type === "VariableDeclarator" ? node["init"] : node["value"]
  if (!isNode(value)) return []
  return A.flatMap(value.type === "ArrayExpression" ? nodes(value["elements"]) : [value], (item) => {
    const parts =
      item.type === "TemplateLiteral" && A.isReadonlyArrayEmpty(nodes(item["expressions"]))
        ? nodes(item["quasis"])
        : [item]
    return A.map(
      A.filter(
        parts,
        (part) =>
          /^[a-z]{2,3}$/i.test(literalText(part)) &&
          supportedLanguage(literalText(part)) &&
          !localeTag.test(literalText(part))
      ),
      (part) => part.start
    )
  })
}

/**
 * The formatter implementation owns raw locale operations. Catalog modules there still obey the catalog law.
 *
 * @category predicates
 */
export const readsFormatting = (file: string): boolean => !inLocale(file) || catalogFile.test(file)
const objectOf = (node: Node): O.Option<Node> =>
  node.type === "ObjectExpression" ? O.some(node) : O.flatMap(child(node, "expression"), objectOf)

/** Read MF2 expressions, including declarations and match alternatives. A quoted placeholder is just text. */
const moneyOffsets =
  (names: HashSet.HashSet<string>) =>
  (text: string): ReadonlyArray<number> => {
    if (!/:(?:number|currency)\b/.test(text)) return []
    const message = O.liftThrowable((input: string) => messageFromCST(parseCST(input)))(text)
    if (O.isNone(message)) return []
    const model = message.value
    const monetary: {
      (aliases: HashSet.HashSet<string>): (name: string) => boolean
      (name: string, aliases: HashSet.HashSet<string>): boolean
    } = dual(
      2,
      (name: string, aliases: HashSet.HashSet<string>) =>
        HashSet.has(names, name) ||
        HashSet.has(aliases, name) ||
        /(?:^|[^a-z])(?:money|amount|price|cost|balance|cents)(?:$|[^a-z])/i.test(
          Str.replace(name, /([a-z])([A-Z])/g, "$1 $2")
        )
    )
    type Expression = (typeof model.declarations)[number]["value"]
    const offset: {
      (aliases: HashSet.HashSet<string>): (expression: Expression) => ReadonlyArray<number>
      (expression: Expression, aliases: HashSet.HashSet<string>): ReadonlyArray<number>
    } = dual(2, (expression: Expression, aliases: HashSet.HashSet<string>) => {
      const { arg, functionRef: fn } = expression
      if (fn === undefined) return []
      const source = fn[cstKey]
      return source !== undefined &&
        (fn.name === "currency" || (fn.name === "number" && isVariableRef(arg) && monetary(arg.name, aliases)))
        ? [source.start]
        : []
    })
    const patterns = isSelectMessage(model) ? A.map(model.variants, (variant) => variant.value) : [model.pattern]
    return A.fromIterable(
      Iterable.flatten(
        Iterable.unfold({ index: 0, aliases: HashSet.empty<string>() }, ({ index, aliases }) => {
          const declaration = model.declarations[index]
          if (declaration !== undefined) {
            const arg = declaration.value.arg
            const next =
              isVariableRef(arg) && monetary(arg.name, aliases) ? HashSet.add(aliases, declaration.name) : aliases
            return O.some([offset(declaration.value, next), { index: index + 1, aliases: next }] as const)
          }
          if (index > model.declarations.length) return O.none()
          const places = A.flatMap(patterns, (pattern) =>
            A.flatMap(pattern, (part) => (!P.isString(part) && part.type === "expression" ? offset(part, aliases) : []))
          )
          return O.some([places, { index: index + 1, aliases }] as const)
        })
      )
    )
  }

/** Read the formatter binding supplied by the book, including a renamed destructured money function. */
const usesMoney = (fn: Node) => {
  const param = A.head(nodes(fn["params"]))
  if (O.isNone(param)) return false
  const context = nameOf(param.value)
  const formatters = A.findFirst(nodes(param.value["properties"]), (field) => property(field) === "formatters")
  const binding = O.flatMap(formatters, child("value"))
  const money = O.flatMap(binding, (pattern) =>
    A.findFirst(nodes(pattern["properties"]), (field) => property(field) === "money")
  )
  return A.isReadonlyArrayNonEmpty(
    nodesIn({
      program: fn,
      pick: (node) => {
        if (node.type !== "CallExpression") return O.none()
        return O.filter(
          child(node, "callee"),
          (callee) =>
            (Str.isNonEmpty(nameOf(callee)) &&
              nameOf(callee) === money.pipe(O.flatMap(child("value")), specifierName)) ||
            (member(callee) === "money" &&
              O.exists(
                child(callee, "object"),
                (owner) =>
                  (Str.isNonEmpty(nameOf(owner)) && nameOf(owner) === specifierName(binding)) ||
                  (Str.isNonEmpty(context) &&
                    member(owner) === "formatters" &&
                    specifierName(child(owner, "object")) === context)
              ))
        )
      }
    })
  )
}

/** Follow book language fields and visible table spreads. A spread contributor needs its own exact case check. */
const catalogPlaces = (program: Node) => (read: ListedSource) => {
  const source = (node: Node) => Str.slice(node.start, node.end)(read.source)
  const resolve = localValues(constants(program))
  const literal = (node: Node) => objectOf(resolve(unwrapped(node)))
  /** A record with `cases` and `en`: a catalog by its shape, with no type to check. */
  const casesRoot = (node: Node): ReadonlyArray<{ readonly node: Node; readonly check: O.Option<string> }> => {
    const fields = nodes(node["properties"])
    return A.some(fields, (f) => property(f) === "cases") && A.some(fields, (f) => property(f) === "en")
      ? [{ node, check: O.none<string>() }]
      : []
  }
  /** A record typed or satisfying a catalog's type; one under `satisfies` is checked against it. */
  const typedRoot = (node: Node): ReadonlyArray<{ readonly node: Node; readonly check: O.Option<string> }> => {
    const satisfies = node.type === "TSSatisfiesExpression"
    const annotation = satisfies ? child(node, "typeAnnotation") : O.flatMap(child(node, "id"), child("typeAnnotation"))
    const type = O.match(annotation, { onNone: () => "", onSome: (n) => Str.replace(source(n), /^:\s*/, "") })
    const obj = O.flatMap(child(node, satisfies ? "expression" : "init"), objectOf)
    return O.isSome(obj) && catalogType.test(type)
      ? [{ node: obj.value, check: satisfies ? O.some(type) : O.none() }]
      : []
  }
  const roots = A.flatMap(
    nodesIn({
      program,
      pick: (n) =>
        O.liftPredicate(
          n,
          (v) => v.type === "TSSatisfiesExpression" || v.type === "VariableDeclarator" || v.type === "ObjectExpression"
        )
    }),
    ({ form: node }) => (node.type === "ObjectExpression" ? casesRoot(node) : typedRoot(node))
  )
  const checked = HashMap.fromIterable(
    A.flatMap(roots, ({ node, check }) => (O.isSome(check) ? [[node.start, check.value] as const] : []))
  )
  function* inspect({
    table,
    names,
    type
  }: {
    readonly table: Node
    readonly names: HashSet.HashSet<string>
    readonly type: string
  }): Generator<number> {
    const pending = [table]
    const seen = MutableHashSet.empty<number>()
    const fields = (value: Node) =>
      offsetsIn(value)((node) =>
        node.type === syntaxNodeTypes.Literal || node.type === "TemplateElement"
          ? A.map(moneyOffsets(names)(literalText(node)), (offset) => node.start + offset + 1)
          : []
      )
    function* inspectField(field: Node): Generator<number> {
      if (field.type !== "SpreadElement") {
        const value = field["value"]
        if (isNode(value)) yield* fields(value)
        return
      }
      const spread = O.flatMap(child(field, "argument"), literal)
      if (O.isNone(spread)) {
        yield field.start
        return
      }
      if (!checked.pipe(HashMap.get(spread.value.start), O.contains(type))) yield spread.value.start
      pending.push(spread.value)
    }
    for (let object = pending.pop(); object !== undefined; object = pending.pop()) {
      if (MutableHashSet.has(seen, object.start)) continue
      MutableHashSet.add(seen, object.start)
      yield* Iterable.flatMap(nodes(object["properties"]), inspectField)
    }
  }
  const cases = A.map(roots, ({ node }) => {
    const type = checked.pipe(
      HashMap.get(node.start),
      O.getOrElse(() => "")
    )
    const mark = Str.isEmpty(type) ? [node.start] : []
    const fields = nodes(node["properties"])
    if (!A.some(fields, (field) => property(field) === "cases")) {
      return {
        places: [...mark, ...inspect({ table: node, names: HashSet.empty<string>(), type })],
        languageFields: []
      }
    }
    const params = O.flatMap(
      A.findFirst(fields, (f) => property(f) === "parameters"),
      child("value")
    )
    const names = HashSet.fromIterable(
      A.flatMap(params.pipe(O.flatMap(literal), O.toArray), (table) =>
        A.flatMap(nodes(table["properties"]), (field) =>
          O.exists(child(field, "value"), usesMoney) ? [property(field)] : []
        )
      )
    )
    const languageFields = A.filter(fields, (field) => localeTag.test(property(field)))
    const places = A.flatMap(languageFields, (field) => {
      const value = field["value"]
      if (!isNode(value)) return []
      const table = literal(value)
      if (O.isNone(table)) return []
      const unchecked = unwrapped(value).type === syntaxNodeTypes.Identifier && !HashMap.has(checked, table.value.start)
      return [
        ...(unchecked ? [table.value.start] : []),
        ...inspect({
          table: table.value,
          names,
          type: Str.replace(type, /Book(?=\s*<)/, property(field) === "en" ? "Catalog" : "Translation")
        })
      ]
    })
    return { places: [...mark, ...places], languageFields }
  })
  return {
    places: A.dedupe(A.flatMap(cases, ({ places }) => places)),
    languageKeys: HashSet.fromIterable(
      A.flatMap(cases, ({ languageFields }) =>
        A.flatMap(languageFields, (field) => (isNode(field["key"]) ? [field["key"].start] : []))
      )
    )
  }
}

/** Read direct Intl calls, visible local aliases and static tags. Bare short strings need a locale-bearing binding.
 * Read a book's local table and parameter formatters. Computed keys, imported implementations and dynamically
 * constructed messages need review. Unresolved spread contributors require a visible case check.
 *
 * @category getters
 */
export const formatOffsets: {
  /**
   * Data-last. Allowing numeric arithmetic without formatting.
   *
   * **Example** (Allowing numeric arithmetic without formatting)
   *
   * ```ts
   * import { formatOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const total = price * quantity"
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const tree = O.getOrThrow(program)
   * formatOffsets(read)(tree) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Finding a direct number formatter.
   *
   * **Example** (Finding a direct number formatter)
   *
   * ```ts
   * import { formatOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "new Intl.NumberFormat()"
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const parsed = O.getOrThrow(program)
   * formatOffsets(parsed, read).length // => 1
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource) => {
  const catalog = catalogFile.test(read.file) || /(?:Book|Catalog|Translation)\s*<|\bcases\s*:/.test(read.source)
  const books = catalog ? catalogPlaces(program)(read) : { places: [], languageKeys: HashSet.empty<number>() }
  if (inLocale(read.file)) return books.places
  const callsIntl = intlCalls(/\bIntl\b/.test(read.source) ? constants(program) : [])
  const viteFormats = MutableHashSet.empty<number>()
  /** A call of `Intl` or of a locale method. */
  const isLocaleCall = (node: Node): boolean =>
    (node.type === "CallExpression" || node.type === "NewExpression") &&
    O.exists(child(node, "callee"), (callee) => callsIntl(callee) || A.contains(localeMethods, member(callee)))
  /** A literal that is a known locale tag, not a book's language key nor Vite's `es` format. */
  const isTagLiteral = (node: Node): boolean =>
    !HashSet.has(books.languageKeys, node.start) &&
    !MutableHashSet.has(viteFormats, node.start) &&
    (node.type === syntaxNodeTypes.Literal || node.type === "TemplateElement") &&
    knownTag(literalText(node))
  /** Vite's `format: "es"` is an output format, not a language: its value is remembered and passed. */
  const noteViteFormat = (node: Node): void => {
    if (
      node.type === syntaxNodeTypes.Property &&
      /(?:^|\/)vite\.config\.[cm]?[jt]s$/.test(read.file) &&
      property(node) === "format" &&
      O.exists(child(node, "value"), (v) => /^es$/.test(textOf(v)))
    ) {
      const value = node["value"]
      if (isNode(value)) MutableHashSet.add(viteFormats, value.start)
    }
  }
  const places = offsetsIn(program)((node) => {
    if (isLocaleCall(node)) return [node.start]
    if (isTagLiteral(node)) return [node.start]
    noteViteFormat(node)
    return languageOffsets(node)
  })
  return A.appendAll(places, books.places)
})

const countChoice = (node: Node): boolean => {
  if (node.type === "ParenthesizedExpression") return O.exists(child(node, "expression"), countChoice)
  if (node.type === "CallExpression" && O.exists(child(node, "callee"), (callee) => member(callee) === "equals"))
    return A.some(nodes(node["arguments"]), (arg) => arg["value"] === 1)
  return (
    node.type === "BinaryExpression" &&
    /^(?:===?|!==?|[<>]=?)$/.test(String(node["operator"])) &&
    A.some([node["left"], node["right"]], (side) => isNode(side) && side["value"] === 1)
  )
}

const word = (node: Node): boolean =>
  O.exists(
    stringValueOf(node),
    (text) => Str.isEmpty(text) || (/\p{L}/u.test(text) && !/^(?:(?:[\w-]+:)*[a-z]+-\d[\d./%]*\s*)+$/.test(text))
  ) ||
  (node.type === "TemplateLiteral" && A.some(nodes(node["quasis"]), (part) => /\p{L}/u.test(literalText(part)))) ||
  /^(?:one|other|many|single|plural|singular|noun)s?$/i.test(nameOf(node) || member(node)) ||
  (node.type === "MemberExpression" &&
    O.exists(child(node, "object"), (owner) => /noun|word/i.test(member(owner) || nameOf(owner))))

const returnedWord = (node: Node): boolean =>
  node.type === "BlockStatement"
    ? A.some(nodes(node["body"]), returnedWord)
    : node.type === "ReturnStatement" && O.exists(child(node, "argument"), word)

/** A helper's string parameters chosen between by a count: `n === 1 ? one : many`. */
const wordChoicePlaces = (node: Node): ReadonlyArray<number> => {
  const params = nodes(node["params"])
  const words = A.map(
    A.filter(params, (param) =>
      O.exists(child(param, "typeAnnotation"), (type) =>
        O.exists(child(type, "typeAnnotation"), (inner) => inner.type === "TSStringKeyword")
      )
    ),
    nameOf
  )
  if (A.isReadonlyArrayNonEmpty(words))
    return A.map(
      nodesIn({
        program: node,
        pick: (choice) => {
          if (choice.type !== "ConditionalExpression" || !O.exists(child(choice, "test"), countChoice)) return O.none()
          const yes = child(choice, "consequent")
          const no = child(choice, "alternate")
          return O.exists(yes, (v) => A.contains(words, nameOf(v))) &&
            O.exists(no, (v) => A.contains(words, nameOf(v))) &&
            !(O.exists(yes, word) && O.exists(no, word))
            ? O.some(true)
            : O.none()
        }
      }),
      ({ at }) => at
    )
  return []
}

/** `[one, many][count]`: two words picked by a count. */
const indexChoicePlaces = (node: Node): ReadonlyArray<number> => {
  if (node["computed"] !== true) return []
  const choices = O.map(child(node, "object"), (obj) => nodes(obj["elements"]))
  const index = child(node, "property")
  return O.exists(choices, (items) => items.length === 2 && A.every(items, word)) &&
    O.exists(
      index,
      (i) =>
        countChoice(i) ||
        (i.type === "CallExpression" &&
          specifierName(child(i, "callee")) === "Number" &&
          A.some(nodes(i["arguments"]), countChoice))
    )
    ? [node.start]
    : []
}

/** A switch on a count with a case for one and a default that each say a word. */
const switchChoicePlaces = (node: Node): ReadonlyArray<number> => {
  const cases = nodes(node["cases"])
  const saysWord = (branch: Node) => A.some(nodes(branch["consequent"]), returnedWord)
  return A.some(cases, (branch) => !isNode(branch["test"]) && saysWord(branch)) &&
    A.some(cases, (branch) => O.exists(child(branch, "test"), (v) => v["value"] === 1) && saysWord(branch))
    ? [node.start]
    : []
}

/** `if (count === 1) return one` followed by `return many`. */
const blockChoicePlaces = (node: Node): ReadonlyArray<number> => {
  const body = nodes(node["body"])
  return A.flatMap(body, (stmt, i) => {
    const next = body[i + 1]
    return stmt.type === "IfStatement" &&
      !isNode(stmt["alternate"]) &&
      next !== undefined &&
      returnedWord(next) &&
      O.exists(child(stmt, "test"), countChoice) &&
      O.exists(child(stmt, "consequent"), returnedWord)
      ? [stmt.start]
      : []
  })
}

/** An `if` or a ternary on a count that says a word either way. */
const countChoicePlaces = (node: Node): ReadonlyArray<number> => {
  const givesWord = node.type === "IfStatement" ? returnedWord : word
  return (node.type === "IfStatement" || node.type === "ConditionalExpression") &&
    O.exists(child(node, "test"), countChoice) &&
    O.exists(child(node, "consequent"), givesWord) &&
    O.exists(child(node, "alternate"), givesWord)
    ? [node.start]
    : []
}

/** Where a word is chosen by a count, by the node's type. */
const pluralByType: Readonly<Record<string, (node: Node) => ReadonlyArray<number>>> = {
  // A helper can call its string parameters anything. Their annotations distinguish them from numeric alternatives.
  FunctionDeclaration: wordChoicePlaces,
  ArrowFunctionExpression: wordChoicePlaces,
  FunctionExpression: wordChoicePlaces,
  MemberExpression: indexChoicePlaces,
  SwitchStatement: switchChoicePlaces,
  BlockStatement: blockChoicePlaces
}

/** Text choices on a comparison with one, including indexed pairs and guard returns. Layout dimensions and
 * numeric filename suffixes are structural. The meaning of arbitrary string parameters needs review.
 *
 * @category getters
 */
export const pluralOffsets: {
  /**
   * Data-last. Allowing a count-based choice between numbers.
   *
   * **Example** (Allowing a count-based choice between numbers)
   *
   * ```ts
   * import { pluralOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const delta = n === 1 ? 2 : 3"
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const tree = O.getOrThrow(program)
   * pluralOffsets(read)(tree) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Finding a count-based choice between nouns.
   *
   * **Example** (Finding a count-based choice between nouns)
   *
   * ```ts
   * import { pluralOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const label = n === 1 ? \"row\" : \"rows\""
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const parsed = O.getOrThrow(program)
   * pluralOffsets(parsed, read).length // => 1
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, _read: ListedSource) =>
  offsetsIn(program)((node) =>
    O.match(R.get(pluralByType, node.type), {
      onNone: () => countChoicePlaces(node),
      onSome: (places) => places(node)
    })
  )
)

const messageNamespaces = (program: Node) => {
  const imports = A.flatMap(nodes(program["body"]), (stmt) => {
    const path = O.match(child(stmt, "source"), { onNone: () => "", onSome: textOf })
    return A.map(nodes(stmt["specifiers"]), (spec) => ({ path, name: specifierName(child(spec, "local")) }))
  })
  const schemas = HashSet.fromIterable(
    A.flatMap(imports, ({ path, name }) =>
      path === "effect/Schema" || /\.(?:value|schema)(?:\.ts)?$/.test(path) ? [name] : []
    )
  )
  const identities = HashSet.fromIterable(
    A.flatMap(imports, ({ path, name }) => (/\/identity(?:\.ts)?$/.test(path) ? [name] : []))
  )
  return { schemas, identities }
}

/** Schema namespace calls and receivers rooted in a schema or the project's identity factory.
 * Receivers imported from arbitrary modules and computed options need type information.
 *
 * @category getters
 */
export const messageOffsets: {
  /**
   * Data-last. Allowing a plain message property outside a schema.
   *
   * **Example** (Allowing a plain message property outside a schema)
   *
   * ```ts
   * import { messageOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const event = { message: \"saved\" }"
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const tree = O.getOrThrow(program)
   * messageOffsets(read)(tree) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Locating a message in schema annotations.
   *
   * **Example** (Locating a message in schema annotations)
   *
   * ```ts
   * import { messageOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "import * as S from \"effect/Schema\"; S.String.annotate({ message: \"Enter a name\" })"
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const parsed = O.getOrThrow(program)
   * messageOffsets(parsed, read).length // => 1
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, read: ListedSource) => {
  if (!/message/.test(read.source)) return []
  const { schemas, identities } = messageNamespaces(program)
  const resolve = localValues(constants(program))
  const rootOf = (expr: Node): string => {
    let owner = unwrapped(expr)
    while (owner.type === "MemberExpression" || owner.type === "CallExpression") {
      const next = owner.type === "MemberExpression" ? owner["object"] : owner["callee"]
      if (!isNode(next)) break
      owner = unwrapped(next)
    }
    return nameOf(owner)
  }
  /** Whether a call is on a schema, or is an identity's `annotate`, rooted in the names a file imports them under. */
  const annotatesSchema = ({ owner, method }: { readonly owner: Node; readonly method: string }): boolean => {
    const rootedIn = (names: HashSet.HashSet<string>): boolean =>
      HashSet.has(names, rootOf(owner)) || HashSet.has(names, rootOf(resolve(owner)))
    return rootedIn(schemas) || (method === "annotate" && rootedIn(identities))
  }
  return A.dedupe(
    offsetsIn(program)((node) => {
      if (node.type !== "CallExpression" || !isNode(node["callee"])) return []
      const callee = node["callee"]
      const owner = callee["object"]
      const method = member(callee)
      if (
        !isNode(owner) ||
        !/^(?:annotate(?:Key|Encoded)?|annotations|is[A-Z]\w*|makeFilter(?:Group)?|filter|check|makeCheck)$/.test(
          method
        )
      )
        return []
      if (!annotatesSchema({ owner, method })) return []
      return A.fromIterable(
        (function* () {
          const pending = [...nodes(node["arguments"])]
          const seen = MutableHashSet.empty<number>()
          for (let arg = pending.pop(); arg !== undefined; arg = pending.pop()) {
            const obj = unwrapped(resolve(unwrapped(arg)))
            if (MutableHashSet.has(seen, obj.start)) continue
            MutableHashSet.add(seen, obj.start)
            const fields = nodes(obj["properties"])
            yield* Iterable.map(
              Iterable.filter(fields, (field) => property(field) === "message"),
              (field) => field.start
            )
            const spreads = A.filterMap(
              fields,
              Filter.fromPredicateOption((field) =>
                field.type === "SpreadElement" ? child(field, "argument") : O.none()
              )
            )
            for (const argument of spreads) pending.push(argument)
          }
        })()
      )
    })
  )
})

/** Where a token's utility starts: after its last colon outside brackets. */
const utilityStart = (token: string): number => {
  let depth = 0
  let start = 0
  for (let i = 0; i < token.length; i++) {
    if (token[i] === "[") depth++
    if (token[i] === "]") depth--
    if (token[i] === ":" && depth === 0) start = i + 1
  }
  return start
}

/** Strip variants only at colons outside arbitrary selectors, properties and values. */
const physicalUtility = (token: string) => {
  const start = utilityStart(token)
  const utility = Str.replace(Str.replace(Str.slice(start)(token), /^!?-?/, ""), /!$/, "")
  return (
    /^(?:(?:scroll-)?[mp][lr]|left|right)-(?:\d+(?:\.\d+)?(?:\/\d+)?|px|auto|full|\[.+\]|\(.+\))$/.test(utility) ||
    /^(?:text|float|clear)-(?:left|right)$/.test(utility) ||
    /^(?:border|rounded)-(?:l|r|tl|tr|bl|br)(?:-[^\s]+)?$/.test(utility) ||
    /^\[(?:(?:scroll-)?(?:margin|padding)-(?:left|right)|(?:left|right)|border-(?:left|right)(?:-(?:width|color|style))?|border-(?:top|bottom)-(?:left|right)-radius):.+\]$/.test(
      utility
    )
  )
}

/** The name a value of classes is given under: a JSX attribute's, a const's or a property's. */
const classKey = (node: Node): string =>
  node.type === "JSXAttribute"
    ? specifierName(child(node, "name"))
    : node.type === "VariableDeclarator"
      ? specifierName(child(node, "id"))
      : property(node)

/**
 * Read JSX class props, class builders, and named class/style maps. Runtime-generated class names are opaque.
 *
 * @category getters
 */
export const directionOffsets: {
  /**
   * Data-last. Accepting logical padding that follows text direction.
   *
   * **Example** (Accepting logical padding that follows text direction)
   *
   * ```ts
   * import { directionOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const className = \"ps-4\""
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const tree = O.getOrThrow(program)
   * directionOffsets(read)(tree) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<number>
  /**
   * Data-first. Finding physical padding in a class list.
   *
   * **Example** (Finding physical padding in a class list)
   *
   * ```ts
   * import { directionOffsets } from "./localeCode.ts"
   * import { parseFile } from "./effectImportsCode.ts"
   * import * as O from "effect/Option"
   *
   * const source = "const className = \"pl-4\""
   * const file = "src/price.ts"
   * const { program, comments } = parseFile(file, source)
   * const read = { file, source, comments }
   * const parsed = O.getOrThrow(program)
   * directionOffsets(parsed, read).length // => 1
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<number>
} = dual(2, (program: Node, _read: ListedSource) => {
  const resolve = localValues(constants(program))
  const inLiteral = (part: Node) => {
    if (part.type !== syntaxNodeTypes.Literal && part.type !== "TemplateElement") return []
    return A.map(
      A.filter(A.fromIterable(Str.matchAll(literalText(part), /\S+/g)), (match) => physicalUtility(match[0])),
      (match) => part.start + (match.index ?? 0)
    )
  }
  return A.dedupe(
    offsetsIn(program)((node) => {
      const key = classKey(node)
      const builder =
        node.type === "CallExpression" &&
        /^(?:cn|clsx|classNames|cva|twMerge|cx)$/.test(specifierName(child(node, "callee")))
      if (!builder && !/(?:class(?:Name|Names|es)?|styles?|variants?)$/i.test(key)) return []
      const values = builder
        ? nodes(node["arguments"])
        : O.toArray(child(node, node.type === "VariableDeclarator" ? "init" : "value"))
      return A.flatMap(values, (value) =>
        offsetsIn(value)((part) => {
          const reference = part.type === "MemberExpression" ? part["object"] : part
          if (isNode(reference) && reference.type === syntaxNodeTypes.Identifier) {
            const bound = resolve(reference)
            if (
              bound !== reference &&
              /^(?:ObjectExpression|ArrayExpression|Literal|TemplateLiteral)$/.test(unwrapped(bound).type)
            )
              return offsetsIn(bound)(inLiteral)
          }
          return inLiteral(part)
        })
      )
    })
  )
})

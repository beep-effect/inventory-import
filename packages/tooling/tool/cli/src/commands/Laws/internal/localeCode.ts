/**
 * Syntax read by the locale laws. Offsets count occurrences so two utilities on one line occupy two ledger places.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual } from "effect/Function"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as Str from "effect/String"

import { isVariableRef, visit } from "messageformat"
import { cstKey, messageFromCST, parseCST } from "messageformat/cst"

import type { ListedSource, ListedSpec } from "./listed.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, nodesIn, specifierName, stringValueOf } from "./tryCode.ts"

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
  /^(?:en|es|[a-z]{2,3}-(?:[A-Z][a-z]{3}(?:-(?:[A-Z]{2}|\d{3}))?|[A-Z]{2}|\d{3})(?:-[A-Za-z0-9]{1,8})*)$/
const localeMethods = ["toLocaleString", "toLocaleDateString", "toLocaleTimeString"]

const literalText = (node: Node): string => {
  const value = node["value"]
  return node.type === "TemplateElement" && P.isObject(value) && "cooked" in value && P.isString(value.cooked)
    ? value.cooked
    : textOf(node)
}

const raw = (node: Node): boolean => {
  if (node.type === "NewExpression") {
    return O.exists(child(node, "callee"), (callee) =>
      O.exists(child(callee, "object"), (owner) => nameOf(owner) === "Intl" || member(owner) === "Intl")
    )
  }
  if (node.type === "CallExpression")
    return O.exists(child(node, "callee"), (callee) => A.contains(localeMethods, member(callee)))
  const text = literalText(node)
  return (
    (node.type === "Literal" || node.type === "TemplateElement") &&
    localeTag.test(text) &&
    (!/-\d{3}/.test(text) ||
      O.exists(
        O.liftThrowable((tag: string) => Intl.NumberFormat.supportedLocalesOf(tag))(text),
        A.isReadonlyArrayNonEmpty
      ))
  )
}

const catalogType = /^(?:(?:\w+)\.)?(?:Catalog|Translation|Book)\s*<\s*typeof\s+[\w.]+\s*>$/
const catalogFile = /\.catalog\.[cm]?tsx?$/
const inLocale = Str.startsWith("packages/foundation/primitive/locale/")

/** The formatter implementation owns raw locale operations. Catalog modules there still obey the catalog law. */
export const readsFormatting = (file: string): boolean => !inLocale(file) || catalogFile.test(file)
const objectOf = (node: Node): O.Option<Node> =>
  node.type === "ObjectExpression" ? O.some(node) : O.flatMap(child(node, "expression"), objectOf)

/** Read MF2 expressions, including declarations and match alternatives. A quoted placeholder is just text. */
const moneyOffsets =
  (names: MutableHashSet.MutableHashSet<string>) =>
  (text: string): ReadonlyArray<number> => {
    if (!/:(?:number|currency)\b/.test(text)) return []
    const message = O.liftThrowable((input: string) => messageFromCST(parseCST(input)))(text)
    if (O.isNone(message)) return []
    const aliases = MutableHashSet.empty<string>()
    const monetary = (name: string) =>
      MutableHashSet.has(names, name) ||
      MutableHashSet.has(aliases, name) ||
      /money|amount|price|cost|balance|cents/i.test(name)
    const places: Array<number> = []
    visit(message.value, {
      declaration: (declaration) => {
        const arg = declaration.value.arg
        if (isVariableRef(arg) && monetary(arg.name)) MutableHashSet.add(aliases, declaration.name)
      },
      functionRef: (fn, _context, arg) => {
        const source = fn[cstKey]
        if (
          source !== undefined &&
          (fn.name === "currency" || (fn.name === "number" && isVariableRef(arg) && monetary(arg.name)))
        )
          places.push(source.start)
      }
    })
    return places
  }

/** Check the literal where its cases are known. A type annotation on a widened variable cannot reject surplus keys. */
const catalogPlaces = (program: Node) => (read: ListedSource) => {
  const inCatalog = catalogFile.test(read.file)
  const source = (node: Node) => Str.slice(node.start, node.end)(read.source)
  const moneyNames = MutableHashSet.empty<string>()
  const checked = MutableHashSet.empty<number>()
  const messages = MutableHashMap.empty<number, Node>()
  const bindings = MutableHashMap.empty<string, Node>()
  const languageKeys = MutableHashSet.empty<number>()
  const required: Array<number> = []
  const note = (object: Node) => MutableHashMap.set(messages, object.start, object)
  const declarations = nodesIn({
    program,
    pick: (node) =>
      O.liftPredicate(
        node,
        (n) =>
          n.type === "TSSatisfiesExpression" ||
          n.type === "VariableDeclarator" ||
          n.type === "ExportDefaultDeclaration" ||
          n.type === "Property"
      )
  })
  for (const { form: node } of declarations) {
    if (node.type === "Property") {
      const value = node["value"]
      if (
        isNode(value) &&
        (value.type === "ArrowFunctionExpression" || value.type === "FunctionExpression") &&
        /\.money\s*\(/.test(source(value))
      )
        MutableHashSet.add(moneyNames, property(node))
      continue
    }
    const value =
      node.type === "TSSatisfiesExpression"
        ? node["expression"]
        : node.type === "VariableDeclarator"
          ? node["init"]
          : node["declaration"]
    if (!isNode(value)) continue
    const literal = objectOf(value)
    if (O.isNone(literal)) continue
    const object = literal.value
    if (node.type === "TSSatisfiesExpression") {
      if (O.exists(child(node, "typeAnnotation"), (type) => catalogType.test(source(type)))) {
        MutableHashSet.add(checked, object.start)
        note(object)
      }
    } else {
      const id = child(node, "id")
      if (O.isSome(id)) MutableHashMap.set(bindings, nameOf(id.value), object)
      const typed = O.exists(id, (name) => /:\s*(?:\w+\.)?(?:Catalog|Translation|Book)\s*</.test(source(name)))
      if (
        inCatalog ||
        typed ||
        (A.some(nodes(object["properties"]), (field) => property(field) === "cases") &&
          A.some(nodes(object["properties"]), (field) => /^en$/.test(property(field))))
      )
        note(object)
    }
  }
  // A book can name a separately declared table. The literal itself has to be checked before the name is widened.
  for (const object of messages.pipe(MutableHashMap.values, A.fromIterable)) {
    const properties = nodes(object["properties"])
    if (!A.some(properties, (field) => property(field) === "cases")) continue
    for (const field of properties) {
      const key = field["key"]
      if (!isNode(key) || !localeTag.test(property(field))) continue
      MutableHashSet.add(languageKeys, key.start)
      const named = MutableHashMap.get(bindings, specifierName(child(field, "value")))
      if (O.isSome(named)) note(named.value)
    }
  }
  for (const object of MutableHashMap.values(messages)) {
    if (!MutableHashSet.has(checked, object.start)) required.push(object.start)
    for (const { at, form } of nodesIn({
      program: object,
      pick: (node) => {
        if (node.type !== "Literal" && node.type !== "TemplateElement") return O.none()
        const text = literalText(node)
        const offsets = moneyOffsets(moneyNames)(text)
        return O.liftPredicate(offsets, A.isReadonlyArrayNonEmpty)
      }
    }))
      for (const offset of form) required.push(at + offset + 1)
  }
  return { places: A.dedupe(required), languageKeys }
}

/** Raw formatting outside the locale package and the case and money checks on its consumers' catalog literals. */
export const formatOffsets: ListedSpec["offsets"] = dual(2, (program: Node, read: ListedSource) => {
  const catalog = catalogFile.test(read.file) || /(?:Book|Catalog|Translation)\s*<|\bcases\s*:/.test(read.source)
  const books = catalog ? catalogPlaces(program)(read) : { places: [], languageKeys: MutableHashSet.empty<number>() }
  if (inLocale(read.file)) return books.places
  const places = offsetsIn(program)((node) => {
    if (!MutableHashSet.has(books.languageKeys, node.start) && raw(node)) return [node.start]
    if (
      node.type === "Property" &&
      /(?:^|\/)vite\.config\.[cm]?[jt]s$/.test(read.file) &&
      property(node) === "format" &&
      O.exists(child(node, "value"), (v) => /^es$/.test(textOf(v)))
    ) {
      const value = node["value"]
      if (isNode(value)) MutableHashSet.add(books.languageKeys, value.start)
    }
    const binding = node.type === "VariableDeclarator" ? specifierName(child(node, "id")) : property(node)
    if (!/(?:locale|language|lang|languageTag)$/i.test(binding)) return []
    const value = node.type === "VariableDeclarator" ? node["init"] : node["value"]
    if (!isNode(value)) return []
    const tag = textOf(value)
    return /^[a-z]{2,3}(?:-[a-z0-9]{2,8})*$/i.test(tag) && !localeTag.test(tag) ? [value.start] : []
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
  O.isSome(stringValueOf(node)) ||
  node.type === "TemplateLiteral" ||
  /^(?:one|other|many|single|plural|singular|noun)s?$/i.test(nameOf(node) || member(node)) ||
  (node.type === "MemberExpression" &&
    O.exists(child(node, "object"), (owner) => /noun|word/i.test(member(owner) || nameOf(owner))))

const returnedWord = (node: Node): boolean =>
  node.type === "BlockStatement"
    ? A.some(nodes(node["body"]), returnedWord)
    : node.type === "ReturnStatement" && O.exists(child(node, "argument"), word)

/** Two text alternatives on either side of a comparison with one, including a guard return followed by a return. */
export const pluralOffsets: ListedSpec["offsets"] = dual(2, (program: Node, _read: ListedSource) =>
  offsetsIn(program)((node) => {
    // A helper can call its string parameters anything. Their annotations distinguish them from numeric alternatives.
    if (
      node.type === "FunctionDeclaration" ||
      node.type === "ArrowFunctionExpression" ||
      node.type === "FunctionExpression"
    ) {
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
              if (choice.type !== "ConditionalExpression" || !O.exists(child(choice, "test"), countChoice))
                return O.none()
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
    }
    if (node.type === "SwitchStatement") {
      const cases = nodes(node["cases"])
      const saysWord = (branch: Node) => A.some(nodes(branch["consequent"]), returnedWord)
      return A.some(cases, (branch) => !isNode(branch["test"]) && saysWord(branch)) &&
        A.some(cases, (branch) => O.exists(child(branch, "test"), (v) => v["value"] === 1) && saysWord(branch))
        ? [node.start]
        : []
    }
    if (node.type === "BlockStatement") {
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
    const givesWord = node.type === "IfStatement" ? returnedWord : word
    return (node.type === "IfStatement" || node.type === "ConditionalExpression") &&
      O.exists(child(node, "test"), countChoice) &&
      O.exists(child(node, "consequent"), givesWord) &&
      O.exists(child(node, "alternate"), givesWord)
      ? [node.start]
      : []
  })
)

/** Only annotation arguments count. A schema field named message and a diagnostic object's message are ordinary data. */
export const messageOffsets: ListedSpec["offsets"] = dual(2, (program: Node, read: ListedSource) => {
  if (!/message/.test(read.source)) return []
  const schemaNames = A.flatMap(nodes(program["body"]), (stmt) =>
    O.exists(child(stmt, "source"), (src) => textOf(src) === "effect/Schema")
      ? A.map(nodes(stmt["specifiers"]), (spec) => specifierName(child(spec, "local")))
      : []
  )
  return offsetsIn(program)((node) => {
    if (node.type !== "CallExpression" || !isNode(node["callee"])) return []
    const callee = node["callee"]
    const method = member(callee) || nameOf(callee)
    const schemaCall = O.exists(
      child(callee, "object"),
      (owner) => A.contains(schemaNames, nameOf(owner)) || nameOf(owner) === "S"
    )
    if (
      !/^(?:annotate(?:Key)?|annotations|annoteSchema)$/.test(method) &&
      !(schemaCall && /^(?:is[A-Z]|makeFilter|filter|check|makeCheck)/.test(method))
    )
      return []
    return A.flatMap(nodes(node["arguments"]), (arg) =>
      A.map(
        A.filter(nodes(arg["properties"]), (field) => property(field) === "message"),
        (field) => field.start
      )
    )
  })
})

/** Variant prefixes can include arbitrary selectors. Match only the final utility and count each class. */
const direction =
  /(?:^|[\s:])!?-?(?:(?:ml|mr|pl|pr|left|right)-[^\s:]+|text-(?:left|right)|(?:border|rounded)-(?:l|r|tl|tr|bl|br)(?:-[^\s:]+)?)(?=!?\s|!?$)/g

/** Tailwind utility tokens in screen source literals and the static parts of interpolated class lists. */
export const directionOffsets: ListedSpec["offsets"] = dual(2, (program: Node, _read: ListedSource) =>
  offsetsIn(program)((node) => {
    if (node.type !== "Literal" && node.type !== "TemplateElement") return []
    const text = literalText(node)
    return A.map(A.fromIterable(Str.matchAll(text, direction)), (match) => node.start + (match.index ?? 0))
  })
)

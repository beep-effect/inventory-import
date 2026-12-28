/**
 * One source file read from its syntax tree and the type-checker into the records of the documentation model: a
 * record for each export (a declaration, a name re-exported, a namespace), for each type declared in an exported
 * namespace and for each member of theirs that carries a block, each with its block read into sections, examples,
 * tags and links, every link with the declaration the type-checker gave its name. A port of `parseSourceFileDocs` of
 * Effect's `@effect/jsdocs` and the functions it calls.
 *
 * **Details**
 *
 * The module documented is never imported: everything is read from the tree and the checker's symbols. Effect keeps
 * a declaration only when its block keeps the layout; here every export has a record, its lead absent when it has no
 * block, so a law can say which block is missing. A member, as in Effect, has a record only when it carries a block.
 * A name imported into the file and linked is followed through its import to its declaration, and so is a name
 * re-exported. Each link is left unresolved here; the model resolves them once it holds every record.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Chunk from "effect/Chunk"
import * as Filter from "effect/Filter"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as MutableHashMap from "effect/MutableHashMap"
import * as MutableHashSet from "effect/MutableHashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { ts } from "ts-morph"

import type {
  DocAnnotations,
  DocApi,
  DocBucket,
  DocDiagnostic,
  DocForm,
  DocLink,
  DocLinkSymbol,
  DocModule,
  DocOverload,
  DocRange,
  DocScope,
  DocSeeTag,
  DocTwin,
  DocTwinForm
} from "@beep/doc-model/DocModel.schema"
import { DocCategory, DocLinkResolution, DocSignatures } from "@beep/doc-model/DocModel.schema"

import { memberOverloads } from "../Laws/DocOverloads.check.ts"
import type { BlockProblem } from "./DocBlock.rules.ts"
import { fenceStretches, readScopedBlock } from "./DocBlock.rules.ts"
import { companionInventory } from "./DocCompanions.rules.ts"
import type { Imports } from "./DocFacets.rules.ts"
import {
  annotationsOf,
  dualCall,
  facetsOf,
  importsOf,
  kindOfFile,
  overloadsOf,
  printSignature
} from "./DocFacets.rules.ts"
import type { WrittenLink } from "./DocLinks.rules.ts"
import { isUrlTarget, writtenLink, writtenLinks } from "./DocLinks.rules.ts"

/**
 * What a file is read against: the repository's root, the file from it, its module's import path, whether its
 * package's `exports` open the module, and the type-checker of its project.
 *
 * @category models
 */
export interface SourceContext {
  readonly root: string
  readonly file: string
  readonly moduleName: string
  readonly exported: boolean
  readonly checker: ts.TypeChecker
  readonly program?: ts.Program
}

/**
 * A file read: its records, each link still unresolved, and what the reading found wrong in its blocks and links.
 *
 * @category models
 */
export interface SourceReading {
  readonly module: ModuleParts
  readonly apis: ReadonlyArray<DocApi.Encoded>
  readonly diagnostics: ReadonlyArray<DocDiagnostic.Encoded>
  readonly fingerprintSources: ReadonlyArray<FingerprintSource>
  readonly companionDirections: ReadonlyArray<readonly [string, string]>
  readonly companionDiagnostics: ReturnType<typeof companionInventory>["diagnostics"]
}

/**
 * The source of one documented export's code and block hashes.
 *
 * @category models
 */
export interface FingerprintSource {
  readonly id: string
  readonly reviewCategory: boolean
  readonly categoryMissing: boolean
  readonly alias: O.Option<string>
  readonly file: string
  readonly code: string
  readonly block: O.Option<{ readonly text: string; readonly range: DocRange.Encoded }>
  readonly range: DocRange.Encoded
  readonly line: number
  readonly segments: ReadonlyArray<{ readonly file: string; readonly text: string }>
}

/**
 * The parts of a module's record a file gives: its kind and its module block, each link of the block still
 * unresolved.
 *
 * @category models
 */
export type ModuleParts = Pick<
  DocModule.Encoded,
  "kind" | "description" | "examples" | "tags" | "see" | "links" | "signatureLinks"
>

/**
 * The resolution a link holds until the model resolves it.
 *
 * @category constants
 */
export const unresolvedLink: DocLink.Encoded["resolution"] = DocLinkResolution.cases.Unresolved.make({
  reason: "NotFound",
  candidates: []
})

// A block read, with its links tied to their declarations.
interface Block {
  readonly raw: string
  readonly range: DocRange.Encoded
  readonly reading: ReturnType<typeof readScopedBlock>
  readonly see: ReadonlyArray<DocSeeTag.Encoded>
  readonly links: ReadonlyArray<DocLink.Encoded>
}

// What one record is made from.
interface RecordInput {
  readonly scope: DocScope.Encoded
  readonly bucket: DocBucket.Encoded | null
  readonly apiName: string
  readonly localName: string
  readonly signature: string | null
  readonly parentApiName: string | null
  readonly namespacePath: ReadonlyArray<string>
  readonly memberPath: ReadonlyArray<string>
  readonly sourcePath: ReadonlyArray<string | number>
  readonly range: DocRange.Encoded
  readonly block: O.Option<Block>
  readonly facets: Facets
}

// The facets a record is given beside its block: its form, the role its form decides, its overloads and its
// annotation.
interface Facets {
  readonly form: O.Option<DocForm.Encoded>
  readonly role: O.Option<DocCategory.Encoded>
  readonly overloads: ReadonlyArray<DocOverload.Encoded>
  readonly annotations: O.Option<DocAnnotations.Encoded>
}

const noFacets: Facets = { form: O.none(), role: O.none(), overloads: [], annotations: O.none() }

// The expression that gives a declaration its value: an export assignment's, or a variable's initializer.
const valueExpression = (declaration: ts.Node): ts.Expression | undefined => {
  if (ts.isExportAssignment(declaration)) return declaration.expression
  return ts.isVariableDeclaration(declaration) ? declaration.initializer : undefined
}

// Whether a dual declares both its data-first and its data-last overload.
const bothForms = (overloads: ReadonlyArray<DocOverload.Encoded>): boolean =>
  A.every(["DataFirst", "DataLast"], (form) => A.some(overloads, (overload) => overload.form === form))

// The forms whose annotations are read.
const annotatedForms: ReadonlyArray<DocForm.Encoded> = ["Schema", "Class", "Constant"]

const emptyBlock: Pick<DocApi.Encoded, "description" | "examples" | "tags" | "see" | "links"> = {
  description: { lead: null, whenToUse: null, details: null, gotchas: null },
  examples: [],
  tags: { category: null, deprecated: null, default: null },
  see: [],
  links: []
}

const rangeOf = (node: ts.Node): DocRange.Encoded => [node.getStart(), node.getEnd()]

const hasModifier =
  (kind: ts.SyntaxKind) =>
  (node: ts.Node): boolean =>
    ts.canHaveModifiers(node) && A.some(ts.getModifiers(node) ?? [], (modifier) => modifier.kind === kind)

const isExported = hasModifier(ts.SyntaxKind.ExportKeyword)
const isDefault = hasModifier(ts.SyntaxKind.DefaultKeyword)
const isPrivate = hasModifier(ts.SyntaxKind.PrivateKeyword)

// A file path from the root, written with `/`.
const fromRoot =
  (root: string) =>
  (file: string): string =>
    Str.startsWith(`${root}/`)(file) ? Str.slice(root.length + 1)(file) : file

/**
 * Recognizes the package documentation block attached to a module's first statement.
 *
 * @category predicates
 */
export const isModuleBlock = (doc: ts.JSDoc): boolean =>
  doc.parent === (doc.getSourceFile().statements[0] ?? doc.getSourceFile().endOfFileToken) &&
  A.some(doc.tags ?? [], (tag) => {
    if (tag.tagName.text !== "packageDocumentation") return false
    const position = tag.pos - doc.pos
    return !A.some(fenceStretches(doc.getText()), ([start, end]) => start <= position && position < end)
  })

/**
 * The declaration's API block, with its own block taking precedence over a shared one.
 *
 * @category getters
 */
export const declarationDoc = (node: ts.Node): O.Option<ts.JSDoc> => {
  const docs = A.filter(A.filter(ts.getJSDocCommentsAndTags(node), ts.isJSDoc), (doc) => !isModuleBlock(doc))
  return O.orElse(
    A.findLast(docs, (doc) => doc.parent === node),
    () => A.last(docs)
  )
}

type LinkNode = ts.JSDocLink | ts.JSDocLinkCode | ts.JSDocLinkPlain

interface FoundLink {
  readonly node: LinkNode
  readonly inSee: boolean
}

const isLinkNode = (node: ts.Node): node is LinkNode =>
  ts.isJSDocLink(node) || ts.isJSDocLinkCode(node) || ts.isJSDocLinkPlain(node)

// Every link node of a block, and whether a `@see` tag holds it.
const linkNodesOf = (doc: ts.JSDoc): ReadonlyArray<FoundLink> => {
  let found = Chunk.empty<FoundLink>()
  const visit =
    (inSee: boolean) =>
    (node: ts.Node): undefined => {
      if (isLinkNode(node)) {
        found = Chunk.append(found, { node, inSee })
        return undefined
      }
      ts.forEachChild(node, visit(inSee || ts.isJSDocSeeTag(node)))
      return undefined
    }
  ts.forEachChild(doc, visit(false))
  return Chunk.toReadonlyArray(found)
}

// The symbol a name means: an exported declaration's own symbol for the local one a lookup finds, and an import
// alias followed to the declaration it names.
const unaliased =
  (checker: ts.TypeChecker) =>
  (found: ts.Symbol): ts.Symbol => {
    const symbol = checker.getExportSymbolOfSymbol(found)
    return (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol)
  }

// The symbol a link's name means, through an import alias to the declaration it names. A dotted name is looked up in
// what its owner exports first: the checker works out the owner's whole type to answer, and for `Row.Encoded` finds
// the property every schema inherits before the type written beside the schema.
const symbolOf =
  (checker: ts.TypeChecker) =>
  (name: ts.EntityName | ts.JSDocMemberName): O.Option<ts.Symbol> => {
    const exported = ts.isQualifiedName(name)
      ? symbolOf(checker)(name.left).pipe(
          O.flatMap((owner) => O.fromNullishOr(owner.exports?.get(name.right.escapedText)))
        )
      : O.none()
    const symbol = exported.pipe(
      O.orElse(() => O.fromNullishOr(checker.getSymbolAtLocation(name))),
      O.orElse(() =>
        ts.isQualifiedName(name) || ts.isJSDocMemberName(name)
          ? O.fromNullishOr(checker.getSymbolAtLocation(name.right))
          : O.none()
      )
    )
    return O.map(symbol, unaliased(checker))
  }

const declarationOf = (symbol: ts.Symbol): O.Option<ts.Declaration> =>
  O.orElse(O.fromNullishOr(symbol.valueDeclaration), () => A.head(symbol.getDeclarations() ?? []))

// A name of a symbol's exports or members: a namespace's or a module's export, a class's static or instance member.
const memberOf =
  (checker: ts.TypeChecker) =>
  (symbol: ts.Symbol) =>
  (name: string): O.Option<ts.Symbol> => {
    const key = ts.escapeLeadingUnderscores(name)
    return O.firstSomeOf([
      O.fromNullishOr(symbol.exports?.get(key)),
      O.fromNullishOr(symbol.members?.get(key)),
      (symbol.flags & ts.SymbolFlags.Module) === 0
        ? O.none()
        : A.findFirst(checker.getExportsOfModule(symbol), (found) => found.name === name)
    ])
  }

// The symbol a link's written target names, looked up from where the link is written: the checker gives a link no
// name when its target is on the next line of the comment, so it is found by its text, part by part.
const symbolByTarget =
  (checker: ts.TypeChecker) =>
  (location: ts.Node) =>
  (target: string): O.Option<ts.Symbol> => {
    const parts = A.filter(Str.split(Str.replace(/:[A-Za-z]+$/, "")(target), /[.#]/), Str.isNonEmpty)
    return O.flatMap(
      A.matchLeft(parts, { onEmpty: () => O.none(), onNonEmpty: (head, rest) => O.some({ head, rest }) }),
      ({ head, rest }) =>
        A.reduce(
          rest,
          O.map(O.fromNullishOr(checker.resolveName(head, location, ts.SymbolFlags.All, false)), unaliased(checker)),
          (found, part) =>
            found.pipe(
              O.flatMap((symbol) => memberOf(checker)(symbol)(part)),
              O.map(unaliased(checker))
            )
        )
    )
  }

interface NamedLink {
  readonly node: LinkNode
  readonly target: string
}

type SymbolAt = (found: NamedLink) => O.Option<DocLinkSymbol.Encoded>

interface LinkContext {
  readonly sourceFile: ts.SourceFile
  readonly symbolAt: SymbolAt
}

// The declaration a link node's name resolves to, its file from the root and its stretch; a link the checker read no
// name for is looked up by its written target.
const linkSymbol =
  (context: SourceContext): SymbolAt =>
  (found) =>
    O.fromNullishOr(found.node.name).pipe(
      O.match({
        onNone: () => symbolByTarget(context.checker)(found.node)(found.target),
        onSome: symbolOf(context.checker)
      }),
      O.flatMap((symbol) =>
        O.map(declarationOf(symbol), (declaration) => ({
          file: fromRoot(context.root)(declaration.getSourceFile().fileName),
          range: rangeOf(declaration)
        }))
      )
    )

/**
 * A link's text as the source holds it, read as its block's text reads: each line's leading `*` of the comment and the
 * one space after it taken off, as Effect reads a link from the block's description.
 *
 * @category converting
 */
export const linkSource = (source: string): string => Str.replace(/[ \t]*\r?\n[ \t]*\*?[ \t]?/g, "\n")(source)

// A link's writing with its spacing made alike: a `@see` tag's text trims each line, the source does not.
const linkKey = (written: string): string => Str.replace(/\s+/g, " ")(written)

const diagnostic =
  (code: string) =>
  (message: string) =>
  (range: DocRange.Encoded): DocDiagnostic.Encoded => ({ code, message, range })

// What a dual missing an overload is told: its shared block's lead when it has none, and both overloads.
const incompleteDual = (site: {
  readonly name: string
  readonly range: DocRange.Encoded
  readonly lead: string | null
}): ReadonlyArray<DocDiagnostic.Encoded> => {
  const at = diagnostic("dual-overload")
  return [
    ...(site.lead === null ? [at(`${site.name}: The dual needs a shared block with a lead`)(site.range)] : []),
    at(`${site.name}: Declare the data-first and data-last overloads with their blocks`)(site.range)
  ]
}

interface ReadLink {
  readonly written: WrittenLink
  readonly node: LinkNode
  readonly symbol: O.Option<DocLinkSymbol.Encoded>
}

const docLink = (read: ReadLink): DocLink.Encoded => ({
  raw: read.written.raw,
  target: read.written.target,
  text: read.written.text,
  range: [read.node.pos, read.node.end],
  symbol: O.getOrNull(read.symbol),
  resolution: unresolvedLink
})

// A block's links read and tied to their declarations, with what is wrong with any: Effect's link diagnostics.
const blockOf =
  (link: LinkContext) =>
  (doc: ts.JSDoc): { readonly block: Block; readonly diagnostics: ReadonlyArray<DocDiagnostic.Encoded> } => {
    const text = link.sourceFile.text
    const raw = Str.slice(doc.pos, doc.end)(text)
    const reading = readScopedBlock({ raw, moduleHeader: isModuleBlock(doc), doc })
    const fences = [
      ...fenceStretches(raw),
      ...A.map(
        A.fromIterable(Str.matchAll(/(?<!`)(`+)(?!`)[^\n]*?\1(?!`)/g)(raw)),
        (match): readonly [number, number] => {
          const start = match.index ?? 0
          return [start, start + match[0].length]
        }
      )
    ]
    const inFence = (node: LinkNode): boolean =>
      A.some(fences, ([start, end]) => node.pos - doc.pos >= start && node.pos - doc.pos < end)
    const problems = A.map(reading.problems, (found: BlockProblem) =>
      diagnostic(found.code)(found.message)([doc.pos + found.range[0], doc.pos + found.range[1]])
    )
    const links = A.map(
      A.filter(linkNodesOf(doc), (found) => !inFence(found.node)),
      (found) => {
        const written = writtenLink(linkSource(Str.slice(found.node.pos, found.node.end)(text)))
        const range: DocRange.Encoded = [found.node.pos, found.node.end]
        if (Str.isEmpty(written.target)) {
          return {
            diagnostic: O.some(diagnostic("malformed-link")(`Malformed JSDoc inline link: ${written.raw}`)(range)),
            link: O.none()
          }
        }
        if (isUrlTarget(written.target)) {
          return {
            diagnostic: O.some(
              diagnostic("url-link")(`JSDoc inline link must target a TypeScript symbol: ${written.raw}`)(range)
            ),
            link: O.none()
          }
        }
        const symbol = link.symbolAt({ node: found.node, target: written.target })
        return {
          diagnostic: O.isNone(symbol)
            ? O.some(diagnostic("unresolved-link")(`Unresolved JSDoc inline link: ${written.raw}`)(range))
            : O.none(),
          link: O.some({ found, read: { written, node: found.node, symbol } })
        }
      }
    )
    const diagnostics = A.appendAll(problems, A.getSomes(A.map(links, (link) => link.diagnostic)))
    const read = A.getSomes(A.map(links, (link) => link.link))
    const inline = A.map(
      A.filter(read, (entry) => !entry.found.inSee),
      (entry) => docLink(entry.read)
    )
    // A `@see` tag's links are read from its text, then tied in order to the link nodes the checker read in the tags.
    const seeRead = A.filter(read, (entry) => entry.found.inSee)
    const [, see] = A.mapAccum(reading.see, HashSet.empty<number>(), (used, seeText) => {
      const [seen, links] = A.mapAccum(
        A.filter(writtenLinks(seeText), (written) => !isUrlTarget(written.target) && Str.isNonEmpty(written.target)),
        used,
        (used, written) => {
          const entry = A.findFirst(
            seeRead,
            (entry) =>
              linkKey(entry.read.written.raw) === linkKey(written.raw) && !HashSet.has(used, entry.read.node.pos)
          )
          return O.match(entry, {
            onNone: () => [used, O.none<DocLink.Encoded>()] as const,
            onSome: (entry) => [HashSet.add(used, entry.read.node.pos), O.some(docLink(entry.read))] as const
          })
        }
      )
      return [seen, { text: seeText, links: A.getSomes(links) } satisfies DocSeeTag.Encoded]
    })
    return { block: { raw, range: [doc.pos, doc.end], reading, see, links: inline }, diagnostics }
  }

// A value's signature: each call signature of its type as a `declare function` line, as the checker prints it.
const signatureOf =
  (context: SourceContext) =>
  (named: { readonly name: string; readonly node: ts.Node }): string | null => {
    const print = printSignature({ checker: context.checker, root: context.root })(named)
    const lines = O.fromNullishOr(context.checker.getSymbolAtLocation(named.node)).pipe(
      O.map((symbol) =>
        (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : context.checker.getAliasedSymbol(symbol)
      ),
      O.match({
        onNone: () => A.empty<string>(),
        onSome: (symbol) =>
          A.dedupe(A.map(context.checker.getTypeOfSymbolAtLocation(symbol, named.node).getCallSignatures(), print))
      })
    )
    return A.isReadonlyArrayEmpty(lines) ? null : A.join(lines, "\n")
  }

type NamedMember =
  | ts.PropertySignature
  | ts.MethodSignature
  | ts.PropertyDeclaration
  | ts.MethodDeclaration
  | ts.GetAccessorDeclaration
  | ts.SetAccessorDeclaration

const namedMemberKinds: ReadonlyArray<(member: ts.Node) => member is NamedMember> = [
  ts.isPropertySignature,
  ts.isMethodSignature,
  ts.isPropertyDeclaration,
  ts.isMethodDeclaration,
  ts.isGetAccessorDeclaration,
  ts.isSetAccessorDeclaration
]

const isNamedMember = (member: ts.Node): member is NamedMember => A.some(namedMemberKinds, (is) => is(member))

const memberName = (member: ts.TypeElement | ts.ClassElement): O.Option<string> => {
  if (!isNamedMember(member)) return O.none()
  const name = member.name
  if (ts.isPrivateIdentifier(name)) return O.none()
  const written = ts.isComputedPropertyName(name) ? name.expression.getText() : name.getText()
  return O.liftPredicate(Str.replace(/^['"]|['"]$/g, "")(written), Str.isNonEmpty)
}

const memberType = (member: ts.TypeElement | ts.ClassElement): O.Option<ts.TypeNode> =>
  ts.isPropertySignature(member) ||
  ts.isMethodSignature(member) ||
  ts.isPropertyDeclaration(member) ||
  ts.isMethodDeclaration(member) ||
  ts.isGetAccessorDeclaration(member) ||
  ts.isSetAccessorDeclaration(member)
    ? O.fromNullishOr(member.type)
    : O.none()

// A member with a block, its name, its stretch and its own members.
interface Member {
  readonly name: string
  readonly range: DocRange.Encoded
  readonly doc: ts.JSDoc
  readonly members: ReadonlyArray<Member>
}

type InnerTypes = (node: ts.TypeNode) => O.Option<ReadonlyArray<ts.TypeNode>>

// The type nodes a type written in place is made of, by its kind, tried in order.
const innerTypeReaders: ReadonlyArray<InnerTypes> = [
  (node) => (ts.isUnionTypeNode(node) || ts.isIntersectionTypeNode(node) ? O.some(node.types) : O.none()),
  (node) => (ts.isParenthesizedTypeNode(node) || ts.isTypeOperatorNode(node) ? O.some([node.type]) : O.none()),
  (node) => (ts.isArrayTypeNode(node) ? O.some([node.elementType]) : O.none()),
  (node) =>
    ts.isConditionalTypeNode(node)
      ? O.some([node.checkType, node.extendsType, node.trueType, node.falseType])
      : O.none(),
  (node) => (ts.isTypeReferenceNode(node) ? O.some(node.typeArguments ?? []) : O.none()),
  (node) => (ts.isMappedTypeNode(node) ? O.some(O.fromNullishOr(node.type).pipe(O.toArray)) : O.none()),
  (node) => (ts.isIndexedAccessTypeNode(node) ? O.some([node.objectType, node.indexType]) : O.none()),
  (node) => (ts.isFunctionTypeNode(node) || ts.isConstructorTypeNode(node) ? O.some([node.type]) : O.none())
]

const innerTypes = (node: ts.TypeNode): ReadonlyArray<ts.TypeNode> =>
  O.getOrElse(
    A.findFirst(innerTypeReaders, (read): O.Option<ReadonlyArray<ts.TypeNode>> => read(node)),
    () => A.empty<ts.TypeNode>()
  )

// The documented members of a type written in place: Effect's `parseMembersFromTsType`.
const membersOfType = (type: O.Option<ts.TypeNode>): ReadonlyArray<Member> =>
  O.match(type, {
    onNone: () => A.empty<Member>(),
    onSome: (node): ReadonlyArray<Member> =>
      ts.isTypeLiteralNode(node)
        ? membersOf(node.members)
        : A.flatMap(innerTypes(node), (item) => membersOfType(O.some(item)))
  })

// The members of an interface, a class or a type literal that carry a block: Effect's `parseTsMembers`, private ones
// left out.
const membersOf = (members: ReadonlyArray<ts.TypeElement | ts.ClassElement>): ReadonlyArray<Member> =>
  A.filterMap(
    members,
    Filter.fromPredicateOption((member) => {
      if (
        ts.isCallSignatureDeclaration(member) ||
        ts.isConstructSignatureDeclaration(member) ||
        ts.isIndexSignatureDeclaration(member) ||
        ts.isConstructorDeclaration(member) ||
        isPrivate(member)
      ) {
        return O.none()
      }
      return O.flatMap(declarationDoc(member), (doc) =>
        O.map(memberName(member), (name) => ({
          name,
          range: rangeOf(member),
          doc,
          members: membersOfType(memberType(member))
        }))
      )
    })
  )

// The documented members of a declaration: Effect's `parseDeclarationMembersTs`.
const declarationMembers = (node: ts.Node): ReadonlyArray<Member> => {
  if (ts.isInterfaceDeclaration(node) || ts.isClassDeclaration(node)) return membersOf(node.members)
  if (ts.isTypeAliasDeclaration(node)) return membersOfType(O.some(node.type))
  if (ts.isVariableDeclaration(node)) return membersOfType(O.fromNullishOr(node.type))
  if (ts.isFunctionDeclaration(node)) return membersOfType(O.fromNullishOr(node.type))
  return A.empty<Member>()
}

// A record of the model from what it is made of: Effect's `makeApi`, with this model's empty facets.
const recordOf =
  (context: SourceContext) =>
  (input: RecordInput): DocApi.Encoded => {
    const apiFqn = `${context.moduleName}.${input.apiName}`
    const importable = input.scope === "RootDeclaration" && context.exported
    const parts = O.match(input.block, {
      onNone: () => emptyBlock,
      onSome: (block) => ({
        description: block.reading.description,
        examples: block.reading.examples,
        tags: block.reading.tags,
        see: block.see,
        links: block.links
      })
    })
    const written = parts.tags.category
    return {
      id: `${input.scope}:${input.bucket ?? "none"}:${apiFqn}`,
      scope: input.scope,
      moduleName: context.moduleName,
      apiName: input.apiName,
      localName: input.localName,
      signature: input.signature,
      parentApiName: input.parentApiName,
      apiFqn,
      hasFqnCollision: false,
      bucket: input.bucket,
      importable,
      namespacePath: input.namespacePath,
      memberPath: input.memberPath,
      source: { file: context.file, path: input.sourcePath, range: input.range },
      ...parts,
      importGuidance:
        importable &&
        input.bucket === "Value" &&
        input.apiName !== "default" &&
        /^[$A-Z_a-z][$\w]*$/.test(input.apiName)
          ? {
              style: "NamedModule",
              importDeclaration: `import { ${input.apiName} } from "${context.moduleName}"`,
              usage: input.apiName
            }
          : null,
      kind: O.getOrNull(kindOfFile(context.file)),
      form: O.getOrNull(input.facets.form),
      category: O.match(input.facets.role, {
        onSome: (role) => ({ role, from: "Generated" as const }),
        onNone: () => (written !== null && DocCategory.is(written) ? { role: written, from: "Written" as const } : null)
      }),
      overloads: input.facets.overloads,
      twins: [],
      annotations: O.getOrNull(input.facets.annotations)
    }
  }

// The parts of a root declaration that differ by its syntax.
interface Root {
  readonly name: string
  readonly bucket: DocBucket.Encoded
  readonly nameNode: ts.Node
  readonly docHost: ts.Node
  readonly rangeNode: ts.Node
  readonly membersHost: ts.Node
  readonly codePrefix?: string
  /** The declaration its facets are read from: itself, or the one a name passed on names. */
  readonly declaration: O.Option<ts.Node>
  /** A `const` or a class can hold twins; a type alias or an interface can be one. */
  readonly twin: "Holds" | DocTwinForm.Encoded | "None"
}

/** A function declaration's overloads written in this file, by the symbol its name has. */
const localOverloads = ({
  declaration,
  sourceFile,
  checker
}: {
  readonly declaration: ts.Node
  readonly sourceFile: ts.SourceFile
  readonly checker: ts.TypeChecker
}): ReadonlyArray<ts.Node> =>
  declaration.getSourceFile() === sourceFile && ts.isFunctionDeclaration(declaration) && declaration.name !== undefined
    ? A.filter(
        checker.getSymbolAtLocation(declaration.name)?.getDeclarations() ?? [],
        (node) => ts.isFunctionDeclaration(node) && node.getSourceFile() === sourceFile
      )
    : []

/**
 * The nodes a declaration's fingerprint covers: its range, and its declaration when that is apart in this file, or
 * its overloads, and a block-scoped `const`'s flags as the fingerprint's prefix.
 */
const fingerprintOf = ({
  root,
  declaration,
  sourceFile,
  checker
}: {
  readonly root: Root
  readonly declaration: ts.Node
  readonly sourceFile: ts.SourceFile
  readonly checker: ts.TypeChecker
}): { readonly code: ReadonlyArray<ts.Node>; readonly prefix: string } => {
  const overloads = localOverloads({ declaration, sourceFile, checker })
  const apart = declaration.getSourceFile() === sourceFile && declaration !== root.rangeNode
  const alone = declaration === root.rangeNode ? overloads : [root.rangeNode, ...overloads]
  const code = A.isReadonlyArrayEmpty(overloads) ? (apart ? [root.rangeNode, declaration] : [root.rangeNode]) : alone
  const prefix =
    ts.isVariableDeclaration(declaration) && ts.isVariableDeclarationList(declaration.parent)
      ? `${declaration.parent.flags & ts.NodeFlags.BlockScoped}`
      : ""
  return { code, prefix }
}

const bindingNames = (name: ts.BindingName): ReadonlyArray<ts.Identifier> =>
  ts.isIdentifier(name)
    ? [name]
    : A.flatMap(name.elements, (element) => (ts.isBindingElement(element) ? bindingNames(element.name) : []))

// A name an export list passes on, read as a type when the list, the name or what it names is only a type.
const specifierRoot = ({
  checker,
  statement,
  specifier
}: {
  readonly checker: ts.TypeChecker
  readonly statement: ts.ExportDeclaration
  readonly specifier: ts.ExportSpecifier
}): Root => {
  const target = O.map(O.fromNullishOr(checker.getSymbolAtLocation(specifier.name)), (symbol) =>
    (symbol.flags & ts.SymbolFlags.Alias) === 0 ? symbol : checker.getAliasedSymbol(symbol)
  )
  const typeOnly =
    statement.isTypeOnly ||
    specifier.isTypeOnly ||
    O.exists(target, (symbol) => (symbol.flags & ts.SymbolFlags.Value) === 0)
  const from = statement.moduleSpecifier?.getText() ?? ""
  return {
    name: specifier.name.getText(),
    bucket: typeOnly ? "Type" : "Value",
    nameNode: specifier.name,
    docHost: specifier,
    rangeNode: specifier,
    membersHost: specifier,
    codePrefix: `${statement.isTypeOnly}:${from}`,
    declaration: O.flatMap(target, declarationOf),
    twin: "None"
  }
}

type RootReader = (statement: ts.Statement) => O.Option<ReadonlyArray<Root>>

// Each name a variable statement binds, destructured names included; a `const` holds a twin.
const variableRoots: RootReader = (statement) => {
  if (!ts.isVariableStatement(statement)) return O.none()
  const twin = (statement.declarationList.flags & ts.NodeFlags.Const) !== 0 ? "Holds" : "None"
  return O.some(
    A.flatMap(statement.declarationList.declarations, (declaration) =>
      A.map(bindingNames(declaration.name), (name): Root => ({
        name: name.text,
        bucket: "Value",
        nameNode: name,
        docHost: declaration,
        rangeNode: ts.isIdentifier(declaration.name) ? declaration : name,
        membersHost: declaration,
        declaration: ts.isIdentifier(declaration.name) ? O.some(declaration) : O.none(),
        twin
      }))
    )
  )
}

// A function or a class, by its name or as the default; a named class holds a twin.
const declaredRoots: RootReader = (statement) => {
  if (!ts.isFunctionDeclaration(statement) && !ts.isClassDeclaration(statement)) return O.none()
  const exported = isDefault(statement)
  const named = O.fromNullishOr(statement.name)
  const name = exported ? O.some("default") : O.map(named, (identifier) => identifier.text)
  if (O.isNone(name)) return O.some([])
  const twin = ts.isClassDeclaration(statement) && !exported ? "Holds" : "None"
  return O.some([
    {
      name: name.value,
      bucket: "Value",
      nameNode: O.getOrElse(named, (): ts.Node => statement),
      docHost: statement,
      rangeNode: statement,
      membersHost: statement,
      declaration: O.some(statement),
      twin
    }
  ])
}

// `export default` and `export =`.
const assignedRoots: RootReader = (statement) =>
  ts.isExportAssignment(statement)
    ? O.some([
        {
          name: statement.isExportEquals === true ? "export=" : "default",
          bucket: "Value",
          nameNode: statement.expression,
          docHost: statement,
          rangeNode: statement,
          membersHost: statement.expression,
          declaration: O.some(statement),
          twin: "None"
        }
      ])
    : O.none()

// An interface or a type alias, a twin of the value of its name.
const typeRoots: RootReader = (statement) =>
  ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)
    ? O.some([
        {
          name: statement.name.text,
          bucket: "Type",
          nameNode: statement.name,
          docHost: statement,
          rangeNode: statement,
          membersHost: statement,
          declaration: O.some(statement),
          twin: ts.isInterfaceDeclaration(statement) ? "Interface" : "Type"
        }
      ])
    : O.none()

const rootReaders: ReadonlyArray<RootReader> = [variableRoots, declaredRoots, assignedRoots, typeRoots]

const rootsOf = (statement: ts.Statement): ReadonlyArray<Root> =>
  O.getOrElse(
    A.findFirst(rootReaders, (read): O.Option<ReadonlyArray<Root>> => read(statement)),
    () => A.empty<Root>()
  )

// A type, an interface or a namespace at the root of a file, by its record's place, which may be a value's twin.
interface TwinCandidate {
  readonly index: number
  readonly name: string
  readonly binding: string
  readonly form: DocTwinForm.Encoded
  readonly node: ts.Node
  readonly sourcePath: ReadonlyArray<string | number>
}

const twinFlags = ts.TypeFormatFlags.UseSingleQuotesForStringLiteralType

// The records of a file with each twin folded into the record of the `const` or class it shares a name with: the
// value is the record, and a type alias, an interface and a namespace of its name are its twins, in their order. A
// namespace's declarations keep their records, inside the value's name.
const mergeTwins = (input: {
  readonly apis: ReadonlyArray<DocApi.Encoded>
  readonly holders: HashMap.HashMap<string, number>
  readonly twinCandidates: ReadonlyArray<TwinCandidate>
  readonly checker: ts.TypeChecker
  readonly printed: boolean
}): ReadonlyArray<DocApi.Encoded> => {
  const folded = A.filter(input.twinCandidates, (candidate) => HashMap.has(input.holders, candidate.binding))
  if (A.isReadonlyArrayEmpty(folded)) return input.apis
  const dropped = HashSet.fromIterable(A.map(folded, (candidate) => candidate.index))
  const twins = A.getSomes(
    A.map(folded, (candidate) =>
      O.map(
        O.all({ holder: HashMap.get(input.holders, candidate.binding), record: A.get(input.apis, candidate.index) }),
        ({ holder, record }) => {
          const twin: DocTwin.Encoded = {
            form: candidate.form,
            signature:
              !input.printed ||
              candidate.form === "Namespace" ||
              !(ts.isInterfaceDeclaration(candidate.node) || ts.isTypeAliasDeclaration(candidate.node))
                ? null
                : input.checker.typeToString(
                    input.checker.getTypeAtLocation(candidate.node.name),
                    candidate.node,
                    twinFlags
                  ),
            source: {
              file: record.source.file,
              path: [...candidate.sourcePath, candidate.name],
              range: record.source.range
            },
            hasBlock: O.isSome(declarationDoc(candidate.node))
          }
          return { holder, twin }
        }
      )
    )
  )
  const twinsOf = R.map(
    A.groupBy(twins, ({ holder }) => `${holder}`),
    (twins) => A.map(twins, ({ twin }) => twin)
  )
  return A.filterMap(input.apis, (api, index) =>
    HashSet.has(dropped, index)
      ? Result.failVoid
      : R.get(twinsOf, `${index}`).pipe(
          O.match({ onNone: () => api, onSome: (twins) => ({ ...api, twins }) }),
          Result.succeed
        )
  )
}

// Include the tree's structure as well as its literal tokens. Comments and spacing leave it alone, but a
// newline that changes automatic semicolon insertion changes the tree, and spaces in a literal stay meaningful.
const codeText = (node: ts.Node): string => {
  const source = node.getSourceFile()
  function* parts(): Generator<string> {
    type Frame = { readonly nodes: Iterator<ts.Node>; readonly close: string }
    const stack: Array<Frame> = [{ nodes: [node][Symbol.iterator](), close: "" }]
    let current = stack[0]
    while (current !== undefined) {
      const next = current.nodes.next()
      if (next.done === true) {
        yield current.close
        stack.pop()
        current = stack[stack.length - 1]
        continue
      }
      const child = next.value
      if (ts.isJSDoc(child) || child.getWidth(source) === 0) continue
      const children = child.getChildren(source)
      if (A.isReadonlyArrayEmpty(children)) {
        const token = child.getText(source)
        yield `${child.kind}:${token.length}:${token}`
        continue
      }
      yield `${child.kind}(`
      current = { nodes: children[Symbol.iterator](), close: ")" }
      stack.push(current)
    }
  }
  return A.join(A.fromIterable(parts()), "")
}

const needsCategoryReview = (api: DocApi.Encoded): boolean =>
  api.scope !== "Member" &&
  (api.category?.from === "Written" || (api.category === null && (api.form === "Function" || api.form === "Dual")))

interface ReadInput {
  readonly context: SourceContext
  readonly sourceFile: ts.SourceFile
  // Required, since a record whose signature was not asked for reads as one that has none.
  readonly signatures: DocSignatures
  readonly captureFingerprints?: boolean
  readonly captureCompanions?: boolean
  // A page shows no finding and no link written beside a signature: a reading for pages leaves out both walks.
  readonly pagesOnly?: boolean
}

// One walk of a file for every reading. An untyped one prints no signature and reads no facet or overload.
const readFile = (input: ReadInput & Pick<LinkContext, "symbolAt"> & { readonly typed: boolean }): SourceReading => {
  const { context, sourceFile, typed } = input
  const printed = typed && DocSignatures.is.Every(input.signatures)
  const link: LinkContext = { sourceFile, symbolAt: input.symbolAt }
  const make = recordOf(context)
  let apis = Chunk.empty<DocApi.Encoded>()
  const fingerprintSources = MutableHashMap.empty<string, FingerprintSource>()
  const capture = (site: {
    readonly api: DocApi.Encoded
    readonly block: O.Option<Block>
    readonly code: ReadonlyArray<ts.Node>
    readonly prefix?: string
    readonly alias?: boolean
  }): void => {
    if (input.captureFingerprints !== true || MutableHashMap.has(fingerprintSources, site.api.id)) return
    MutableHashMap.set(fingerprintSources, site.api.id, {
      id: site.api.id,
      reviewCategory: needsCategoryReview(site.api),
      categoryMissing: site.api.category === null,
      alias: site.alias === true ? O.some(site.api.apiName) : O.none(),
      file: context.file,
      code: A.join([site.prefix ?? "", ...A.map(site.code, codeText)], "\u0000"),
      segments: A.map(site.code, (node) => ({
        file: fromRoot(context.root)(node.getSourceFile().fileName),
        text: node.getText()
      })),
      block: O.map(site.block, ({ raw, range }) => ({ text: Str.replaceAll("\r\n", "\n")(raw), range })),
      range: site.api.source.range,
      line: sourceFile.getLineAndCharacterOfPosition(site.api.source.range[0]).line + 1
    })
  }
  let diagnostics = Chunk.empty<DocDiagnostic.Encoded>()
  const blocks = MutableHashMap.empty<number, Block>()
  const read = (doc: O.Option<ts.JSDoc>): O.Option<Block> =>
    O.map(doc, (found) =>
      blocks.pipe(
        MutableHashMap.get(found.pos),
        O.getOrElse(() => {
          const result = blockOf(link)(found)
          diagnostics = Chunk.appendAll(diagnostics, Chunk.fromIterable(result.diagnostics))
          MutableHashMap.set(blocks, found.pos, result.block)
          return result.block
        })
      )
    )
  const signatures = MutableHashSet.empty<number>()
  let signatureLinks = Chunk.empty<DocLink.Encoded>()
  const readSignature = (node: ts.Node): void => {
    if (input.pagesOnly === true) return
    if (node.getSourceFile() !== sourceFile || MutableHashSet.has(signatures, node.pos)) return
    MutableHashSet.add(signatures, node.pos)
    const block = read(declarationDoc(node))
    if (O.isSome(block))
      signatureLinks = Chunk.appendAll(
        signatureLinks,
        Chunk.fromIterable([...block.value.links, ...A.flatMap(block.value.see, (see) => see.links)])
      )
  }
  // The value of each name a `const` or a class declares, by its record's place, and each type, interface and
  // namespace at the root that may be a twin of one.
  let holders = HashMap.empty<string, number>()
  let twinCandidates = Chunk.empty<TwinCandidate>()
  const trackTwin =
    (root: Root) =>
    ({
      binding,
      sourcePath
    }: {
      readonly binding: string
      readonly sourcePath: ReadonlyArray<string | number>
    }): void => {
      const index = apis.length - 1
      if (root.twin === "Holds") holders = HashMap.set(holders, binding, index)
      else if (root.twin !== "None") {
        twinCandidates = Chunk.append(twinCandidates, {
          index,
          name: root.name,
          binding,
          form: root.twin,
          node: root.rangeNode,
          sourcePath
        })
      }
    }
  // The imports of each file a declaration is in: a name passed on is read in its own file.
  const importsByFile = MutableHashMap.empty<string, Imports>()
  const importsFor = (file: ts.SourceFile): Imports =>
    importsByFile.pipe(
      MutableHashMap.get(file.fileName),
      O.getOrElse(() => {
        const found = importsOf(file)
        MutableHashMap.set(importsByFile, file.fileName, found)
        return found
      })
    )
  const facets = (of: {
    readonly nameNode: ts.Node
    readonly declaration: ts.Node
    readonly dual: O.Option<{ readonly name: string; readonly range: DocRange.Encoded; readonly lead: string | null }>
  }): Facets => {
    const { nameNode, declaration } = of
    const imports = importsFor(declaration.getSourceFile())
    return O.match(facetsOf({ imports, checker: context.checker })(declaration), {
      onNone: () => noFacets,
      onSome: (found): Facets => {
        const call = dualCall({ imports, checker: context.checker })(valueExpression(declaration))
        const overloads = O.match(O.all({ call, dual: of.dual }), {
          onNone: () => A.empty<DocOverload.Encoded>(),
          onSome: ({ call, dual }) =>
            overloadsOf({ checker: context.checker, root: context.root, readSignature })({
              name: dual.name,
              nameNode,
              file: declaration.getSourceFile(),
              call,
              range: dual.range
            })
        })
        const incomplete = O.filter(of.dual, () => found.form === "Dual" && !bothForms(overloads))
        if (O.isSome(incomplete))
          diagnostics = Chunk.appendAll(diagnostics, Chunk.fromIterable(incompleteDual(incomplete.value)))
        const form: DocForm.Encoded =
          found.form === "Dual" && (O.isSome(incomplete) || O.isNone(of.dual)) ? "Function" : found.form
        return {
          form: O.some(form),
          role: found.role,
          overloads: O.isSome(incomplete) ? [] : overloads,
          annotations: A.contains(annotatedForms, form) ? annotationsOf(imports)(declaration) : O.none()
        }
      }
    })
  }
  // The module's own block, with its kind.
  const moduleBlockOf = (file: ts.SourceFile): ModuleParts => {
    const host: ts.Node = O.getOrElse(A.head(file.statements), () => file.endOfFileToken)
    const doc = A.findFirst(A.filter(ts.getJSDocCommentsAndTags(host), ts.isJSDoc), isModuleBlock)
    const kind = O.getOrNull(kindOfFile(context.file))
    return doc.pipe(
      read,
      O.match({
        onNone: () => ({ kind, ...emptyBlock }),
        onSome: (block) => ({
          kind,
          description: block.reading.description,
          examples: block.reading.examples,
          tags: block.reading.tags,
          see: block.see,
          links: block.links
        })
      })
    )
  }
  const addMembers = (owner: {
    readonly members: ReadonlyArray<Member>
    readonly parentApiName: string
    readonly namespacePath: ReadonlyArray<string>
    readonly memberPath: ReadonlyArray<string>
    readonly sourcePath: ReadonlyArray<string | number>
  }): void =>
    A.forEach(owner.members, (member, index) => {
      const memberPath = A.append(owner.memberPath, member.name)
      const sourcePath = [...owner.sourcePath, "members", index]
      apis = Chunk.append(
        apis,
        make({
          scope: "Member",
          bucket: null,
          apiName: `${owner.parentApiName}.${A.join(memberPath, ".")}`,
          localName: member.name,
          signature: null,
          parentApiName: owner.parentApiName,
          namespacePath: owner.namespacePath,
          memberPath,
          sourcePath,
          range: member.range,
          block: read(O.some(member.doc)),
          facets: noFacets
        })
      )
      addMembers({ ...owner, members: member.members, memberPath, sourcePath })
    })
  const signature = signatureOf(context)
  // What the type-checker adds to a declaration's record.
  const typesOf = (root: Root) => (site: { readonly range: DocRange.Encoded; readonly lead: string | null }) => ({
    signature: printed && root.bucket === "Value" ? signature({ name: root.name, node: root.nameNode }) : null,
    facets: O.match(root.declaration, {
      onNone: () => noFacets,
      onSome: (declaration) =>
        facets({ nameNode: root.nameNode, declaration, dual: O.some({ ...site, name: root.name }) })
    })
  })
  const addDeclaration =
    (root: Root) =>
    (site: {
      readonly namespacePath: ReadonlyArray<string>
      readonly parentApiName: string | null
      readonly sourcePath: ReadonlyArray<string | number>
      readonly statementBlock: O.Option<Block>
    }): void => {
      const { namespacePath, parentApiName, sourcePath, statementBlock } = site
      const apiName = parentApiName === null ? root.name : `${parentApiName}.${root.name}`
      const range = rangeOf(root.rangeNode)
      const block = declarationDoc(root.docHost).pipe(
        read,
        O.orElse(() => statementBlock)
      )
      const lead = block.pipe(
        O.flatMap((read) => O.fromNullishOr(read.reading.description.lead)),
        O.getOrNull
      )
      const api = make({
        scope: parentApiName === null ? "RootDeclaration" : "NamespaceDeclaration",
        bucket: root.bucket,
        apiName,
        localName: root.name,
        parentApiName,
        namespacePath,
        memberPath: [],
        sourcePath,
        range,
        block,
        ...(typed ? typesOf(root)({ range, lead }) : { signature: null, facets: noFacets })
      })
      apis = Chunk.append(apis, api)
      if (input.captureFingerprints === true) {
        const declaration = O.getOrElse(root.declaration, () => root.docHost)
        const { code, prefix } = fingerprintOf({ root, declaration, sourceFile, checker: context.checker })
        capture({ api, block, code, prefix: root.codePrefix ?? prefix, alias: root.codePrefix !== undefined })
      }
      trackTwin(root)({ binding: apiName, sourcePath })
      addMembers({
        members: declarationMembers(root.membersHost),
        parentApiName: apiName,
        namespacePath,
        memberPath: [],
        sourcePath
      })
    }
  let namespaceIndex = 0
  const addNamespace = (namespace: {
    readonly node: ts.ModuleDeclaration
    readonly outer: ReadonlyArray<string>
    readonly sourcePath: ReadonlyArray<string | number>
  }): void => {
    if (!ts.isIdentifier(namespace.node.name)) return
    const namespacePath = A.append(namespace.outer, namespace.node.name.text)
    const apiName = A.join(namespacePath, ".")
    const block = read(declarationDoc(namespace.node))
    const api = make({
      scope: "Namespace",
      bucket: null,
      apiName,
      localName: namespace.node.name.text,
      signature: null,
      parentApiName: A.isReadonlyArrayEmpty(namespace.outer) ? null : A.join(namespace.outer, "."),
      namespacePath,
      memberPath: [],
      sourcePath: namespace.sourcePath,
      range: rangeOf(namespace.node),
      block,
      facets: { ...noFacets, form: O.some("Namespace") }
    })
    apis = Chunk.append(apis, api)
    capture({ api, block, code: [namespace.node] })
    twinCandidates = Chunk.append(twinCandidates, {
      index: apis.length - 1,
      name: namespace.node.name.text,
      binding: apiName,
      form: "Namespace",
      node: namespace.node,
      sourcePath: namespace.sourcePath
    })
    const body = namespace.node.body
    if (body === undefined) return
    if (ts.isModuleDeclaration(body)) {
      addNamespace({ node: body, outer: namespacePath, sourcePath: [...namespace.sourcePath, "namespaces", 0] })
      return
    }
    if (!ts.isModuleBlock(body)) return
    let declarationIndex = 0
    let nestedIndex = 0
    A.forEach(body.statements, (statement) => {
      if (!isExported(statement)) return
      if (ts.isModuleDeclaration(statement)) {
        addNamespace({
          node: statement,
          outer: namespacePath,
          sourcePath: [...namespace.sourcePath, "namespaces", nestedIndex]
        })
        nestedIndex += 1
        return
      }
      A.forEach(rootsOf(statement), (root) => {
        const sourcePath = [...namespace.sourcePath, "declarations", declarationIndex]
        declarationIndex += 1
        addDeclaration(root)({
          namespacePath,
          parentApiName: apiName,
          sourcePath,
          statementBlock: read(declarationDoc(statement))
        })
      })
    })
  }
  let declarationIndex = 0
  const addRoot =
    (statementBlock: O.Option<Block>) =>
    (root: Root): void => {
      const sourcePath = ["declarations", declarationIndex]
      declarationIndex += 1
      addDeclaration(root)({ sourcePath, namespacePath: [], parentApiName: null, statementBlock })
    }
  const overloaded = MutableHashSet.empty<string>()
  const moduleParts = moduleBlockOf(sourceFile)
  const addExports = (statement: ts.ExportDeclaration): void => {
    const clause = statement.exportClause
    if (clause === undefined) return
    if (ts.isNamespaceExport(clause)) {
      const block = read(declarationDoc(statement))
      const api = make({
        scope: "Namespace",
        bucket: null,
        apiName: clause.name.text,
        localName: clause.name.text,
        signature: statement.getText(),
        parentApiName: null,
        namespacePath: [clause.name.text],
        memberPath: [],
        sourcePath: ["namespaces", namespaceIndex],
        range: rangeOf(statement),
        block,
        facets: { ...noFacets, form: O.some("Namespace") }
      })
      apis = Chunk.append(apis, api)
      capture({ api, block, code: [statement] })
      namespaceIndex += 1
      return
    }
    // A name's block is written in the braces, or above the statement for every name it lists: read once.
    const statementBlock = read(declarationDoc(statement))
    A.forEach(clause.elements, (specifier) =>
      addRoot(statementBlock)(specifierRoot({ checker: context.checker, statement, specifier }))
    )
  }
  // An overloaded function is one record, read from its first declaration: a later one repeats it.
  const repeatsOverload = (statement: ts.Statement): boolean => {
    if (!ts.isFunctionDeclaration(statement) || statement.name === undefined) return false
    if (MutableHashSet.has(overloaded, statement.name.text)) return true
    MutableHashSet.add(overloaded, statement.name.text)
    return false
  }
  const addStatement = (statement: ts.Statement): void => {
    if (!isExported(statement) && !ts.isExportAssignment(statement)) return
    if (ts.isModuleDeclaration(statement)) {
      addNamespace({ node: statement, outer: [], sourcePath: ["namespaces", namespaceIndex] })
      namespaceIndex += 1
      return
    }
    if (ts.isEnumDeclaration(statement)) {
      diagnostics = Chunk.append(diagnostics, diagnostic("enum")("Enums are not allowed")(rangeOf(statement)))
      return
    }
    if (repeatsOverload(statement)) return
    A.forEach(rootsOf(statement), addRoot(read(declarationDoc(statement))))
  }
  A.forEach(sourceFile.statements, (statement) =>
    ts.isExportDeclaration(statement) ? addExports(statement) : addStatement(statement)
  )
  const memberDiagnostics =
    typed && input.pagesOnly !== true
      ? memberOverloads({
          file: context.file,
          source: sourceFile,
          moduleName: context.moduleName,
          program: context.program,
          checker: context.checker,
          readSignature
        })
      : []
  const merged = mergeTwins({
    apis: Chunk.toReadonlyArray(apis),
    holders,
    twinCandidates: Chunk.toReadonlyArray(twinCandidates),
    checker: context.checker,
    printed
  })
  const companions =
    input.captureCompanions === true
      ? companionInventory({ checker: context.checker, sources: [{ sourceFile, apis: merged }] })
      : { directions: [], diagnostics: [] }
  return {
    module: { ...moduleParts, signatureLinks: Chunk.toReadonlyArray(signatureLinks) },
    apis: merged,
    companionDirections: companions.directions,
    companionDiagnostics: companions.diagnostics,
    fingerprintSources:
      input.captureFingerprints === true
        ? A.filterMap(
            merged,
            Filter.fromPredicateOption((api) => MutableHashMap.get(fingerprintSources, api.id))
          )
        : [],
    diagnostics: [...diagnostics, ...memberDiagnostics]
  }
}

/**
 * The records of one source file and what is wrong in its blocks and links, read from its syntax tree and its
 * project's type-checker.
 *
 * **Details**
 *
 * `signatures` says which texts the type-checker prints. Everything else is the same for both answers: a dual's
 * overloads keep their text, since the overload law counts the parameters written there. `pagesOnly` leaves out what
 * only the laws read: the findings on members' overloads and the links written beside a signature.
 *
 * @category converting
 */
export const readSource = (input: ReadInput): SourceReading =>
  readFile({ ...input, symbolAt: linkSymbol(input.context), typed: true })

/**
 * A file's records read for navigation, and the means to tie one of their links to its declaration.
 *
 * @category models
 */
export interface NavigationReading extends Pick<SourceReading, "apis" | "module"> {
  readonly tie: (link: DocLink.Encoded) => DocLink.Encoded
}

/**
 * The records of one source file with every written link still untied.
 *
 * **When to use**
 *
 * Use when only a few links of a file decide the answer. Tying a link and printing a signature make the
 * type-checker work out types, which costs far more than reading the tree.
 *
 * **Details**
 *
 * Names, ranges, blocks and twins match {@link readSource}. Signatures, forms, overloads and annotations are
 * left out, and so are its diagnostics, since an untied link is not an unresolved one. Pass a link to `tie`
 * to receive it with the symbol a full reading gives it.
 *
 * @category converting
 */
export const readNavigation = (input: Pick<ReadInput, "context" | "sourceFile">): NavigationReading => {
  const written = MutableHashMap.empty<number, NamedLink>()
  const { apis, module } = readFile({
    ...input,
    symbolAt: (found) => {
      MutableHashMap.set(written, found.node.pos, found)
      return O.none()
    },
    signatures: "Overloads",
    typed: false
  })
  const symbolAt = linkSymbol(input.context)
  return {
    apis,
    module,
    tie: (link) => ({
      ...link,
      symbol: O.fromNullishOr(link.range).pipe(
        O.flatMap(([start]) => MutableHashMap.get(written, start)),
        O.flatMap(symbolAt),
        O.getOrNull
      )
    })
  }
}

interface ExportMatch {
  readonly value: unknown
  readonly star: O.Option<string>
  readonly specificity: number
  readonly prefix: number
}

const bySpecificity: Order.Order<ExportMatch> = Order.combine(
  Order.mapInput(Order.flip(Order.Number), (match: ExportMatch) => match.specificity),
  Order.mapInput(Order.flip(Order.Number), (match: ExportMatch) => match.prefix)
)

// The entry of an `exports` map that answers a subpath: the exact key, else the most specific `*` pattern, with the
// text the `*` stands for: Effect's `getPackageExportMatch`.
const exportEntry =
  (exports: R.ReadonlyRecord<string, unknown>) =>
  (subpath: string): O.Option<{ readonly value: unknown; readonly star: O.Option<string> }> =>
    R.get(exports, subpath).pipe(
      O.map((value) => ({ value, star: O.none<string>() })),
      O.orElse(() => {
        const matches = A.filterMap(
          R.toEntries(exports),
          Filter.fromPredicateOption(([key, value]) =>
            O.flatMap(Str.indexOf("*")(key), (at): O.Option<ExportMatch> => {
              const prefix = Str.slice(0, at)(key)
              const suffix = Str.slice(at + 1)(key)
              return Str.startsWith(".")(key) &&
                Str.startsWith(prefix)(subpath) &&
                Str.endsWith(suffix)(subpath) &&
                subpath.length >= prefix.length + suffix.length
                ? O.some({
                    value,
                    star: O.some(Str.slice(prefix.length, subpath.length - suffix.length)(subpath)),
                    specificity: prefix.length + suffix.length,
                    prefix: prefix.length
                  })
                : O.none()
            })
          )
        )
        return O.map(A.head(A.sort(matches, bySpecificity)), (match) => ({ value: match.value, star: match.star }))
      })
    )

// Whether an export's value (a path, a list, a map of conditions) opens the expected file: Effect's
// `packageExportTargetMatches`.
const opens =
  (expected: { readonly target: string; readonly star: O.Option<string> }) =>
  (value: unknown): boolean => {
    if (P.isString(value)) {
      const target = O.match(expected.star, { onNone: () => value, onSome: (star) => Str.replaceAll("*", star)(value) })
      return target === expected.target
    }
    if (A.isArray(value)) return A.some(value, opens(expected))
    if (P.isObject(value)) return A.some(R.values(value), opens(expected))
    return false
  }

/**
 * A source file's module and whether the package exports it. Prefer the path matching the source stem, then an
 * exact export alias. An internal module keeps its source stem.
 *
 * @category getters
 */
export const moduleOf = (input: {
  readonly packageName: string
  readonly exports: R.ReadonlyRecord<string, unknown>
  readonly underSrc: string
}): { readonly moduleName: string; readonly exported: boolean } => {
  const bare = Str.replace(/\.tsx?$/, "")(input.underSrc)
  const subpath = bare === "index" ? "" : Str.replace(/\/index$/, "")(bare)
  const exportKey = Str.isEmpty(subpath) ? "." : `./${subpath}`
  const target = `./src/${input.underSrc}`
  const direct = O.exists(exportEntry(input.exports)(exportKey), ({ star, value }) => opens({ target, star })(value))
  const alias = direct
    ? O.some(exportKey)
    : A.findFirst(
        R.keys(input.exports),
        (key) =>
          (key === "." || Str.startsWith("./")(key)) &&
          !Str.includes("*")(key) &&
          opens({ target, star: O.none() })(input.exports[key])
      )
  const published = O.match(alias, { onNone: () => subpath, onSome: (key) => (key === "." ? "" : Str.slice(2)(key)) })
  return {
    moduleName: Str.isEmpty(published) ? input.packageName : `${input.packageName}/${published}`,
    exported: O.isSome(alias)
  }
}

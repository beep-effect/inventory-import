/**
 * The safe fix of `option-identity:check`: an `O.match` whose `onSome` gives its value back is written
 * `O.getOrElse`, from the syntax of one file, its `onNone` copied as it is written. The one thing not to break: a place
 * is rewritten only where `O`, and the `identity` its `onSome` names, can only be Effect's, and an import the rewrites
 * leave unread is removed in the same rewrite as the last of them, so no pass leaves a name read but not imported.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { dual, pipe } from "effect/Function"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import type { Edge, ImportUse, WantedImport } from "./fixReads.ts"
import { declaredIn, edgesIn, importOf, plainArrow } from "./fixReads.ts"
import type { ListedSource } from "./listed.ts"
import type { IdentityMatch } from "./loopLawsCode.ts"
import { identityMatchOf } from "./loopLawsCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, nodesIn, syntaxNodeTypes } from "./tryCode.ts"

/** A span of the text: from its start to the offset after its last character. */
interface Span {
  readonly start: number
  readonly end: number
}

/** What the fix reads of one file: its text, its comments' spans, its tree and every name it declares. */
interface Facts {
  readonly source: string
  readonly comments: ReadonlyArray<Span>
  readonly program: Node
  readonly declared: ReadonlyArray<Node>
}

/** A place the fix rewrites: its match, its member name `match`, its `onNone`, and the import its `onSome` reads. */
interface Place {
  readonly match: IdentityMatch
  readonly member: Node
  readonly onNone: Node
  readonly used: O.Option<ImportUse>
}

/** A place whose `onSome` reads an import, with that import. */
interface UsingPlace {
  readonly place: Place
  readonly used: ImportUse
}

/** The `O` an `O.match` must be: Effect's `Option`, imported whole. */
const optionImport: WantedImport = { name: "O", source: "effect/Option", kind: "ImportNamespaceSpecifier" }

/** The `identity` an `onSome` may be: Effect's own, imported by that name. */
const identityImport: WantedImport = { name: "identity", source: "effect/Function", kind: "ImportSpecifier" }

/** Whether an offset lies in a span. */
const within =
  (span: Span) =>
  (offset: number): boolean =>
    span.start <= offset && offset < span.end

/** The span of a comment the parser gave, when it has one. */
const spanOf = (comment: unknown): O.Option<Span> =>
  P.isObject(comment) && P.isNumber(comment["start"]) && P.isNumber(comment["end"])
    ? O.some({ start: comment["start"], end: comment["end"] })
    : O.none()

/** Whether an identifier is the name of a member read off an object (`x.identity`), not a name in scope. */
const memberName = (edge: Edge): boolean =>
  edge.key === "property" && edge.parent.type === "MemberExpression" && edge.parent["computed"] !== true

/** Whether an identifier is a key written out (`{ identity: 1 }`, a class member), not a name in scope. */
const writtenKey = (edge: Edge): boolean =>
  edge.key === "key" && edge.parent["computed"] !== true && edge.parent["shorthand"] !== true

/** Whether an identifier is the last part of a qualified type name (`F.identity` in a type). */
const qualifiedRight = (edge: Edge): boolean => edge.key === "right" && edge.parent.type === "TSQualifiedName"

/** Whether an identifier that may read a name in scope does not: one of the three positions above. */
const namesNoScope = (edge: Edge): boolean => memberName(edge) || writtenKey(edge) || qualifiedRight(edge)

/** Whether a JSX name is the object of a member name (`<F.Box />`), which reads that object. */
const jsxObject = (edge: Edge): boolean => edge.key === "object" && edge.parent.type === "JSXMemberExpression"

/** Whether a JSX name is an element's own name (`<Box />`, `</Box>`), which may read a name in scope. */
const jsxElementName = (edge: Edge): boolean =>
  edge.key === "name" && (edge.parent.type === "JSXOpeningElement" || edge.parent.type === "JSXClosingElement")

/** Whether a node may read a name in scope: an identifier outside the three positions above, or a JSX name that reads. */
const scopeRead = (edge: Edge): boolean =>
  edge.node.type === syntaxNodeTypes.Identifier
    ? !namesNoScope(edge)
    : edge.node.type === "JSXIdentifier" && (jsxObject(edge) || jsxElementName(edge))

/** Every identifier of the file, JSX names included, that may read `name`, in the order of the source. */
const readsOf =
  (program: Node) =>
  (name: string): ReadonlyArray<Node> =>
    A.map(
      A.filter(edgesIn(program), (edge) => nameOf(edge.node) === name && scopeRead(edge)),
      (edge) => edge.node
    )

/** The import an `onSome` member (`F.identity`) reads: `F`, imported whole from `effect/Function`. */
const ownerImport =
  (facts: Facts) =>
  (member: Node): O.Option<ImportUse> =>
    O.flatMap(child(member, "object"), (owner) =>
      importOf(facts)({ name: nameOf(owner), source: "effect/Function", kind: "ImportNamespaceSpecifier" })
    )

/**
 * What an `onSome` that gives its value back reads: some import for `identity` or `F.identity`, none for a plain
 * arrow; none at all, so the place is left, when it may not be Effect's identity.
 */
const handlerOf =
  (facts: Facts) =>
  (onSome: Node): O.Option<O.Option<ImportUse>> => {
    if (onSome.type === syntaxNodeTypes.Identifier) return O.map(importOf(facts)(identityImport), O.some)
    if (onSome.type === "MemberExpression") return O.map(ownerImport(facts)(onSome), O.some)
    return plainArrow(onSome) ? O.some(O.none()) : O.none()
  }

/** Whether a call is one plain call of `O.match`: no `?.`, no type arguments, one or two arguments and no spread. */
const plainCall = (match: IdentityMatch): boolean =>
  match.call["optional"] !== true &&
  match.callee["optional"] !== true &&
  !isNode(match.call["typeArguments"]) &&
  A.length(match.args) <= 2 &&
  !A.some(match.args, (arg) => arg.type === "SpreadElement")

/** Whether a handler is written `key: value` or as a shorthand: not a method, a getter or a computed key. */
const plainProperty = (property: Node): boolean =>
  property.type === syntaxNodeTypes.Property &&
  property["kind"] === "init" &&
  property["method"] !== true &&
  property["computed"] !== true

/** Whether a property's key is the name `name`. */
const keyed =
  (name: string) =>
  (property: Node): boolean =>
    O.exists(child(property, "key"), (key) => key.type === syntaxNodeTypes.Identifier && nameOf(key) === name)

/** The value of `onNone`, when the handlers are the two plain properties `onNone` and `onSome` and nothing else. */
const onNoneOf = (handlers: Node): O.Option<Node> => {
  const properties = nodes(handlers["properties"])
  return A.length(properties) === 2 && A.every(properties, plainProperty)
    ? pipe(A.findFirst(properties, keyed("onNone")), O.flatMap(child("value")))
    : O.none()
}

/** Whether no comment of the file starts in `span` outside `kept`: a comment there would be lost. */
const quiet =
  (comments: ReadonlyArray<Span>) =>
  (at: { readonly span: Span; readonly kept: Span }): boolean =>
    !A.some(comments, (comment) => within(at.span)(comment.start) && !within(at.kept)(comment.start))

/** The place a match is, when the fix may rewrite it: a plain call, two plain handlers, no comment lost. */
const placeOf =
  (facts: Facts) =>
  (match: IdentityMatch): O.Option<Place> =>
    plainCall(match)
      ? pipe(
          onNoneOf(match.handlers),
          O.filter((onNone) => quiet(facts.comments)({ span: match.handlers, kept: onNone })),
          O.flatMap((onNone) =>
            O.flatMap(child(match.callee, "property"), (member) =>
              O.map(handlerOf(facts)(match.onSome), (used) => ({ match, member, onNone, used }))
            )
          )
        )
      : O.none()

/** Whether a place stands inside the handlers of another: it is rewritten in a later pass, once the outer one is. */
const nestedIn =
  (places: ReadonlyArray<Place>) =>
  (place: Place): boolean =>
    A.some(
      places,
      (outer) =>
        outer.match.call.start !== place.match.call.start && within(outer.match.handlers)(place.match.call.start)
    )

/** The two edits of one place: `match` written `getOrElse`, and its handlers written as its `onNone` alone. */
const placeEdits =
  (source: string) =>
  (place: Place): A.NonEmptyReadonlyArray<SpanEdit> => [
    SpanEdit.make({ start: place.member.start, end: place.member.end, text: "getOrElse" }),
    SpanEdit.make({
      start: place.match.handlers.start,
      end: place.match.handlers.end,
      text: Str.slice(place.onNone.start, place.onNone.end)(source)
    })
  ]

/** One place's rewrite on its own: what it reads stays read elsewhere, or it reads no import. */
const alone =
  (source: string) =>
  (place: Place): RewriteDraft =>
    RewriteDraft.make({
      at: place.match.call.start,
      what: "O.getOrElse for an O.match whose onSome gives its value back",
      edits: placeEdits(source)(place)
    })

/** The line breaks a declaration may end with, the longer first. */
const lineBreaks: ReadonlyArray<string> = ["\r\n", "\n"]

/** The end of a declaration, with the line break after it (`\r\n` or `\n`) when one follows at once. */
const withLineBreak =
  (source: string) =>
  (end: number): number =>
    pipe(
      A.findFirst(lineBreaks, (mark) => Str.slice(end, end + mark.length)(source) === mark),
      O.map((mark) => end + mark.length),
      O.getOrElse(() => end)
    )

/** The rest of the line a declaration ends on, from its end to the line break or the end of the text. */
const restOfLine =
  (source: string) =>
  (declaration: Node): Span => ({
    start: declaration.end,
    end: O.getOrElse(Str.indexOf("\n", declaration.end)(source), () => source.length)
  })

/** The span of a specifier with the comma and space between it and its neighbour: the next one, or else the one before. */
const besideSpan = (used: ImportUse): O.Option<Span> => {
  const specifiers = nodes(used.declaration["specifiers"])
  return O.flatMap(
    A.findFirstIndex(specifiers, (specifier) => specifier.start === used.specifier.start),
    (index) =>
      O.match(A.get(specifiers, index + 1), {
        onSome: (next) => O.some({ start: used.specifier.start, end: next.start }),
        onNone: () =>
          O.map(A.get(specifiers, index - 1), (previous) => ({ start: previous.end, end: used.specifier.end }))
      })
  )
}

/** Whether no comment of the file starts in a span: one there would be lost with it. */
const uncommented =
  (comments: ReadonlyArray<Span>) =>
  (span: Span): boolean =>
    !A.some(comments, (comment) => within(span)(comment.start))

/**
 * The span removing an import takes: the whole declaration, with its line break, when it is its one specifier, else
 * the specifier and a comma beside it; none when a default or namespace import sits beside it.
 */
const removedSpan =
  (source: string) =>
  (used: ImportUse): O.Option<Span> => {
    const specifiers = nodes(used.declaration["specifiers"])
    if (A.length(specifiers) === 1) {
      return O.some({ start: used.declaration.start, end: withLineBreak(source)(used.declaration.end) })
    }
    return A.every(specifiers, (specifier) => specifier.type === "ImportSpecifier") ? besideSpan(used) : O.none()
  }

/**
 * The edit that removes an import a group leaves unread, when no comment would be lost with it or left stale: none in
 * the span removed, and none after the declaration on its line.
 */
const removalOf =
  (facts: Facts) =>
  (used: ImportUse): O.Option<SpanEdit> =>
    pipe(
      removedSpan(facts.source)(used),
      O.filter(
        (removed) =>
          uncommented(facts.comments)(removed) &&
          uncommented(facts.comments)(restOfLine(facts.source)(used.declaration))
      ),
      O.map((removed) => SpanEdit.make({ start: removed.start, end: removed.end, text: "" }))
    )

/** Whether anything but the rewritten places' own `onSome` still reads the name the group's import declares. */
const stillRead =
  (facts: Facts) =>
  (group: A.NonEmptyReadonlyArray<UsingPlace>): boolean => {
    const { declaration, name } = A.headNonEmpty(group).used
    return A.some(
      readsOf(facts.program)(name),
      (read) =>
        !within(declaration)(read.start) && !A.some(group, ({ place }) => within(place.match.onSome)(read.start))
    )
  }

/** Every place of a group and the removal of its import, written together or not at all. */
const together =
  (source: string) =>
  (at: { readonly group: A.NonEmptyReadonlyArray<UsingPlace>; readonly removal: SpanEdit }): RewriteDraft =>
    RewriteDraft.make({
      at: A.headNonEmpty(at.group).place.match.call.start,
      what: `O.getOrElse for ${A.length(at.group)} O.match whose onSome gives its value back, and the import of ${A.headNonEmpty(at.group).used.name} they leave unread removed`,
      edits: A.append(
        A.flatMap(at.group, ({ place }) => placeEdits(source)(place)),
        at.removal
      )
    })

/**
 * The rewrites of the places whose `onSome` reads one import: each on its own while the name stays read elsewhere;
 * else one rewrite of them all with the import's removal; none when the import cannot be removed cleanly.
 */
const groupDrafts =
  (facts: Facts) =>
  (group: A.NonEmptyReadonlyArray<UsingPlace>): ReadonlyArray<RewriteDraft> =>
    stillRead(facts)(group)
      ? A.map(group, ({ place }) => alone(facts.source)(place))
      : pipe(
          removalOf(facts)(A.headNonEmpty(group).used),
          O.map((removal) => together(facts.source)({ group, removal })),
          O.toArray
        )

/** The rewrites of a pass: the places not inside another's handlers, grouped by the import their `onSome` reads. */
const draftsOf =
  (facts: Facts) =>
  (places: ReadonlyArray<Place>): ReadonlyArray<RewriteDraft> => {
    const outermost = A.filter(places, (place) => !nestedIn(places)(place))
    const arrows = A.filter(outermost, (place) => O.isNone(place.used))
    const using = A.getSomes(A.map(outermost, (place) => O.map(place.used, (used): UsingPlace => ({ place, used }))))
    return A.appendAll(
      A.map(arrows, alone(facts.source)),
      A.flatMap(R.values(A.groupBy(using, ({ used }) => used.name)), groupDrafts(facts))
    )
  }

/**
 * The rewrites that write each `O.match` whose `onSome` gives its value back as `O.getOrElse`, keeping what the code
 * does: `O.match(x, { onNone: N, onSome: identity })` becomes `O.getOrElse(x, N)`, and the data-last
 * `O.match({ … })` becomes `O.getOrElse(N)`, `N` copied as written.
 *
 * **When to use**
 *
 * As the `fix` of `optionIdentitySpec`, given the tree and text its `offsets` reads.
 *
 * **Details**
 *
 * A place is rewritten only where the file binds `O` once, by `import * as O from "effect/Option"`, and its `onSome`
 * is `identity` bound once by `import { identity } from "effect/Function"`, a member of `effect/Function` imported
 * whole and bound once, or an arrow `(a) => a` with no type written on it and not async. The call is a plain call of
 * one or two arguments with no spread or type arguments, its handlers are the two plain properties `onNone` and
 * `onSome`, and no comment stands in the handlers outside `onNone`. Every other place is left, and the law still
 * refuses it.
 *
 * An import the rewrites leave unread is removed: the specifier, or the whole declaration when it has no other. The
 * places that read it are then written in one rewrite with its removal, so no pass removes an import a place still
 * reads. A place inside another's handlers waits for the next pass, which reads the outer one's copy of it.
 *
 * **Gotchas**
 *
 * It does not itself check whether the law reads the file: the spec's `fix` asks `defaultsReads` first.
 *
 * Each nested level costs a pass: a place inside another's handlers is written in the pass after the outer one, so a
 * chain nested as deep as the runner's cap is written whole at its last pass and ends `Unsettled`, and a deeper one is
 * left part written.
 *
 * **Example** (Rewriting an identity arrow)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { optionIdentityRewrites } from "./optionIdentityFix.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "packages/tooling/x/src/a.ts"
 * const source = 'import * as O from "effect/Option"\nexport const n = O.match(x, { onNone: () => 0, onSome: (a) => a })\n'
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const drafts = optionIdentityRewrites({ file, source, comments: parsed.comments })(program)
 * A.map(drafts, (draft) => A.map(draft.edits, (edit) => edit.text)) // => [["getOrElse", "() => 0"]]
 * ```
 *
 * @category getters
 */
export const optionIdentityRewrites: {
  /**
   * Data-last. Leaving an `O` that is not Effect's.
   *
   * **Example** (Leaving an `O` that is not Effect's)
   *
   * ```ts
   * import * as O from "effect/Option"
   * import { optionIdentityRewrites } from "./optionIdentityFix.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "packages/tooling/x/src/a.ts"
   * const source = 'import * as O from "./mine.ts"\nexport const n = O.match(x, { onNone: () => 0, onSome: (a) => a })\n'
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * optionIdentityRewrites({ file, source, comments: parsed.comments })(program) // => []
   * ```
   */
  (read: ListedSource): (program: Node) => ReadonlyArray<RewriteDraft>
  /**
   * Data-first. Removing an `identity` import with its last use.
   *
   * **Example** (Removing an `identity` import with its last use)
   *
   * ```ts
   * import * as A from "effect/Array"
   * import * as O from "effect/Option"
   * import { appliedTo } from "../../Fix/Fix.rules.ts"
   * import { optionIdentityRewrites } from "./optionIdentityFix.ts"
   * import { parsedAs } from "./tryCode.ts"
   *
   * const file = "packages/tooling/x/src/a.ts"
   * const source = [
   *   'import { identity } from "effect/Function"',
   *   'import * as O from "effect/Option"',
   *   "export const n = O.match(x, { onNone: () => 0, onSome: identity })",
   *   ""
   * ].join("\n")
   * const parsed = parsedAs({ file, source })
   * const program = O.getOrThrow(parsed.program)
   * const drafts = optionIdentityRewrites(program, { file, source, comments: parsed.comments })
   * appliedTo(source, A.flatMap(drafts, (draft) => draft.edits))
   * // => 'import * as O from "effect/Option"\nexport const n = O.getOrElse(x, () => 0)\n'
   * ```
   */
  (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft>
} = dual(2, (program: Node, read: ListedSource): ReadonlyArray<RewriteDraft> => {
  const matches = A.map(nodesIn({ program, pick: identityMatchOf }), ({ form }) => form)
  if (A.isReadonlyArrayEmpty(matches)) return A.empty()
  const facts: Facts = {
    source: read.source,
    comments: A.getSomes(A.map(read.comments, spanOf)),
    program,
    declared: declaredIn(program)
  }
  if (O.isNone(importOf(facts)(optionImport))) return A.empty()
  return draftsOf(facts)(A.getSomes(A.map(matches, placeOf(facts))))
})

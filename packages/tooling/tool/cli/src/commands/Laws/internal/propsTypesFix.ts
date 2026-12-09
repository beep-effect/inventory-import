/**
 * The safe fix of `props-types:check`: an exported component whose props type is written in place (an inline type, a
 * type written out, a type of another name) is given a type alias `<Component>Props` of that text, declared above the
 * component and its doc block, and its first parameter, or `forwardRef`'s second type argument, takes the alias. The
 * one thing not to break: every edit is in a type position or adds a type alias, so the emitted JavaScript is the same,
 * and the alias is the same type as the text it names, read in the same module scope; a place where it could name
 * another type is left, read by the law's own reading of the file (`propsTypesIn`).
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import { edgesIn } from "./fixReads.ts"
import type { SourceComment } from "./idiomsCode.ts"
import { commentsOf, isHeader, isJsDoc, isToolDirective } from "./idiomsCode.ts"
import type { ListedSource } from "./listed.ts"
import type { PropsTypesFound } from "./propsTypesCode.ts"
import { PropsFault, propsNameOf, propsTypesIn } from "./propsTypesCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes } from "./tryCode.ts"

/** What the fix reads of one file: its text, its comments, every name its nodes carry, its statements, its line break. */
interface Facts {
  readonly source: string
  readonly comments: ReadonlyArray<SourceComment>
  readonly names: ReadonlyArray<string>
  readonly body: ReadonlyArray<Node>
  readonly eol: string
}

/** A component the fix may write: its name, its alias's name, its props type node, its function and its statement. */
interface Place {
  readonly name: string
  readonly wanted: string
  readonly type: Node
  readonly fn: Node
  readonly statement: Node
}

/** A place with the offset its alias is written at: the start of the comments that lead into its statement. */
interface Located {
  readonly place: Place
  readonly start: number
}

/** The faults the fix writes: a type written in place, which an alias of the same text names. */
const rewritten: ReadonlyArray<PropsFault> = [PropsFault.Enum.Inline, PropsFault.Enum.Written, PropsFault.Enum.Misnamed]

/** Every name a node of the program carries: a declaration's, a reference's, a key's, a JSX tag's. */
const namesIn = (program: Node): ReadonlyArray<string> =>
  pipe(
    edgesIn(program),
    A.map((edge) => nameOf(edge.node)),
    A.filter(Str.isNonEmpty),
    A.dedupe
  )

/** A component the law refuses for a type written in place, with the nodes the fix writes from. */
const placeOf = (found: PropsTypesFound): O.Option<Place> =>
  A.contains(rewritten, found.at.fault)
    ? pipe(
        O.all({ type: found.read.propsNode, fn: found.read.fn }),
        O.map(({ type, fn }) => ({
          name: found.at.component,
          wanted: propsNameOf(found.at.component),
          type,
          fn,
          statement: found.read.statement
        }))
      )
    : O.none()

/** A type name's first part: `React` of `React.ComponentProps`, the name itself when it has one part. */
const leftmost = (node: Node): string =>
  node.type === "TSQualifiedName" ? O.match(child(node, "left"), { onNone: () => "", onSome: leftmost }) : nameOf(node)

/** The values a type reads with `typeof`, by their first name. */
const queriedIn = (type: Node): ReadonlyArray<string> =>
  pipe(
    edgesIn(type),
    A.map((edge) => edge.node),
    A.prepend(type),
    A.filter((node) => node.type === "TSTypeQuery"),
    A.flatMap((query) => pipe(child(query, "exprName"), O.toArray, A.map(leftmost)))
  )

/**
 * Whether the type reads, with `typeof`, the name of the function expression it is written on: in scope at the
 * parameter, while the same name at the top of the module is the `const` the function is bound to.
 */
const readsOwnName = (place: Place): boolean =>
  place.fn.type === "FunctionExpression" &&
  O.exists(child(place.fn, "id"), (id) => A.contains(queriedIn(place.type), nameOf(id)))

/** The declaration a top-level statement holds: an export's declaration, or the statement itself. */
const declarationOf = (statement: Node): O.Option<Node> =>
  statement.type === "ExportNamedDeclaration" || statement.type === "ExportDefaultDeclaration"
    ? child(statement, "declaration")
    : O.some(statement)

/** Whether a declaration is an overload signature of the function `name`, which its body must follow at once. */
const signatureOf =
  (name: string) =>
  (declaration: Node): boolean =>
    declaration.type === "TSDeclareFunction" && O.exists(child(declaration, "id"), (id) => nameOf(id) === name)

/** Whether the module declares overload signatures of the component, which an alias between them would break. */
const overloaded =
  (facts: Facts) =>
  (place: Place): boolean =>
    A.some(facts.body, (statement) => O.exists(declarationOf(statement), signatureOf(place.name)))

/**
 * Whether the alias names the same type the parameter reads: its name is carried by nothing in the file, the
 * component has no type parameter, its type reads no name that only the parameter sees, and no overload is split.
 */
const scopeKept =
  (facts: Facts) =>
  (place: Place): boolean =>
    !A.contains(facts.names, place.wanted) &&
    !isNode(place.fn["typeParameters"]) &&
    !readsOwnName(place) &&
    !overloaded(facts)(place)

/** Whether only spaces, tabs and at most one line break stand between a comment and `at`: no blank line. */
const touching =
  (source: string) =>
  (at: { readonly comment: SourceComment; readonly at: number }): boolean =>
    /^[ \t]*(?:\r?\n)?[ \t]*$/.test(Str.slice(at.comment.end, at.at)(source))

/** Whether a comment starts its line: at the file's start, after a byte-order mark, or after a line break. */
const startsLine =
  (source: string) =>
  (comment: SourceComment): boolean =>
    /(?:^\u{FEFF}?|\n)[ \t]*$/u.test(Str.slice(0, comment.start)(source))

/** The last comment that ends at or before `at`. */
const commentBefore =
  (facts: Facts) =>
  (at: number): O.Option<SourceComment> =>
    A.findLast(facts.comments, (comment) => comment.end <= at)

/** Whether a comment leads into `at`: it starts its line, and no blank line stands between them. */
const leadsInto =
  (facts: Facts) =>
  (at: number) =>
  (comment: SourceComment): boolean =>
    startsLine(facts.source)(comment) && touching(facts.source)({ comment, at })

/** The start of the run of comments that leads into `at`, each on its own lines with no blank line after it; `at` with none. */
const leadStart =
  (facts: Facts) =>
  (at: number): number =>
    pipe(
      commentBefore(facts)(at),
      O.filter(leadsInto(facts)(at)),
      O.match({ onNone: () => at, onSome: (comment) => leadStart(facts)(comment.start) })
    )

/**
 * Whether a comment must keep its line: a tool's directive (which may name the type's line), a module header, a `///`
 * line, a licence block or a JSX pragma.
 */
const pinned = (comment: SourceComment): boolean =>
  isToolDirective(comment) || isHeader(comment) || /^\/|^!|@jsx|@license\b|@preserve\b/.test(comment.value)

/** The comments from the alias's offset to the props type, the run that leads into the statement among them. */
const commentsBefore =
  (facts: Facts) =>
  (located: Located): ReadonlyArray<SourceComment> =>
    A.filter(facts.comments, (comment) => comment.start >= located.start && comment.end <= located.place.type.start)

/** Whether a comment stands right before the props type, after its `:` or `,`: it would stay there, away from the type. */
const againstType =
  (facts: Facts) =>
  (located: Located) =>
  (comment: SourceComment): boolean =>
    /^\s*$/.test(Str.slice(comment.end, located.place.type.start)(facts.source))

/**
 * Whether a doc block stands over the alias's offset, apart from it by a blank line: TypeScript gives it to the next
 * declaration, which would be the alias.
 */
const docAbove =
  (facts: Facts) =>
  (located: Located): boolean =>
    O.exists(
      commentBefore(facts)(located.start),
      (comment) =>
        isJsDoc(comment) && !isHeader(comment) && /^\s*$/.test(Str.slice(comment.end, located.start)(facts.source))
    )

/**
 * Whether the comments keep their places: none before the type is pinned to its line, none stands against the type,
 * and no doc block above would pass to the alias.
 */
const commentsKept =
  (facts: Facts) =>
  (located: Located): boolean => {
    const before = commentsBefore(facts)(located)
    return !A.some(before, pinned) && !A.some(before, againstType(facts)(located)) && !docAbove(facts)(located)
  }

/** The rewrite of one place: the alias inserted at its offset, and the type node written as the alias's name. */
const draftOf =
  (facts: Facts) =>
  (located: Located): RewriteDraft => {
    const { type, wanted } = located.place
    const written = Str.slice(type.start, type.end)(facts.source)
    return RewriteDraft.make({
      at: type.start,
      what: `type ${wanted}, declared in the file, for the props type ${located.place.name} writes in place`,
      edits: [
        SpanEdit.make({
          start: located.start,
          end: located.start,
          text: `type ${wanted} = ${written}${facts.eol}${facts.eol}`
        }),
        SpanEdit.make({ start: type.start, end: type.end, text: wanted })
      ]
    })
  }

/** The rewrite of a refused component, when the fix may write it. */
const draftFor =
  (facts: Facts) =>
  (found: PropsTypesFound): O.Option<RewriteDraft> =>
    pipe(
      placeOf(found),
      O.filter(scopeKept(facts)),
      O.map((place): Located => ({ place, start: leadStart(facts)(place.statement.start) })),
      O.filter(commentsKept(facts)),
      O.map(draftOf(facts))
    )

/**
 * The rewrites that give each exported component whose props type is written in place its own `<Component>Props`, a
 * type alias of that text, keeping every type and every line of JavaScript.
 *
 * **When to use**
 *
 * As the `fix` of `propsTypesSpec`, given the tree and text its `offsets` reads.
 *
 * **Details**
 *
 * A place is a component `propsTypesIn` refuses, so the places cannot drift from the law's. Of those, the fix writes
 * the three faults whose type is written in place: an inline type, a type written out (an intersection, a union) and a
 * type of another name. It inserts `type <Component>Props = <the type as written>` and a blank line before the
 * component's statement and the comments that lead into it (each on its own lines, with no blank line between), so a
 * doc block stays on the component, and writes `<Component>Props` where the type was. The alias is not exported; the
 * standard allows it, and nothing outside the file learns a new name.
 *
 * Every other place is left, and the law still refuses it: `<Component>Props` imported from another file, a default
 * export with no name, a name `<Component>Props` that any node of the file already carries (a declaration, an import,
 * a type parameter, a reference to a global, the type itself), a component with a type parameter, a type that reads
 * with `typeof` the name of the function expression it is written on, a component with overload signatures, a tool's
 * directive, header, `///` line, licence or JSX pragma between the alias's offset and the type, a comment right before
 * the type, and a doc block over the offset apart from it by a blank line.
 *
 * Both edits are types: TypeScript erases them, so the emitted JavaScript is the same. The alias stands at the top of
 * the module, where every name the type reads means what it meant at the parameter.
 *
 * **Gotchas**
 *
 * The alias's text keeps its lines as they were; oxfmt, run after, sets its layout.
 *
 * **Example** (Declaring an inline props type above its component)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { appliedTo } from "../../Fix/Fix.rules.ts"
 * import { propsTypesRewrites } from "./propsTypesFix.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "packages/x/web/src/Card.component.tsx"
 * const source = "export const Card = (props: { readonly title: string }) => <b>{props.title}</b>\n"
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const drafts = propsTypesRewrites({ program, read: { file, source, comments: parsed.comments } })
 * appliedTo(source, A.flatMap(drafts, (draft) => draft.edits))
 * // => "type CardProps = { readonly title: string }\n\nexport const Card = (props: CardProps) => <b>{props.title}</b>\n"
 * ```
 *
 * @category getters
 */
export const propsTypesRewrites = (input: {
  readonly program: Node
  readonly read: ListedSource
}): ReadonlyArray<RewriteDraft> => {
  const source = input.read.source
  const found = propsTypesIn({ program: input.program, source })
  if (A.isReadonlyArrayEmpty(found)) return A.empty()
  const facts: Facts = {
    source,
    comments: commentsOf(input.read),
    names: namesIn(input.program),
    body: nodes(input.program["body"]),
    eol: Str.includes("\r\n")(source) ? "\r\n" : "\n"
  }
  return A.filterMap(found, Filter.fromPredicateOption(draftFor(facts)))
}

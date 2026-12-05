/**
 * The import edits of a safe fix: names a rewrite adds, imported from one module, and imports it leaves unread,
 * removed, as span edits of the text the fix read. The one thing not to break: a declaration is written anew only when
 * no comment stands on its lines and every specifier it keeps is copied as written, so an edit loses nothing but the
 * names it removes; one it cannot write so gives no edits at all.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { SpanEdit } from "../../Fix/Fix.schema.ts"
import type { ImportUse, Span } from "./fixReads.ts"
import { uncommented, valueImportsFrom, withLineBreak } from "./fixReads.ts"
import type { Node } from "./tryCode.ts"
import { child, nameOf, nodes } from "./tryCode.ts"

/**
 * What a rewrite changes in a file's imports: the imports it leaves unread, and the names it adds from one module.
 *
 * @category models
 */
export interface ImportChange {
  /** The imports no one reads after the rewrite, each removed: its specifier, its declaration when it was the one. */
  readonly removed: ReadonlyArray<ImportUse>
  /** The names the rewrite reads and the file does not import, each imported as a value from `module`. */
  readonly added: ReadonlyArray<string>
  /** The module the added names come from. */
  readonly module: string
  /** The module whose import a new declaration of `module` is written after, where the file has none to add to. */
  readonly after: string
}

/** What the edits read of a file: its text, its comments' spans and its tree. */
interface Read {
  readonly source: string
  readonly comments: ReadonlyArray<Span>
  readonly program: Node
}

/** One declaration the change touches: specifiers it loses, names it gains, declarations written after it. */
interface Touch {
  readonly declaration: Node
  readonly removed: ReadonlyArray<Node>
  readonly added: ReadonlyArray<string>
  readonly appended: ReadonlyArray<string>
}

/** A specifier's text and the name `sort-imports` orders it by. */
interface Named {
  readonly key: string
  readonly text: string
}

/** The line break the file writes: `\r\n` when it has one, else `\n`. */
const lineBreakOf = (source: string): string => (Str.includes("\r\n")(source) ? "\r\n" : "\n")

/** The offset where the line an offset stands on ends, before its line break, or the end of the text. */
const lineEnd =
  (source: string) =>
  (offset: number): number => {
    const end = O.getOrElse(Str.indexOf("\n", offset)(source), () => source.length)
    return Str.slice(end - 1, end)(source) === "\r" ? end - 1 : end
  }

/** The text of a span. */
const textOf =
  (source: string) =>
  (span: Span): string =>
    Str.slice(span.start, span.end)(source)

/** A declaration of `names` from `module`, in the quotes and with the `;` of the declaration it is written after. */
const newDeclaration =
  (source: string) =>
  (at: { readonly anchor: Node; readonly module: string; readonly names: ReadonlyArray<string> }): string => {
    const quote = O.match(child(at.anchor, "source"), {
      onNone: () => '"',
      onSome: (from) => Str.slice(from.start, from.start + 1)(source)
    })
    const end = Str.endsWith(";")(textOf(source)(at.anchor)) ? ";" : ""
    return `import { ${A.join(at.names, ", ")} } from ${quote}${at.module}${quote}${end}`
  }

/** Whether every specifier of a declaration is a named one (`{ a }`), not a default or a namespace. */
const namedOnly = (declaration: Node): boolean =>
  A.every(nodes(declaration["specifiers"]), (specifier) => specifier.type === "ImportSpecifier")

/** The declaration a new one is written after: the import of `change.after`, or else the file's last import. */
const anchorOf =
  (read: Read) =>
  (change: ImportChange): O.Option<Node> =>
    O.orElse(A.head(valueImportsFrom(read.program)(change.after)), () =>
      A.last(A.filter(nodes(read.program["body"]), (statement) => statement.type === "ImportDeclaration"))
    )

/** A declaration of `module` that names can be added to: of values, with named specifiers only and at least one. */
const targetOf =
  (read: Read) =>
  (module: string): O.Option<Node> =>
    A.findFirst(
      valueImportsFrom(read.program)(module),
      (declaration) => A.isReadonlyArrayNonEmpty(nodes(declaration["specifiers"])) && namedOnly(declaration)
    )

/** The touch that adds the names: to a declaration of the module where there is one, else as one of its own. */
const additionOf =
  (read: Read) =>
  (change: ImportChange): O.Option<Touch> =>
    O.match(targetOf(read)(change.module), {
      onNone: () =>
        O.map(anchorOf(read)(change), (anchor) => ({
          declaration: anchor,
          removed: [],
          added: [],
          appended: [newDeclaration(read.source)({ anchor, module: change.module, names: change.added })]
        })),
      onSome: (declaration) => O.some({ declaration, removed: [], added: change.added, appended: [] })
    })

/** The touches of one declaration as one. */
const merged = (group: A.NonEmptyReadonlyArray<Touch>): Touch => ({
  declaration: A.headNonEmpty(group).declaration,
  removed: A.flatMap(group, (touch) => touch.removed),
  added: A.flatMap(group, (touch) => touch.added),
  appended: A.flatMap(group, (touch) => touch.appended)
})

/** A list with `item` before the first whose name sorts after its own, in ASCII order, as `sort-imports` asks. */
const insertedSorted =
  (item: Named) =>
  (named: ReadonlyArray<Named>): ReadonlyArray<Named> => {
    const index = O.getOrElse(
      A.findFirstIndex(named, (other) => Order.String(other.key, item.key) > 0),
      () => A.length(named)
    )
    return A.appendAll(A.append(A.take(named, index), item), A.drop(named, index))
  }

/** Whether a specifier is one a touch removes. */
const removedBy =
  (touch: Touch) =>
  (specifier: Node): boolean =>
    A.some(touch.removed, (removed) => removed.start === specifier.start)

/** The specifiers a touched declaration keeps, each by its name, with the names it gains in their places. */
const specifierList =
  (source: string) =>
  (touch: Touch): ReadonlyArray<Named> => {
    const kept: ReadonlyArray<Named> = A.map(
      A.filter(nodes(touch.declaration["specifiers"]), (specifier) => !removedBy(touch)(specifier)),
      (specifier): Named => ({
        key: O.match(child(specifier, "local"), { onNone: () => "", onSome: nameOf }),
        text: textOf(source)(specifier)
      })
    )
    return A.reduce(touch.added, kept, (list, name) => insertedSorted({ key: name, text: name })(list))
  }

/** Whether a declaration can be written anew or removed: no comment on its lines and no import phase. */
const rewritable =
  (read: Read) =>
  (declaration: Node): boolean =>
    uncommented(read.comments)({ start: declaration.start, end: lineEnd(read.source)(declaration.end) }) &&
    !P.isString(declaration["phase"])

/** The edit of a declaration that loses every specifier: removed with its line, or written as what follows it. */
const emptiedEdit =
  (source: string) =>
  (touch: Touch): SpanEdit =>
    A.isReadonlyArrayEmpty(touch.appended)
      ? SpanEdit.make({ start: touch.declaration.start, end: withLineBreak(source)(touch.declaration.end), text: "" })
      : SpanEdit.make({
          start: touch.declaration.start,
          end: touch.declaration.end,
          text: A.join(touch.appended, lineBreakOf(source))
        })

/** The edit of a declaration only followed by new ones: they are written at the end of its line. */
const appendedEdit =
  (source: string) =>
  (touch: Touch): SpanEdit => {
    const at = lineEnd(source)(touch.declaration.end)
    const lineBreak = lineBreakOf(source)
    return SpanEdit.make({ start: at, end: at, text: `${lineBreak}${A.join(touch.appended, lineBreak)}` })
  }

/** The edit of a declaration whose specifiers change: written anew, its source and what follows it copied. */
const changedEdit =
  (source: string) =>
  (at: { readonly touch: Touch; readonly named: A.NonEmptyReadonlyArray<Named> }): O.Option<SpanEdit> =>
    O.map(child(at.touch.declaration, "source"), (from) => {
      const names = A.join(
        A.map(at.named, (item) => item.text),
        ", "
      )
      const text = `import { ${names} } from ${Str.slice(from.start, at.touch.declaration.end)(source)}`
      return SpanEdit.make({
        start: at.touch.declaration.start,
        end: at.touch.declaration.end,
        text: A.join(A.prepend(at.touch.appended, text), lineBreakOf(source))
      })
    })

/** The one edit of a touched declaration; none when it cannot be written without losing a comment or a specifier. */
const touchEdit =
  (read: Read) =>
  (touch: Touch): O.Option<SpanEdit> => {
    if (A.isReadonlyArrayEmpty(touch.removed) && A.isReadonlyArrayEmpty(touch.added)) {
      return O.some(appendedEdit(read.source)(touch))
    }
    if (!rewritable(read)(touch.declaration)) return O.none()
    const named = specifierList(read.source)(touch)
    if (A.isReadonlyArrayEmpty(named)) return O.some(emptiedEdit(read.source)(touch))
    return namedOnly(touch.declaration) && A.isReadonlyArrayNonEmpty(named)
      ? changedEdit(read.source)({ touch, named })
      : O.none()
  }

/**
 * The edits that make a file's imports what a rewrite needs: each import it leaves unread removed, and each name it
 * adds imported from `change.module`; none when one of them cannot be made cleanly.
 *
 * **When to use**
 *
 * In a fix whose rewrite reads a name the file may not import, or drops the last read of one: its rewrite carries
 * these edits with its own, so the two land together or not at all.
 *
 * **Details**
 *
 * A name is added to the file's first declaration of values from `change.module` with named specifiers only, in ASCII
 * order among them; where the file has none, a declaration of its own is written on the line after the import of
 * `change.after`, or after the file's last import. A removed name leaves its declaration, or takes it with its line
 * when it was the one name. Each declaration that changes is one edit, written anew from the specifiers it keeps,
 * copied as written, with its source and what follows it.
 *
 * **Gotchas**
 *
 * A declaration with a comment on its lines, a default or namespace import beside the name, or an import phase is not
 * written anew: then no edit is given, and the fix leaves its places.
 *
 * A new declaration lands after the one of `change.after`, which is ASCII order for a module whose name starts with
 * it, and otherwise wherever oxfmt's sort of the import lines moves it.
 *
 * **Example** (Adding a name beside the ones a declaration has)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { appliedTo } from "../../Fix/Fix.rules.ts"
 * import { importChangeEdits } from "./fixImports.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const source = 'import { assertSome, assertTrue } from "@effect/vitest/utils"\n'
 * const program = O.getOrThrow(parsedAs({ file: "a.test.ts", source }).program)
 * const change = { removed: [], added: ["assertNone"], module: "@effect/vitest/utils", after: "@effect/vitest" }
 * const edits = O.getOrThrow(importChangeEdits({ source, comments: [], program })(change))
 * appliedTo(source, edits) // => 'import { assertNone, assertSome, assertTrue } from "@effect/vitest/utils"\n'
 * A.length(edits) // => 1
 * ```
 *
 * @category getters
 */
export const importChangeEdits =
  (read: Read) =>
  (change: ImportChange): O.Option<ReadonlyArray<SpanEdit>> => {
    const removals = A.map(change.removed, (used): Touch => ({
      declaration: used.declaration,
      removed: [used.specifier],
      added: [],
      appended: []
    }))
    const addition: O.Option<ReadonlyArray<Touch>> = A.isReadonlyArrayEmpty(change.added)
      ? O.some(A.empty<Touch>())
      : O.map(additionOf(read)(change), A.of)
    return O.flatMap(addition, (added) =>
      O.all(
        A.map(R.values(A.groupBy(A.appendAll(removals, added), (touch) => `${touch.declaration.start}`)), (group) =>
          touchEdit(read)(merged(group))
        )
      )
    )
  }

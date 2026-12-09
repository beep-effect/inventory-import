/**
 * The safe fix of `reporting:check`: a refusal on Effect's `TaggedError` whose status asks Info and whose body declares
 * no severity is given the getter the tree writes, `override get [ErrorReporter.severity](): LogLevel.Severity`
 * returning `"Info"`, from the syntax of one file. The one thing not to break: undeclared, a reporter already writes
 * such a refusal at Info, so the getter says what happens and changes nothing; a class is written only where no member
 * may already hold the key and `ErrorReporter` and `LogLevel` can only be Effect's, and the imports a pass adds go in
 * one rewrite with every getter that needs them.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import { pipe } from "effect/Function"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as Str from "effect/String"

import { RewriteDraft, SpanEdit } from "../../Fix/Fix.schema.ts"
import { levelFor, refusalStatus, undeclaredRefusals } from "./failuresCode.ts"
import type { WantedImport } from "./fixReads.ts"
import { declaredIn, importOf } from "./fixReads.ts"
import type { ListedSource } from "./listed.ts"
import { nodesOf } from "./shapesCode.ts"
import type { Node } from "./tryCode.ts"
import { child, isNode, nameOf, nodes, syntaxNodeTypes } from "./tryCode.ts"

/** What the fix reads of one file: its text, its tree, every name it declares and the line break it writes. */
interface Facts {
  readonly source: string
  readonly program: Node
  readonly declared: ReadonlyArray<Node>
  readonly eol: string
}

/** A class the fix writes: the offset it stands at, and its body, after whose `{` the getter goes. */
interface Place {
  readonly at: number
  readonly body: Node
}

/** A name the getter reads, the import that must bind it, and the line that imports it when the file has none. */
interface Needed {
  readonly wanted: WantedImport
  readonly line: string
}

/** `ErrorReporter`, read as a value in the getter's key: Effect's module, imported whole. */
const reporterNeeded: Needed = {
  wanted: { name: "ErrorReporter", source: "effect/ErrorReporter", kind: "ImportNamespaceSpecifier" },
  line: 'import * as ErrorReporter from "effect/ErrorReporter"'
}

/** `LogLevel`, read only in the getter's return type: Effect's module, imported whole, as a type or a value. */
const levelNeeded: Needed = {
  wanted: { name: "LogLevel", source: "effect/LogLevel", kind: "ImportNamespaceSpecifier", typesToo: true },
  line: 'import type * as LogLevel from "effect/LogLevel"'
}

/** The getter's lines, its doc line first: the form the refusals of the tree write. */
const getterLines: ReadonlyArray<string> = [
  "  /** A refusal: one Info line naming who was refused what, with no stack. */",
  "  override get [ErrorReporter.severity](): LogLevel.Severity {",
  '    return "Info"',
  "  }"
]

/** What a rewrite says it writes. */
const getterSaid = "the Info getter of [ErrorReporter.severity] on a refusal that declares no severity"

/** Whether a node is a class, declared or written as an expression. */
const isClass = (node: Node): boolean => node.type === "ClassDeclaration" || node.type === "ClassExpression"

/** The callee of a call written plainly: not `?.()`. */
const calleeOf = (node: Node): O.Option<Node> =>
  node.type === "CallExpression" && node["optional"] !== true ? child(node, "callee") : O.none()

/** Whether a node is the member `X.TaggedError`, written plainly: not computed, not `?.`. */
const taggedErrorMember = (node: Node): boolean =>
  node.type === "MemberExpression" &&
  node["computed"] !== true &&
  node["optional"] !== true &&
  O.exists(child(node, "property"), (property) => nameOf(property) === "TaggedError")

/** Whether a name is bound once in the file, by `import * as <name> from "effect/Schema"`. */
const schemaModule =
  (facts: Facts) =>
  (owner: Node): boolean =>
    owner.type === syntaxNodeTypes.Identifier &&
    O.isSome(importOf(facts)({ name: nameOf(owner), source: "effect/Schema", kind: "ImportNamespaceSpecifier" }))

/** Whether a class's base is `S.TaggedError<Self>()(…)`, called twice, with `S` the file's one `effect/Schema`. */
const onTaggedError =
  (facts: Facts) =>
  (heritage: Node): boolean =>
    pipe(
      calleeOf(heritage),
      O.flatMap(calleeOf),
      O.filter(taggedErrorMember),
      O.flatMap(child("object")),
      O.exists(schemaModule(facts))
    )

/** The text of the severity key, which a field of the schema could be named. */
const severityKey = "~effect/ErrorReporter/severity"

/** Whether a field of the schema is written `name: …` or `"name": …`, under a key that is not the severity key. */
const plainField = (field: Node): boolean =>
  field.type === syntaxNodeTypes.Property &&
  field["computed"] !== true &&
  !O.exists(child(field, "key"), (key) => key.type === syntaxNodeTypes.Literal && key["value"] === severityKey)

/**
 * Whether the base's fields, the second argument of its call, are an object of plain fields: the constructor assigns
 * each to the instance, which a key held by a getter alone would refuse, so no field may be the severity key.
 */
const plainFields = (heritage: Node): boolean =>
  O.exists(
    A.get(nodes(heritage["arguments"]), 1),
    (fields) => fields.type === "ObjectExpression" && A.every(nodes(fields["properties"]), plainField)
  )

/**
 * The members a class body may hold for the fix to write it: methods, fields, accessors (each also abstract) and static
 * blocks. Any other (an index signature) could hold the severity key, so the class is left.
 */
const knownMembers: ReadonlyArray<string> = [
  "MethodDefinition",
  "TSAbstractMethodDefinition",
  "PropertyDefinition",
  "TSAbstractPropertyDefinition",
  "AccessorProperty",
  "TSAbstractAccessorProperty",
  "StaticBlock"
]

/**
 * Whether a member is of a kind `knownMembers` lists and its key is a plain name or a `#name`, which cannot be the
 * severity key; a static block has none.
 */
const plainKey = (member: Node): boolean =>
  A.contains(knownMembers, member.type) &&
  member["computed"] !== true &&
  !O.exists(child(member, "key"), (key) => key.type !== syntaxNodeTypes.Identifier && key.type !== "PrivateIdentifier")

/** The members of a class's body. */
const membersOf = (body: Node): ReadonlyArray<Node> => nodes(body["body"])

/** Whether a class is named and not ambient, and opens a body whose every key is plain, so none holds the key. */
const plainClass =
  (source: string) =>
  (cls: Node): boolean =>
    isNode(cls["id"]) &&
    cls["declare"] !== true &&
    O.exists(
      child(cls, "body"),
      (body) => Str.slice(body.start, body.start + 1)(source) === "{" && A.every(membersOf(body), plainKey)
    )

/** Whether a class's status asks Info (not a 409 or a 429) and its base is Effect's `TaggedError` with plain fields. */
const infoTaggedError =
  (facts: Facts) =>
  (cls: Node): boolean =>
    O.exists(refusalStatus(cls["superClass"]), (status) => levelFor(status) === "Info") &&
    O.exists(child(cls, "superClass"), (heritage) => onTaggedError(facts)(heritage) && plainFields(heritage))

/** The starts of the nodes inside a `declare` block (`declare module`, `declare global`), where no body is written. */
const ambientStarts = (all: ReadonlyArray<Node>): ReadonlyArray<number> =>
  A.flatMap(
    A.filter(all, (node): boolean => node.type === "TSModuleDeclaration" && node["declare"] === true),
    (block: Node) => A.map(nodesOf(block), (node) => node.start)
  )

/** The names the file's classes extend by a bare name: such a subclass may declare the key as a field. */
const extendedNames = (classes: ReadonlyArray<Node>): ReadonlyArray<string> =>
  A.getSomes(
    A.map(classes, (cls) =>
      pipe(
        child(cls, "superClass"),
        O.filter((heritage) => heritage.type === syntaxNodeTypes.Identifier),
        O.map(nameOf)
      )
    )
  )

/** Whether a class sits in no `declare` block and no class of the file extends it by its name. */
const standsAlone =
  (around: { readonly extended: ReadonlyArray<string>; readonly ambient: ReadonlyArray<number> }) =>
  (cls: Node): boolean =>
    !A.contains(around.ambient, cls.start) &&
    !O.exists(child(cls, "id"), (id) => A.contains(around.extended, nameOf(id)))

/** The place a class is: where it stands and its body. */
const placeOf = (cls: Node): O.Option<Place> => O.map(child(cls, "body"), (body) => ({ at: cls.start, body }))

/**
 * The classes the law refuses that the fix may write: plain, on `TaggedError`, asking Info, standing alone, in the
 * order the file has them (`nodesOf` walks the last child first), so one rewrite of them all stands at the first.
 */
const placesOf =
  (facts: Facts) =>
  (refused: ReadonlyArray<number>): ReadonlyArray<Place> => {
    const all = nodesOf(facts.program)
    const classes = A.sortWith(A.filter(all, isClass), (cls: Node) => cls.start, Num.Order)
    const standing = standsAlone({ extended: extendedNames(classes), ambient: ambientStarts(all) })
    const written = A.filter(
      classes,
      (cls) =>
        A.contains(refused, cls.start) && plainClass(facts.source)(cls) && infoTaggedError(facts)(cls) && standing(cls)
    )
    return A.getSomes(A.map(written, placeOf))
  }

/** The line a name needs: none when Effect's module is imported under it, its import when no declaration has it. */
const linesFor =
  (facts: Facts) =>
  (needed: Needed): O.Option<ReadonlyArray<string>> => {
    if (O.isSome(importOf(facts)(needed.wanted))) return O.some(A.empty())
    return A.some(facts.declared, (declared) => nameOf(declared) === needed.wanted.name)
      ? O.none()
      : O.some(A.of(needed.line))
  }

/** Whether nothing but blanks follows an import on its line, so a line written after it moves nothing. */
const endsItsLine =
  (source: string) =>
  (declaration: Node): boolean => {
    const lineEnd = O.getOrElse(Str.indexOf("\n", declaration.end)(source), () => source.length)
    return pipe(source, Str.slice(declaration.end, lineEnd), Str.trim, Str.isEmpty)
  }

/** The edits that add the lines the getters need after the last import; no edit when none is needed. */
const importEdits = (facts: Facts): O.Option<ReadonlyArray<SpanEdit>> =>
  O.flatMap(O.all([linesFor(facts)(reporterNeeded), linesFor(facts)(levelNeeded)]), ([reporter, level]) => {
    const lines = A.appendAll(reporter, level)
    if (A.isReadonlyArrayEmpty(lines)) return O.some(A.empty())
    return pipe(
      A.findLast(nodes(facts.program["body"]), (statement) => statement.type === "ImportDeclaration"),
      O.filter(endsItsLine(facts.source)),
      O.map((declaration) =>
        A.of(
          SpanEdit.make({
            start: declaration.end,
            end: declaration.end,
            text: `${facts.eol}${A.join(lines, facts.eol)}`
          })
        )
      )
    )
  })

/** The getter written right after the `{` of a body, with a line break before `}` when the body was empty. */
const getterEdit =
  (eol: string) =>
  (place: Place): SpanEdit =>
    SpanEdit.make({
      start: place.body.start + 1,
      end: place.body.start + 1,
      text: `${eol}${A.join(getterLines, eol)}${A.isReadonlyArrayEmpty(membersOf(place.body)) ? eol : ""}`
    })

/** One place's rewrite on its own, when the file imports what the getter reads. */
const alone =
  (eol: string) =>
  (place: Place): RewriteDraft =>
    RewriteDraft.make({ at: place.at, what: getterSaid, edits: [getterEdit(eol)(place)] })

/** Every place's getter and the imports they read, written together or not at all. */
const together =
  (eol: string) =>
  (at: { readonly places: A.NonEmptyReadonlyArray<Place>; readonly imports: ReadonlyArray<SpanEdit> }): RewriteDraft =>
    RewriteDraft.make({
      at: A.headNonEmpty(at.places).at,
      what: `${getterSaid}, on ${A.length(at.places)} of them, with the imports of ErrorReporter and LogLevel they read`,
      edits: A.appendAll(A.map(at.places, getterEdit(eol)), at.imports)
    })

/** The rewrites of the places: each on its own when no import is added, else one with the imports; none when blocked. */
const draftsOf =
  (facts: Facts) =>
  (places: A.NonEmptyReadonlyArray<Place>): ReadonlyArray<RewriteDraft> =>
    O.match(importEdits(facts), {
      onNone: () => A.empty(),
      onSome: (imports) =>
        A.isReadonlyArrayEmpty(imports)
          ? A.map(places, alone(facts.eol))
          : A.of(together(facts.eol)({ places, imports }))
    })

/**
 * The rewrites that give each refusal the reporting law refuses for want of a severity the getter that declares the
 * level a reporter already writes it at: `override get [ErrorReporter.severity](): LogLevel.Severity { return "Info" }`.
 *
 * **When to use**
 *
 * As the `fix` of `reportingSpec`, given the tree and text its `offsets` reads.
 *
 * **Details**
 *
 * A place is a class `undeclaredRefusals` refuses, so the places cannot drift from the law's. Of those, a class is
 * written only when it is named and not ambient, its base is `S.TaggedError<Self>(…)(…)` with `S` bound once by
 * `import * as S from "effect/Schema"`, its fields are an object written out with no computed key and none named
 * `"~effect/ErrorReporter/severity"` (the constructor assigns each field to the instance, which a key held by a getter
 * alone refuses), its `httpApiStatus` is not 409 or 429, every member's key is a plain name (so no member holds
 * `[ErrorReporter.severity]` already, at a wrong level or one the law cannot read), and no class of the file extends
 * it by name. `ErrorReporter` must be Effect's module imported whole, or declared nowhere in the
 * file; `LogLevel` the same, as a type import or a value. A name missing is imported on a line after the last import,
 * and then every getter of the pass is one rewrite with that edit, so no pass adds an import twice or a getter without
 * it. Every other place is left, and the law still refuses it.
 *
 * Undeclared, `ErrorReporter.getSeverity` finds the key missing and gives `"Info"`; with the getter it reads `"Info"`.
 * The getter is on the prototype, so the instance's own keys, its encoding and its equality are unchanged.
 *
 * **Gotchas**
 *
 * It reads one file: a subclass in another file that declares the key as a field no longer type-checks, since a field
 * may not override an accessor. A class of the same file that extends it by name keeps the place unwritten.
 *
 * **Example** (Giving a 404 its getter and the imports it reads)
 *
 * ```ts
 * import * as A from "effect/Array"
 * import * as O from "effect/Option"
 * import { reportingRewrites } from "./reportingFix.ts"
 * import { parsedAs } from "./tryCode.ts"
 *
 * const file = "packages/x/src/a.ts"
 * const source =
 *   'import * as S from "effect/Schema"\nexport class Gone extends S.TaggedError<Gone>()("Gone", {}, { httpApiStatus: 404 }) {}\n'
 * const parsed = parsedAs({ file, source })
 * const program = O.getOrThrow(parsed.program)
 * const drafts = reportingRewrites({ program, read: { file, source, comments: parsed.comments } })
 * A.map(drafts, (draft) => A.length(draft.edits)) // => [2]
 * ```
 *
 * @category getters
 */
export const reportingRewrites = (input: {
  readonly program: Node
  readonly read: ListedSource
}): ReadonlyArray<RewriteDraft> => {
  const refused = undeclaredRefusals(input.program, input.read)
  if (A.isReadonlyArrayEmpty(refused)) return A.empty()
  const facts: Facts = {
    source: input.read.source,
    program: input.program,
    declared: declaredIn(input.program),
    eol: Str.includes("\r\n")(input.read.source) ? "\r\n" : "\n"
  }
  const places = placesOf(facts)(refused)
  return A.isReadonlyArrayNonEmpty(places) ? draftsOf(facts)(places) : A.empty()
}

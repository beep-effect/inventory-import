/**
 * The part of `docs check` that holds each document to the schema of its type (`DocumentFrontmatter`), over the one
 * corpus the `Corpus` service reads. For every document that names a `type` and is not a reserved `index.md` or
 * `log.md`:
 *
 * **Details**
 *
 * - **Its `type` is one of the sixteen** `DocumentTypeName` declares; any other is refused with the sixteen listed.
 * - **Every key of its frontmatter is one its type declares**; any other is refused with what the type carries and
 *   what it may carry.
 * - **Each key the type requires is there, and each key given decodes** with the type's own field schema; a refusal
 *   names the key's line (the `type` key's for a key that is missing) and says what the key takes, from the `expected`
 *   annotation of the field's schema, so the words are said once, on the schema.
 *
 * The literal sets of a goal's `status` and an exploration's `status` and `stage` are the schemas' (`GoalStatus`,
 * `ExplorationStatus`, `ExplorationStage`): the schema is the one source of the words, and the README of each folder,
 * which names them in backticks after the key for a person, is held to agree with it, read from the tree when the
 * graph holds it. A document with no frontmatter, a block that is no mapping, or no `type` is the corpus part's and
 * the OKF part's to refuse, before this part runs; it is not read here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Eq from "effect/Equal"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as HashSet from "effect/HashSet"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as SchemaAST from "effect/SchemaAST"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { namesSaid } from "../../internal/reportFormatting.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { CorpusFolder, FileLine, Frontmatter, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"
import { DocumentFrontmatter, DocumentTypeName, isTermFile } from "./DocumentType.schema.ts"
import { ExplorationStage, ExplorationStatus, GoalStatus, choicesSaid } from "./FrontmatterValue.schema.ts"
import { ReservedName } from "./Okf.check.ts"

const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))
const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))
const typeKey = DocumentTypeName.pipe(S.annotateKey({ description: "The document's type" }))
const frontmatterKey = S.NonEmptyString.pipe(S.annotateKey({ description: "The frontmatter key" }))

/**
 * A folder whose README names the words a key takes
 *
 * **Details**
 *
 * A folder whose README names, for a person, the words a key of its packets' frontmatter takes.
 *
 * @see {@link ReadmeFolder.Encoded} for the input alternatives `"goals"` and `"explorations"`
 * @category models
 */
export const ReadmeFolder = CorpusFolder.pick(["goals", "explorations"]).pipe(
  $I.annotate("ReadmeFolder", { description: "A folder whose README names the words a key takes" })
)

export type ReadmeFolder = typeof ReadmeFolder.Type

export declare namespace ReadmeFolder {
  /**
   * The encoded value of `ReadmeFolder`, written out.
   *
   * @see {@link ReadmeFolder} for the schema that distinguishes the cases `"goals"` and `"explorations"`
   * @category models
   */
  export type Encoded = "goals" | "explorations"
}

/**
 * A key whose words a folder's README names
 *
 * **Details**
 *
 * A key whose words a README names: a packet's `status`, an exploration's `stage`.
 *
 * @see {@link ReadmeKey.Encoded} for the input alternatives `"status"` and `"stage"`
 * @category models
 */
// literal-case: names of Markdown frontmatter fields
export const ReadmeKey = LiteralKit(["status", "stage"]).pipe(
  $I.annotate("ReadmeKey", { description: "A key whose words a folder's README names" })
)

export type ReadmeKey = typeof ReadmeKey.Type

export declare namespace ReadmeKey {
  /**
   * `ReadmeKey` encodes as `"status"` or `"stage"`.
   *
   * @see {@link ReadmeKey} for the schema that distinguishes the cases `"status"` and `"stage"`
   * @category models
   */
  export type Encoded = "status" | "stage"
}

/**
 * How many documents of one type were held
 *
 * @see {@link TypeHeld.Encoded} for the `type` and `documents` fields
 * @category models
 */
export class TypeHeld extends S.Opaque<TypeHeld, { readonly brand: unique symbol }>()(
  S.Struct({
    type: typeKey,
    documents: S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(
      S.annotateKey({ description: "How many documents of it were held" })
    )
  }).pipe($I.annotate("TypeHeld", { description: "How many documents of one type were held" }))
) {}

export declare namespace TypeHeld {
  /**
   * The encoded value of `TypeHeld`, written out.
   *
   * @see {@link TypeHeld} for the schema that checks the `type` and `documents` fields
   * @category models
   */
  export interface Encoded {
    readonly type: DocumentTypeName.Encoded
    readonly documents: number
  }
}

/**
 * A document refused against the schema of its type, a README that disagrees with one, or all held
 *
 * **Details**
 *
 * What `docs check` finds against the schemas of the document types: a type no schema declares, a key the type does
 * not declare, a key it requires missing, a value of the wrong shape, a term that does not carry exactly one of `description` and
 * `vocabulary`, a term outside the glossary terms folder, a README whose words for a key differ from the
 * schema's, or that every document holds.
 *
 * @see {@link TypeFinding.Encoded} for the input alternatives including `TermDefinition.Encoded` and `MisplacedTerm.Encoded`
 * @category models
 */
export const TypeFinding = S.TaggedUnion({
  UnknownType: {
    file: fileKey,
    line: lineKey,
    written: S.NonEmptyString.pipe(S.annotateKey({ description: "The `type` the document gives" }))
  },
  TermDefinition: { file: fileKey, line: lineKey },
  MisplacedTerm: { file: fileKey, line: lineKey },
  UndeclaredKey: {
    file: fileKey,
    line: lineKey,
    type: typeKey,
    key: S.String.pipe(S.annotateKey({ description: "The undeclared YAML key" })),
    carries: S.NonEmptyArray(S.NonEmptyString).pipe(S.annotateKey({ description: "The keys the type requires" })),
    may: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The keys the type allows beside them" }))
  },
  MissingKey: {
    file: fileKey,
    line: lineKey,
    type: typeKey,
    key: frontmatterKey,
    expected: S.NonEmptyString.pipe(S.annotateKey({ description: "What the key takes, said" }))
  },
  WrongShape: {
    file: fileKey,
    line: lineKey,
    type: typeKey,
    key: frontmatterKey,
    written: S.NonEmptyString.pipe(S.annotateKey({ description: "The value the document gives, said" })),
    expected: S.NonEmptyString.pipe(S.annotateKey({ description: "What the key takes, said" }))
  },
  ReadmeWords: {
    folder: ReadmeFolder.pipe(S.annotateKey({ description: "The folder whose README names the words" })),
    key: ReadmeKey.pipe(S.annotateKey({ description: "The key the words are for" })),
    type: typeKey,
    named: S.Array(S.NonEmptyString).pipe(S.annotateKey({ description: "The words the README names, in its order" })),
    declared: S.NonEmptyArray(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The words the type's schema declares" })
    )
  },
  Held: {
    types: S.Array(TypeHeld).pipe(S.annotateKey({ description: "Each of the sixteen types, with its documents" }))
  }
}).pipe(
  $I.annotate("TypeFinding", {
    description: "A document refused against the schema of its type, a README that disagrees with one, or all held"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints: a refusal to standard error, the count to standard output.
     *
     * @category rendering
     */
    typeSentence: schema.match({
      TermDefinition: ({ file, line }) =>
        fail(`${file}:${line} must carry exactly one of \`description\` and \`vocabulary\`.`),
      MisplacedTerm: ({ file, line }) =>
        fail(`${file}:${line} declares a Term. Give it an address of the form docs/terms/<slug>.md.`),
      UnknownType: ({ file, line, written }) =>
        fail(
          `${file}:${line} gives \`type\` "${written}", which no schema declares. A document's type is one of\n` +
            `    ${choicesSaid(DocumentTypeName.literals)}; a new one needs its schema and the owner's word (docs/laws.md).`
        ),
      UndeclaredKey: ({ file, line, type, key, carries, may }) =>
        fail(
          `${file}:${line} gives ${aType(type)} the key \`${key || '""'}\`, which the type does not declare: ${aType(type)} carries\n` +
            `    ${namesSaid(ticked(carries))}${A.isReadonlyArrayNonEmpty(may) ? ` and may carry ${choicesSaid(ticked(may))}` : ", and nothing else"}; take \`${key || '""'}\` out, or spell it as one of those (docs/laws.md).`
        ),
      MissingKey: ({ file, line, type, key, expected }) =>
        fail(
          `${file}:${line} is ${aType(type)} with no \`${key}\`, which every ${type} carries: give it, ${expected}\n` +
            "    (docs/laws.md)."
        ),
      WrongShape: ({ file, line, type, key, written, expected }) =>
        fail(
          `${file}:${line} gives \`${key}\` ${written}, which ${aType(type)} does not take: its \`${key}\` is\n` +
            `    ${expected} (docs/laws.md).`
        ),
      ReadmeWords: ({ folder, key, type, named, declared }) =>
        fail(
          `${folder}/README.md names ${A.isReadonlyArrayNonEmpty(named) ? choicesSaid(named) : "no word"} for \`${key}\`, and the schema of ${aType(type)}\n` +
            `    declares ${choicesSaid(declared)}: the schema is the one source, so write its words in backticks after\n` +
            `    \`${key}\`, as "\`${key}\` (${choicesSaid(ticked(declared))})" (docs/laws.md).`
        ),
      Held: ({ types }) =>
        out(
          `docs:check OK  ${A.reduce(types, 0, (sum, held) => sum + held.documents)} documents held to the schema of their type: ${A.join(
            A.map(types, ({ type, documents }) => `${documents} ${type}`),
            ", "
          )}`
        )
    })
  }))
)

export type TypeFinding = typeof TypeFinding.Type

export declare namespace TypeFinding {
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"UnknownType"`.
   *
   * @category models
   */
  export type UnknownType = Extract<TypeFinding, { readonly _tag: "UnknownType" }>
  /**
   * The wire representation of the `UnknownType` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UnknownType {
    /**
     * The `UnknownType` case of `TypeFinding` in its serialized form, with `file`, `line`, `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UnknownType"
      readonly file: string
      readonly line: number
      readonly written: string
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"TermDefinition"`.
   *
   * @category models
   */
  export type TermDefinition = Extract<TypeFinding, { readonly _tag: "TermDefinition" }>
  /**
   * The wire representation of the `TermDefinition` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace TermDefinition {
    /**
     * The `TermDefinition` case of `TypeFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "TermDefinition"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"MisplacedTerm"`.
   *
   * @category models
   */
  export type MisplacedTerm = Extract<TypeFinding, { readonly _tag: "MisplacedTerm" }>
  /**
   * The wire representation of the `MisplacedTerm` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MisplacedTerm {
    /**
     * The `MisplacedTerm` case of `TypeFinding` in its serialized form, with `file`, `line`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MisplacedTerm"
      readonly file: string
      readonly line: number
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"UndeclaredKey"`.
   *
   * @category models
   */
  export type UndeclaredKey = Extract<TypeFinding, { readonly _tag: "UndeclaredKey" }>
  /**
   * The wire representation of the `UndeclaredKey` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace UndeclaredKey {
    /**
     * The `UndeclaredKey` case of `TypeFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "UndeclaredKey"
      readonly file: string
      readonly line: number
      readonly type: DocumentTypeName.Encoded
      readonly key: string
      readonly carries: readonly [string, ...ReadonlyArray<string>]
      readonly may: ReadonlyArray<string>
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"MissingKey"`.
   *
   * @category models
   */
  export type MissingKey = Extract<TypeFinding, { readonly _tag: "MissingKey" }>
  /**
   * The wire representation of the `MissingKey` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace MissingKey {
    /**
     * The `MissingKey` case of `TypeFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "MissingKey"
      readonly file: string
      readonly line: number
      readonly type: DocumentTypeName.Encoded
      readonly key: string
      readonly expected: string
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"WrongShape"`.
   *
   * @category models
   */
  export type WrongShape = Extract<TypeFinding, { readonly _tag: "WrongShape" }>
  /**
   * The wire representation of the `WrongShape` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongShape {
    /**
     * The `WrongShape` case of `TypeFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongShape"
      readonly file: string
      readonly line: number
      readonly type: DocumentTypeName.Encoded
      readonly key: string
      readonly written: string
      readonly expected: string
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"ReadmeWords"`.
   *
   * @category models
   */
  export type ReadmeWords = Extract<TypeFinding, { readonly _tag: "ReadmeWords" }>
  /**
   * The wire representation of the `ReadmeWords` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ReadmeWords {
    /**
     * The `ReadmeWords` case of `TypeFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReadmeWords"
      readonly folder: ReadmeFolder.Encoded
      readonly key: ReadmeKey.Encoded
      readonly type: DocumentTypeName.Encoded
      readonly named: ReadonlyArray<string>
      readonly declared: readonly [string, ...ReadonlyArray<string>]
    }
  }
  /**
   * Narrows `TypeFinding` to records whose `_tag` is `"Held"`. Read the decoded payload from `types`.
   *
   * @category models
   */
  export type Held = Extract<TypeFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `TypeFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `TypeFinding` in its serialized form, with `types`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly types: ReadonlyArray<TypeHeld.Encoded>
    }
  }
  /**
   * The encoded form accepted by the `TypeFinding` schema.
   *
   * @see {@link TypeFinding} for the schema that distinguishes the cases including `TermDefinition.Encoded` and `MisplacedTerm.Encoded`
   * @category models
   */
  export type Encoded =
    | TermDefinition.Encoded
    | MisplacedTerm.Encoded
    | UnknownType.Encoded
    | UndeclaredKey.Encoded
    | MissingKey.Encoded
    | WrongShape.Encoded
    | ReadmeWords.Encoded
    | Held.Encoded
}

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/** A type with its article: "a Goal", "an Exploration". */
const aType = (type: DocumentTypeName): string => `${/^[AEIOU]/.test(type) ? "an" : "a"} ${type}`

/** Each key in backticks. */
const ticked = (keys: A.NonEmptyReadonlyArray<string>): A.NonEmptyReadonlyArray<string> =>
  A.map(keys, (key) => `\`${key}\``)

/** How each kind of value YAML gives is said, asked in order; a value none of them takes is a mapping. */
const valueReaders: ReadonlyArray<readonly [(value: unknown) => boolean, (value: unknown) => string]> = [
  [(value) => P.isNullish(value) || (P.isString(value) && Str.isEmpty(value)), () => "nothing"],
  [P.isString, (value) => `"${String(value)}"`],
  [P.isNumber, (value) => `${String(value)} (a number)`],
  [P.isBoolean, (value) => `${String(value)} (true or false)`],
  [A.isArray, () => "a list"]
]

/** A value YAML gave, said for a refusal: nothing for null or empty text, text in quotes, and what anything else is. */
const valueSaid = (value: unknown): string =>
  A.findFirst(valueReaders, ([reads]) => reads(value)).pipe(
    O.match({ onNone: () => "a mapping", onSome: ([, say]) => say(value) })
  )

/** What a field of a type's schema says of itself: whether it is required, and what it takes. */
const fieldOf = (field: S.Top): { readonly required: boolean; readonly expected: string } => {
  const encoded = S.toEncoded(field).ast
  return {
    required: !SchemaAST.isOptional(encoded),
    expected: O.getOrElse(O.fromNullishOr(SchemaAST.resolveAt<string>("expected")(encoded)), () => "as its schema says")
  }
}

/**
 * The keys a type declares besides `type`, each with whether it is required and what it takes, in the order the schema
 * writes them.
 *
 * @category getters
 */
export const keysOf = (
  type: DocumentTypeName
): ReadonlyArray<{
  readonly key: string
  readonly field: S.Codec<unknown, unknown>
  readonly required: boolean
  readonly expected: string
}> =>
  A.filterMap(R.toEntries<string, S.Codec<unknown, unknown>>(DocumentFrontmatter.cases[type].fields), ([key, field]) =>
    key === "type" ? Result.failVoid : Result.succeed({ key, field, ...fieldOf(field) })
  )

/** Whether one key's value, or its absence, decodes with the type's field schema for it. */
const decodesKey = (input: {
  readonly key: string
  readonly field: S.Codec<unknown, unknown>
  readonly given: O.Option<unknown>
}): boolean =>
  pipe(
    R.getSomes({ [input.key]: input.given }),
    S.decodeOption(S.Struct(R.singleton(input.key, input.field))),
    O.isSome
  )

/** The refusals of one document's frontmatter against its type's schema. */
const documentFindings = (input: {
  readonly file: string
  readonly written: string
  readonly fields: R.ReadonlyRecord<string, unknown>
  readonly keys: R.ReadonlyRecord<string, number>
}): ReadonlyArray<TypeFinding> => {
  const { file, written, fields, keys } = input
  const lineOf = (key: string): number => O.getOrElse(R.get(keys, key), () => 1)
  return O.match(DocumentTypeName.decodeUnknownOption(written), {
    onNone: () => [TypeFinding.cases.UnknownType.make({ file, line: lineOf("type"), written })],
    onSome: (type) => {
      if (type === "Term" && !isTermFile(file))
        return [TypeFinding.cases.MisplacedTerm.make({ file, line: lineOf("type") })]
      if (O.isSome(S.decodeUnknownOption(DocumentFrontmatter.cases[type])(fields))) return []
      const declared = keysOf(type)
      const carries = A.prepend(
        A.map(
          A.filter(declared, (key) => key.required),
          (key) => key.key
        ),
        "type"
      )
      const may = A.map(
        A.filter(declared, (key) => !key.required),
        (key) => key.key
      )
      const names = HashSet.fromIterable(
        A.prepend(
          A.map(declared, (key) => key.key),
          "type"
        )
      )
      const undeclared = A.filterMap(
        A.sort(
          R.keys(keys),
          Order.mapInput(Order.Number, (key: string) => lineOf(key))
        ),
        (key) =>
          HashSet.has(names, key)
            ? Result.failVoid
            : Result.succeed(TypeFinding.cases.UndeclaredKey.make({ file, line: lineOf(key), type, key, carries, may }))
      )
      const shapes = A.filterMap(declared, ({ key, field, expected }) => {
        const given = R.get(fields, key)
        if (decodesKey({ key, field, given })) return Result.failVoid
        return given.pipe(
          O.match({
            onNone: (): TypeFinding =>
              TypeFinding.cases.MissingKey.make({ file, line: lineOf("type"), type, key, expected }),
            onSome: (value): TypeFinding =>
              TypeFinding.cases.WrongShape.make({
                file,
                line: lineOf(key),
                type,
                key,
                written: valueSaid(value),
                expected
              })
          }),
          Result.succeed
        )
      })
      const findings = A.appendAll(undeclared, shapes)
      return type === "Term" && R.has(fields, "description") === R.has(fields, "vocabulary")
        ? A.append(
            findings,
            TypeFinding.cases.TermDefinition.make({
              file,
              line: lineOf(R.has(fields, "vocabulary") ? "vocabulary" : "type")
            })
          )
        : findings
    }
  })
}

/** A document held here: its frontmatter a mapping that names a type, and its file not reserved. */
const heldOf = (
  document: Document
): O.Option<{
  readonly file: string
  readonly written: string
  readonly fields: R.ReadonlyRecord<string, unknown>
  readonly keys: R.ReadonlyRecord<string, number>
}> =>
  ReservedName.is(A.lastNonEmpty(Str.split("/")(document.path)))
    ? O.none()
    : Frontmatter.match(document.frontmatter, {
        Mapping: ({ fields, keys }) =>
          O.map(document.type, (written) => ({ file: document.path, written, fields, keys })),
        Absent: () => O.none(),
        NotMapping: () => O.none(),
        Unparsed: () => O.none()
      })

/**
 * Each folder's README, the key its words are for, the type whose schema declares them, and the words declared.
 *
 * @category constants
 */
export const readmeKeys: ReadonlyArray<{
  readonly folder: ReadmeFolder
  readonly key: ReadmeKey
  readonly type: DocumentTypeName
  readonly declared: A.NonEmptyReadonlyArray<string>
}> = [
  { folder: "goals", key: "status", type: "Goal", declared: GoalStatus.literals },
  { folder: "explorations", key: "status", type: "Exploration", declared: ExplorationStatus.literals },
  { folder: "explorations", key: "stage", type: "Exploration", declared: ExplorationStage.literals }
]

/**
 * The words a README names for a key: those in backticks between `` `<key>` ( `` and the bracket that closes them,
 * over as many lines as they take.
 *
 * **Example** (Reading status values from a Markdown definition)
 *
 * ```ts
 * import { wordsNamed } from "./DocumentTypes.check.ts"
 *
 * wordsNamed({ readme: "`status` (`active` or `done`)", key: "status" }) // => ["active", "done"]
 * ```
 *
 * @category getters
 */
export const wordsNamed = (input: { readonly readme: string; readonly key: ReadmeKey }): ReadonlyArray<string> =>
  A.flatMap(A.fromNullishOr(new RegExp(`\`${input.key}\` \\(([^)]*)\\)`).exec(input.readme)?.[1]), (words) =>
    A.filterMap(A.fromIterable(Str.matchAll(/`([^`]+)`/g)(words)), (match) =>
      Result.fromNullishOr(match[1], () => match)
    )
  )

/**
 * The corpus held to the schemas of its types: each refusal in the order of the documents' paths, each key in the order
 * of its line, then each README whose words disagree with a schema's; when nothing is refused, how many documents of
 * each of the sixteen types were held. `readmes` gives the text of each folder's README the graph holds.
 *
 * @category getters
 */
export const typeFindings = (input: {
  readonly graph: DocumentGraph
  readonly readmes: HashMap.HashMap<ReadmeFolder, string>
  readonly goalLists?: HashSet.HashSet<string>
  readonly inherited?: HashSet.HashSet<string>
}): ReadonlyArray<TypeFinding> => {
  const held = input.graph.documents.pipe(
    HashMap.toValues,
    A.sort(Order.mapInput(Order.String, (document: Document) => document.path)),
    A.filterMap(Filter.fromPredicateOption(heldOf))
  )
  const inherited = input.inherited ?? HashSet.empty<string>()
  const refused = A.filter(
    A.flatMap(held, documentFindings),
    (finding) =>
      !TypeFinding.guards.UndeclaredKey(finding) ||
      !(
        (finding.key === "from" && HashSet.has(inherited, finding.file)) ||
        (finding.key === "goals" && input.goalLists !== undefined && HashSet.has(input.goalLists, finding.file))
      )
  )
  const readme = A.filterMap(readmeKeys, ({ folder, key, type, declared }) =>
    input.readmes.pipe(
      HashMap.get(folder),
      O.match({
        onNone: () =>
          A.some(held, (doc) => doc.written === type)
            ? Result.succeed(TypeFinding.cases.ReadmeWords.make({ folder, key, type, named: [], declared }))
            : Result.failVoid,
        onSome: (text) => {
          const named = A.filter(wordsNamed({ readme: text, key }), Str.isNonEmpty)
          return Eq.equals(HashSet.fromIterable(named), HashSet.fromIterable(declared))
            ? Result.failVoid
            : Result.succeed(TypeFinding.cases.ReadmeWords.make({ folder, key, type, named, declared }))
        }
      })
    )
  )
  const all = A.appendAll(refused, readme)
  if (A.isReadonlyArrayNonEmpty(all)) return all
  const counts = pipe(
    A.groupBy(held, (document) => document.written),
    R.map(A.length)
  )
  return [
    TypeFinding.cases.Held.make({
      types: A.map(DocumentTypeName.literals, (type) =>
        TypeHeld.make({ type, documents: O.getOrElse(R.get(counts, type), () => 0) })
      )
    })
  ]
}

/**
 * Reads the corpus and holds each document to the schema of its type. The README of each folder whose words a schema
 * declares is read from the tree when the graph holds it, since the graph keeps no document's text; one that cannot be
 * read names no word.
 *
 * @category programs
 */
export const typesCheck = Effect.fn("DocumentTypes.check")(function* (exceptions?: {
  readonly origins: HashSet.HashSet<string>
  readonly goalLists: HashSet.HashSet<string>
}): Effect.fn.Return<ReadonlyArray<TypeFinding>, RepoError, Corpus | Repo> {
  const corpus = yield* Corpus
  const repo = yield* Repo
  const graph = yield* corpus.graph
  const readmes = yield* Effect.forEach(
    A.filter(ReadmeFolder.literals, (folder) => HashMap.has(graph.documents, `${folder}/README.md`)),
    (folder) =>
      Effect.map(
        repo.text(repo.join(repo.root, folder, "README.md")).pipe(Effect.orElseSucceed(() => "")),
        (text) => [folder, text] as const
      ),
    { concurrency: 2 }
  )
  return typeFindings({
    graph,
    readmes: HashMap.fromIterable(readmes),
    inherited: exceptions?.origins ?? HashSet.empty<string>(),
    goalLists: exceptions?.goalLists ?? HashSet.empty<string>()
  })
})

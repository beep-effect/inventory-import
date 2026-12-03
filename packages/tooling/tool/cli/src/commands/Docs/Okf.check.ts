/**
 * The part of `docs check` that holds the corpus to Open Knowledge Format 0.3: every document of the four folders the
 * `Corpus` service reads, the root `decisions/` among them, each folder a bundle, read once. It replaced the OKF
 * skill's Bash validator for 0.2, which is no longer run.
 *
 * What it holds is what OKF 0.3 calls a conformant bundle (§11.1), read strictly, the two rules the knowledge format
 * exploration decided beyond it, that the frontmatter is YAML and every document has a type, and the statuses a goal
 * and an exploration may have:
 *
 * - **Every document names its `type`.** OKF lets a file with no frontmatter or no `type` pass as "not a concept"
 *   (§3.2); here each is refused, with the file and the line. The frontmatter itself is a YAML mapping, fenced by lines
 *   that are exactly `---` (§4): the corpus part (`corpusCheck`) refuses a block that is not, before this part runs.
 * - **A reserved file is held to the format's rule for it** (§3.1, §8, §9), at any level: an `index.md` has a section
 *   under a heading, and no frontmatter unless it is its bundle's root, where it may hold `okf_version` (which is
 *   then "0.3", the version the bundles are held to), `title`, `description`, `license` and keys of our own, never a
 *   key OKF defines for a concept; a `log.md` has no frontmatter, and its dates, the level-two headings, are written
 *   `YYYY-MM-DD`, newest first.
 * - **A goal's and an exploration's `status` is one its folder's README names**: the words in backticks after
 *   `status`, as "`status` (`active`, `done` or `dropped`)". Every document of those two folders that gives a `status`
 *   is held, a reserved file aside, and a README that names none is refused once one of its folder's documents gives
 *   one. The README's body is not in the graph, which keeps a document's frontmatter, links and headings and not its
 *   text, so it is read from the tree, and only when the graph holds it. The documentation's own pages and the
 *   decisions keep no list of statuses, so theirs is not held; a decision's `state` is the decisions' check's.
 *
 * What OKF leaves to its readers is not refused (§11.2): an unknown `type`, an unknown key, a `status` outside the
 * format's three (the goals' and explorations' own statuses stay as they are), the shape of `tags`, `generated`,
 * `verified`, `sources` and the rest, and a broken link (the corpus part refuses one, as our own rule). A bundle whose
 * root has no `index.md` declaring `okf_version` is printed as a note: the format asks it (a SHOULD, §8.1) and refuses
 * nothing for it. A schema for each type is not held here.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import { pipe } from "effect/Function"
import * as HashMap from "effect/HashMap"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { $RepoCliId } from "@beep/identity/packages"
import { LiteralKit } from "@beep/schema/LiteralKit"
import { CalendarDay } from "@beep/schema/LocalDate"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { CorpusFolder, FileLine, Frontmatter, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"

const $I = $RepoCliId.create("commands/Docs/Okf.check")

/** The version of the format the bundles are held to, and the one a bundle's root `index.md` declares. */
export const okfVersion = "0.3"

/**
 * The file names OKF 0.3 reserves at every level of a bundle (§3.1): never a concept, each held to its own rule.
 *
 * @category schemas
 */
// literal-case: the file names OKF reserves
export const ReservedName = LiteralKit(["index.md", "log.md"]).pipe(
  $I.annoteSchema("ReservedName", { description: "A file name OKF 0.3 reserves at every level of a bundle" })
)

/** The decoded value of `ReservedName`. */
export type ReservedName = typeof ReservedName.Type

/** The encoded value of `ReservedName`, written out. */
export declare namespace ReservedName {
  export type Encoded = "index.md" | "log.md"
}

/**
 * The keys OKF 0.3 defines for a concept and not for a bundle (§4.1, §5, §10): a bundle's root `index.md` may not carry
 * them, since its keys apply to the bundle (§8.1). `title` and `description` are the bundle's too.
 *
 * @category schemas
 */
// literal-case: OKF's frontmatter keys for a concept
export const ConceptKey = LiteralKit([
  "type",
  "resource",
  "tags",
  "sources",
  "usage_window",
  "generated",
  "verified",
  "status",
  "superseded_by",
  "stale_after",
  "runtime",
  "parameters",
  "computation",
  "executor",
  "attester"
]).pipe($I.annoteSchema("ConceptKey", { description: "A key OKF 0.3 defines for a concept and not for a bundle" }))

/** The decoded value of `ConceptKey`. */
export type ConceptKey = typeof ConceptKey.Type

/** The encoded value of `ConceptKey`, written out. */
export declare namespace ConceptKey {
  export type Encoded =
    | "type"
    | "resource"
    | "tags"
    | "sources"
    | "usage_window"
    | "generated"
    | "verified"
    | "status"
    | "superseded_by"
    | "stale_after"
    | "runtime"
    | "parameters"
    | "computation"
    | "executor"
    | "attester"
}

/**
 * The keys of a bundle's root `index.md` that hold text when they are given (§8.1); `okf_version` is held apart.
 *
 * @category schemas
 */
// literal-case: OKF's keys of a bundle's index
export const BundleTextKey = LiteralKit(["title", "description", "license"]).pipe(
  $I.annoteSchema("BundleTextKey", { description: "A key of a bundle's root index.md whose value is text" })
)

/** The decoded value of `BundleTextKey`. */
export type BundleTextKey = typeof BundleTextKey.Type

/** The encoded value of `BundleTextKey`, written out. */
export declare namespace BundleTextKey {
  export type Encoded = "title" | "description" | "license"
}

/**
 * Why a document names no `type`: its frontmatter has no `type` key, one that is empty or null, or one that is not
 * text.
 *
 * @category schemas
 */
export const TypeFault = LiteralKit(["Absent", "Empty", "NotText"]).pipe(
  $I.annoteSchema("TypeFault", { description: "Why a document's frontmatter names no type" })
)

/** The decoded value of `TypeFault`. */
export type TypeFault = typeof TypeFault.Type

/** The encoded value of `TypeFault`, written out. */
export declare namespace TypeFault {
  export type Encoded = "Absent" | "Empty" | "NotText"
}

/**
 * The folders whose README names the statuses a document in them may have.
 *
 * @category schemas
 */
export const StatusFolder = CorpusFolder.pick(["goals", "explorations"]).pipe(
  $I.annoteSchema("StatusFolder", { description: "A folder whose README names the statuses its documents may have" })
)

/** The decoded value of `StatusFolder`. */
export type StatusFolder = typeof StatusFolder.Type

/** The encoded value of `StatusFolder`, written out. */
export declare namespace StatusFolder {
  export type Encoded = "goals" | "explorations"
}

const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))
const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))
const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * How many documents of one folder were held.
 *
 * @category schemas
 */
export class FolderCount extends S.Opaque<FolderCount, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: CorpusFolder.pipe(S.annotateKey({ description: "The folder, a bundle" })),
    documents: countKey("How many of its documents were held")
  }).pipe($I.annoteSchema("FolderCount", { description: "How many documents of one folder were held" }))
) {}

/** The encoded value of `FolderCount`, written out. */
export declare namespace FolderCount {
  export interface Encoded {
    readonly folder: CorpusFolder.Encoded
    readonly documents: number
  }
}

/**
 * What `docs check` finds against OKF 0.3: each refusal with its file and line, the note on bundles whose root
 * declares no version, or that the corpus holds.
 *
 * @category schemas
 */
export const OkfFinding = S.TaggedUnion({
  NoFrontmatter: { file: fileKey },
  NoType: { file: fileKey, line: lineKey, fault: TypeFault.pipe(S.annotateKey({ description: "Why it names none" })) },
  ReservedFrontmatter: {
    file: fileKey,
    line: lineKey,
    reserved: ReservedName.pipe(S.annotateKey({ description: "The reserved name the file has" }))
  },
  ConceptKeyInIndex: {
    file: fileKey,
    line: lineKey,
    key: ConceptKey.pipe(S.annotateKey({ description: "The key a bundle's root index.md may not carry" }))
  },
  WrongVersion: {
    file: fileKey,
    line: lineKey,
    written: S.NonEmptyString.pipe(S.annotateKey({ description: "What `okf_version` holds, said" }))
  },
  NotText: {
    file: fileKey,
    line: lineKey,
    key: BundleTextKey.pipe(S.annotateKey({ description: "The key whose value is not text" }))
  },
  NoSection: { file: fileKey },
  LogDate: {
    file: fileKey,
    line: lineKey,
    heading: S.String.pipe(S.annotateKey({ description: "The level-two heading that is no date" }))
  },
  LogOrder: {
    file: fileKey,
    line: lineKey,
    date: CalendarDay.pipe(S.annotateKey({ description: "The date on this line" })),
    previous: CalendarDay.pipe(S.annotateKey({ description: "The date of the heading before it" }))
  },
  UnknownStatus: {
    file: fileKey,
    line: lineKey,
    folder: StatusFolder.pipe(S.annotateKey({ description: "The folder whose README names the statuses" })),
    status: S.NonEmptyString.pipe(S.annotateKey({ description: "What `status` holds, said" })),
    named: S.NonEmptyArray(S.String).pipe(S.annotateKey({ description: "The statuses the folder's README names" }))
  },
  StatusesUnnamed: {
    folder: StatusFolder.pipe(S.annotateKey({ description: "The folder whose README names no statuses" }))
  },
  NothingRead: {},
  Undeclared: {
    folders: S.NonEmptyArray(CorpusFolder).pipe(
      S.annotateKey({ description: "The bundles whose root has no index.md declaring okf_version" })
    )
  },
  Held: {
    folders: S.Array(FolderCount).pipe(S.annotateKey({ description: "How many documents of each folder were held" })),
    reserved: countKey("How many of them are an index.md or a log.md")
  }
}).pipe(
  $I.annoteSchema("OkfFinding", {
    description:
      "A document refused against OKF 0.3 with its file and line, the bundles that declare no version, or all held"
  })
)

/** The decoded value of `OkfFinding`. */
export type OkfFinding = typeof OkfFinding.Type

/** `OkfFinding` and each case, written out. */
export declare namespace OkfFinding {
  export type NoFrontmatter = Extract<OkfFinding, { readonly _tag: "NoFrontmatter" }>
  export namespace NoFrontmatter {
    export interface Encoded {
      readonly _tag: "NoFrontmatter"
      readonly file: string
    }
  }
  export type NoType = Extract<OkfFinding, { readonly _tag: "NoType" }>
  export namespace NoType {
    export interface Encoded {
      readonly _tag: "NoType"
      readonly file: string
      readonly line: number
      readonly fault: TypeFault.Encoded
    }
  }
  export type ReservedFrontmatter = Extract<OkfFinding, { readonly _tag: "ReservedFrontmatter" }>
  export namespace ReservedFrontmatter {
    export interface Encoded {
      readonly _tag: "ReservedFrontmatter"
      readonly file: string
      readonly line: number
      readonly reserved: ReservedName.Encoded
    }
  }
  export type ConceptKeyInIndex = Extract<OkfFinding, { readonly _tag: "ConceptKeyInIndex" }>
  export namespace ConceptKeyInIndex {
    export interface Encoded {
      readonly _tag: "ConceptKeyInIndex"
      readonly file: string
      readonly line: number
      readonly key: ConceptKey.Encoded
    }
  }
  export type WrongVersion = Extract<OkfFinding, { readonly _tag: "WrongVersion" }>
  export namespace WrongVersion {
    export interface Encoded {
      readonly _tag: "WrongVersion"
      readonly file: string
      readonly line: number
      readonly written: string
    }
  }
  export type NotText = Extract<OkfFinding, { readonly _tag: "NotText" }>
  export namespace NotText {
    export interface Encoded {
      readonly _tag: "NotText"
      readonly file: string
      readonly line: number
      readonly key: BundleTextKey.Encoded
    }
  }
  export type NoSection = Extract<OkfFinding, { readonly _tag: "NoSection" }>
  export namespace NoSection {
    export interface Encoded {
      readonly _tag: "NoSection"
      readonly file: string
    }
  }
  export type LogDate = Extract<OkfFinding, { readonly _tag: "LogDate" }>
  export namespace LogDate {
    export interface Encoded {
      readonly _tag: "LogDate"
      readonly file: string
      readonly line: number
      readonly heading: string
    }
  }
  export type LogOrder = Extract<OkfFinding, { readonly _tag: "LogOrder" }>
  export namespace LogOrder {
    export interface Encoded {
      readonly _tag: "LogOrder"
      readonly file: string
      readonly line: number
      readonly date: string
      readonly previous: string
    }
  }
  export type UnknownStatus = Extract<OkfFinding, { readonly _tag: "UnknownStatus" }>
  export namespace UnknownStatus {
    export interface Encoded {
      readonly _tag: "UnknownStatus"
      readonly file: string
      readonly line: number
      readonly folder: StatusFolder.Encoded
      readonly status: string
      readonly named: readonly [string, ...ReadonlyArray<string>]
    }
  }
  export type StatusesUnnamed = Extract<OkfFinding, { readonly _tag: "StatusesUnnamed" }>
  export namespace StatusesUnnamed {
    export interface Encoded {
      readonly _tag: "StatusesUnnamed"
      readonly folder: StatusFolder.Encoded
    }
  }
  export type NothingRead = Extract<OkfFinding, { readonly _tag: "NothingRead" }>
  export namespace NothingRead {
    export interface Encoded {
      readonly _tag: "NothingRead"
    }
  }
  export type Undeclared = Extract<OkfFinding, { readonly _tag: "Undeclared" }>
  export namespace Undeclared {
    export interface Encoded {
      readonly _tag: "Undeclared"
      readonly folders: readonly [CorpusFolder.Encoded, ...ReadonlyArray<CorpusFolder.Encoded>]
    }
  }
  export type Held = Extract<OkfFinding, { readonly _tag: "Held" }>
  export namespace Held {
    export interface Encoded {
      readonly _tag: "Held"
      readonly folders: ReadonlyArray<FolderCount.Encoded>
      readonly reserved: number
    }
  }
  export type Encoded =
    | NoFrontmatter.Encoded
    | NoType.Encoded
    | ReservedFrontmatter.Encoded
    | ConceptKeyInIndex.Encoded
    | WrongVersion.Encoded
    | NotText.Encoded
    | NoSection.Encoded
    | LogDate.Encoded
    | LogOrder.Encoded
    | UnknownStatus.Encoded
    | StatusesUnnamed.Encoded
    | NothingRead.Encoded
    | Undeclared.Encoded
    | Held.Encoded
}

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/** Where a refusal's rule is written: the section of the format, and the law that holds it here. */
const cite = (section: string): string => `(OKF 0.3, ${section}; docs/laws.md)`

/** Names in a sentence: `a`, `a and b`, `a, b and c`. */
const said = (names: A.NonEmptyReadonlyArray<string>): string =>
  names.length === 1 ? A.headNonEmpty(names) : `${A.join(A.initNonEmpty(names), ", ")} and ${A.lastNonEmpty(names)}`

/** Names in a sentence as choices: `a`, `a or b`, `a, b or c`. */
const choices = (names: A.NonEmptyReadonlyArray<string>): string =>
  names.length === 1 ? A.headNonEmpty(names) : `${A.join(A.initNonEmpty(names), ", ")} or ${A.lastNonEmpty(names)}`

/** Why a document names no type, said. */
const typeFaultSaid: (fault: TypeFault) => string = TypeFault.match({
  Absent: () => "has no `type`",
  Empty: () => "has a `type` with nothing in it",
  NotText: () => "has a `type` that is not text"
})

/**
 * The line each finding prints: a refusal to standard error, the rest to standard output.
 *
 * @category rendering
 */
export const okfSentence: (finding: OkfFinding) => Line = OkfFinding.match({
  NoFrontmatter: ({ file }) =>
    fail(
      `${file}:1 has no frontmatter. Every document opens with a --- line, \`type: <its kind>\` and the rest of its\n` +
        `    frontmatter, and a --- line; only an index.md or a log.md may go without ${cite("§3.2, §4.1")}.`
    ),
  NoType: ({ file, line, fault }) =>
    fail(
      `${file}:${line} ${typeFaultSaid(fault)}. Every document's frontmatter names its kind in words,\n` +
        `    \`type: Note\` say, as its neighbours do ${cite("§4.1")}.`
    ),
  ReservedFrontmatter: ({ file, line, reserved }) =>
    fail(
      ReservedName.match({
        "index.md": () =>
          `${file}:${line} is an index.md below its bundle's root and has frontmatter, which only the root's index.md\n` +
          `    may have: take the block out, or move what it says into the body ${cite("§8")}.`,
        "log.md": () =>
          `${file}:${line} is a log.md and has frontmatter, which a log.md never has: take the block out ${cite("§9")}.`
      })(reserved)
    ),
  ConceptKeyInIndex: ({ file, line, key }) =>
    fail(
      `${file}:${line} gives the bundle's root index.md the key \`${key}\`, which OKF defines for a concept. Its\n` +
        `    frontmatter holds okf_version, title, description, license and keys of our own; take \`${key}\` out ${cite("§8.1")}.`
    ),
  WrongVersion: ({ file, line, written }) =>
    fail(
      `${file}:${line} declares okf_version ${written}; the bundles are held to OKF ${okfVersion}: write\n` +
        `    okf_version: "${okfVersion}", in quotes ${cite("§8.1, §12")}.`
    ),
  NotText: ({ file, line, key }) =>
    fail(`${file}:${line} gives the bundle's \`${key}\` a value that is not text: write it as words ${cite("§8.1")}.`),
  NoSection: ({ file }) =>
    fail(
      `${file} is an index.md with no heading: it lists what is beside it in sections, each under a heading\n` +
        `    (# A group, then * [Title](file.md) - what it is) ${cite("§8")}.`
    ),
  LogDate: ({ file, line, heading }) =>
    fail(
      `${file}:${line} heads a group of log.md with "${heading}", which is no date: each level-two heading is a\n` +
        `    day written YYYY-MM-DD ${cite("§9")}.`
    ),
  LogOrder: ({ file, line, date, previous }) =>
    fail(
      `${file}:${line} dates a group ${date}, after one dated ${previous}: a log.md has one group a day, the newest\n` +
        `    first ${cite("§9")}.`
    ),
  UnknownStatus: ({ file, line, folder, status, named }) =>
    fail(
      `${file}:${line} gives \`status\` ${status}, which ${folder}/README.md does not name: a document of ${folder}/\n` +
        `    is ${choices(named)} (docs/laws.md).`
    ),
  StatusesUnnamed: ({ folder }) =>
    fail(
      `${folder}/README.md does not say which statuses a document of ${folder}/ may have, and some give one: write them\n` +
        `    in backticks after \`status\`, as "\`status\` (\`active\`, \`done\` or \`dropped\`)" (docs/laws.md).`
    ),
  NothingRead: () =>
    fail(
      "no document of docs/, goals/, explorations/ or decisions/ was read, so nothing was held to OKF 0.3: run it\n" +
        "    in the repository, where git lists them."
    ),
  Undeclared: ({ folders }) =>
    out(
      `docs:check  note: ${said(A.map(folders, (folder) => `${folder}/`))} ${folders.length === 1 ? "has" : "have"} no index.md at the root declaring okf_version, which OKF 0.3 asks of each bundle (a SHOULD, §8.1); not refused`
    ),
  Held: ({ folders, reserved }) =>
    out(
      `docs:check OK  ${A.reduce(folders, 0, (sum, count) => sum + count.documents)} documents held to OKF ${okfVersion}: ${A.join(
        A.map(folders, ({ folder, documents }) => `${documents} in ${folder}/`),
        ", "
      )}; ${reserved} of them an index.md or a log.md, held to the format's rule for one`
    )
})

/** The reserved name a document's file has, if any. */
const reservedOf = (path: string): O.Option<ReservedName> =>
  O.flatMap(A.last(Str.split("/")(path)), (name) => S.decodeUnknownOption(ReservedName)(name))

/** Whether a document is its bundle's root `index.md`: `<folder>/index.md`. */
const isRootIndex = (document: Document): boolean => document.path === `${document.folder}/index.md`

/** Whether a value counts as given: OKF reads null and empty text as absent (§11.2). */
const isGiven = (value: unknown): boolean => !(P.isNullish(value) || (P.isString(value) && Str.isEmpty(value)))

/** A value YAML gave, said for a refusal: nothing for null or empty text, text in quotes, anything else with what it is. */
const valueSaid = (value: unknown): string =>
  !isGiven(value)
    ? "nothing"
    : P.isString(value)
      ? `"${value}"`
      : P.isNumber(value)
        ? `${value} (a number, not text in quotes)`
        : P.isBoolean(value)
          ? `${value} (true or false, not text)`
          : "that is not text"

/** A frontmatter key's line, the opening fence's when the reader gave it none. */
const lineOfKey = (input: { readonly keys: { readonly [key: string]: number }; readonly key: string }): number =>
  O.getOrElse(R.get(input.keys, input.key), () => 1)

/** The refusals of a document's `type`, when it is not reserved: no frontmatter, or a mapping that names no type. */
const typeFindings = (document: Document): ReadonlyArray<OkfFinding> => {
  const file = document.path
  return Frontmatter.match(document.frontmatter, {
    Absent: () => [OkfFinding.cases.NoFrontmatter.make({ file })],
    Mapping: ({ fields, keys }) =>
      O.isSome(document.type)
        ? []
        : [
            OkfFinding.cases.NoType.make({
              file,
              line: lineOfKey({ keys, key: "type" }),
              fault: O.match(R.get(fields, "type"), {
                onNone: (): TypeFault => "Absent",
                onSome: (given): TypeFault => (P.isString(given) || P.isNullish(given) ? "Empty" : "NotText")
              })
            })
          ],
    // A block that is no mapping is the corpus part's refusal, made before this part runs.
    NotMapping: () => [],
    Unparsed: () => []
  })
}

/** The refusals of a bundle's root `index.md`'s frontmatter: a concept's key, a version not ours, a value not text. */
const rootIndexFindings = (input: {
  readonly file: string
  readonly fields: { readonly [key: string]: unknown }
  readonly keys: { readonly [key: string]: number }
}): ReadonlyArray<OkfFinding> => {
  const { file, fields, keys } = input
  const conceptKeys = A.filterMap(R.keys(keys), (key) => S.decodeUnknownResult(ConceptKey)(key))
  const version = pipe(
    R.get(fields, "okf_version"),
    O.filter((given) => isGiven(given) && given !== okfVersion),
    O.map((given) =>
      OkfFinding.cases.WrongVersion.make({
        file,
        line: lineOfKey({ keys, key: "okf_version" }),
        written: valueSaid(given)
      })
    )
  )
  const texts = A.filterMap(BundleTextKey.literals, (key) =>
    O.exists(R.get(fields, key), (given) => isGiven(given) && !P.isString(given))
      ? Result.succeed(OkfFinding.cases.NotText.make({ file, line: lineOfKey({ keys, key }), key }))
      : Result.failVoid
  )
  return A.flatten([
    A.map(conceptKeys, (key) => OkfFinding.cases.ConceptKeyInIndex.make({ file, line: lineOfKey({ keys, key }), key })),
    O.toArray(version),
    texts
  ])
}

/**
 * The refusals of a `log.md`'s dates: each level-two heading a day, the newest first, each compared with the last day
 * before it, past any heading that is no day. Two groups of one day are refused too: the format groups the entries by
 * day (§9), which this check reads as one group a day.
 */
const logFindings = (document: Document): ReadonlyArray<OkfFinding> => {
  const file = document.path
  const dated = A.filter(document.headings, (heading) => heading.level === 2)
  const walked = A.reduce(
    dated,
    { refused: A.empty<OkfFinding>(), last: O.none<CalendarDay>() },
    ({ refused, last }, heading) =>
      O.match(S.decodeOption(CalendarDay)(heading.text), {
        onNone: () => ({
          refused: A.append(
            refused,
            OkfFinding.cases.LogDate.make({ file, line: heading.line, heading: heading.text })
          ),
          last
        }),
        onSome: (date) => ({
          refused: O.match(
            O.filter(last, (previous) => previous <= date),
            {
              onNone: () => refused,
              onSome: (previous) =>
                A.append(refused, OkfFinding.cases.LogOrder.make({ file, line: heading.line, date, previous }))
            }
          ),
          last: O.some(date)
        })
      })
  )
  return walked.refused
}

/** A reserved file's frontmatter refused: any block at all, in a file that may have none. */
const framed = (input: { readonly document: Document; readonly reserved: ReservedName }): ReadonlyArray<OkfFinding> =>
  Frontmatter.guards.Absent(input.document.frontmatter)
    ? []
    : [OkfFinding.cases.ReservedFrontmatter.make({ file: input.document.path, line: 1, reserved: input.reserved })]

/** The refusals of an `index.md`: a section under a heading, and frontmatter only at its bundle's root, as §8.1 says. */
const indexFindings = (document: Document): ReadonlyArray<OkfFinding> => {
  const file = document.path
  const sections = A.isReadonlyArrayEmpty(document.headings) ? [OkfFinding.cases.NoSection.make({ file })] : []
  if (!isRootIndex(document)) return A.appendAll(framed({ document, reserved: "index.md" }), sections)
  const frontmatter = Frontmatter.guards.Mapping(document.frontmatter)
    ? rootIndexFindings({ file, fields: document.frontmatter.fields, keys: document.frontmatter.keys })
    : []
  return A.appendAll(frontmatter, sections)
}

/** The refusals of one document, by the name of its file. */
const documentFindings = (document: Document): ReadonlyArray<OkfFinding> =>
  O.match(reservedOf(document.path), {
    onNone: () => typeFindings(document),
    onSome: ReservedName.match({
      "index.md": () => indexFindings(document),
      "log.md": () => A.appendAll(framed({ document, reserved: "log.md" }), logFindings(document))
    })
  })

/**
 * The statuses a README names: the words in backticks between `status` and the bracket that closes them, over as many
 * lines as they take.
 *
 * @category rules
 */
export const statusesNamed = (readme: string): ReadonlyArray<string> =>
  A.flatMap(A.fromNullishOr(/`status` \(([^)]*)\)/.exec(readme)?.[1]), (words) =>
    A.filterMap(A.fromIterable(Str.matchAll(/`([^`]+)`/g)(words)), (match) =>
      Result.fromNullishOr(match[1], () => match)
    )
  )

/**
 * The document's `status` and its line, when it is held: a document of a folder that names statuses, not reserved,
 * whose frontmatter has the key, even with no value, which no README names.
 */
const statusOf = (
  document: Document
): O.Option<{ readonly folder: StatusFolder; readonly line: number; readonly value: unknown }> => {
  const frontmatter = document.frontmatter
  if (O.isSome(reservedOf(document.path)) || !Frontmatter.guards.Mapping(frontmatter)) return O.none()
  return O.flatMap(S.decodeUnknownOption(StatusFolder)(document.folder), (folder) =>
    O.map(R.get(frontmatter.fields, "status"), (value) => ({
      folder,
      line: lineOfKey({ keys: frontmatter.keys, key: "status" }),
      value
    }))
  )
}

/**
 * The refusals of the statuses: each held document whose `status` its folder's README does not name, and each such
 * README that names none while a document of its folder gives one.
 */
const statusFindings = (input: {
  readonly documents: ReadonlyArray<Document>
  readonly named: HashMap.HashMap<StatusFolder, ReadonlyArray<string>>
}): ReadonlyArray<OkfFinding> => {
  const held = A.filterMap(input.documents, (document) =>
    Result.fromOption(
      O.map(statusOf(document), (status) => ({ ...status, file: document.path })),
      () => document
    )
  )
  const namedOf = (folder: StatusFolder): ReadonlyArray<string> =>
    O.getOrElse(HashMap.get(input.named, folder), A.empty<string>)
  const unknown = A.filterMap(held, ({ folder, line, value, file }) => {
    const named = namedOf(folder)
    return A.isReadonlyArrayNonEmpty(named) && !(P.isString(value) && A.contains(named, value))
      ? Result.succeed(OkfFinding.cases.UnknownStatus.make({ file, line, folder, status: valueSaid(value), named }))
      : Result.failVoid
  })
  const unnamed = A.filterMap(StatusFolder.literals, (folder) =>
    A.isReadonlyArrayEmpty(namedOf(folder)) && A.some(held, (status) => status.folder === folder)
      ? Result.succeed(OkfFinding.cases.StatusesUnnamed.make({ folder }))
      : Result.failVoid
  )
  return A.appendAll(unknown, unnamed)
}

/** Whether a bundle's root `index.md` declares a version. */
const declares = (document: Document): boolean =>
  Frontmatter.guards.Mapping(document.frontmatter) &&
  O.exists(R.get(document.frontmatter.fields, "okf_version"), isGiven)

/**
 * The corpus held to OKF 0.3: each refusal in the order of the documents' paths, then each status its folder's README
 * does not name and each README that names none, the note naming the bundles whose root declares no version, and when
 * nothing is refused, how many documents of each folder were held. `named` gives the statuses each folder's README
 * names; a folder it leaves out names none.
 *
 * @category rules
 */
export const okfFindings = (input: {
  readonly graph: DocumentGraph
  readonly named: HashMap.HashMap<StatusFolder, ReadonlyArray<string>>
}): ReadonlyArray<OkfFinding> => {
  const { graph, named } = input
  const documents = A.sort(
    graph.documents.pipe(HashMap.values, A.fromIterable),
    Order.mapInput(Order.String, (document: Document) => document.path)
  )
  if (A.isReadonlyArrayEmpty(documents)) return [OkfFinding.cases.NothingRead.make({})]
  const refused = A.appendAll(A.flatMap(documents, documentFindings), statusFindings({ documents, named }))
  const folders = A.filterMap(CorpusFolder.literals, (folder) => {
    const count = A.filter(documents, (document) => document.folder === folder).length
    return count === 0 ? Result.failVoid : Result.succeed(FolderCount.make({ folder, documents: count }))
  })
  const undeclared = A.filter(
    A.map(folders, ({ folder }) => folder),
    (folder) => !O.exists(HashMap.get(graph.documents, `${folder}/index.md`), declares)
  )
  const note = A.isReadonlyArrayNonEmpty(undeclared) ? [OkfFinding.cases.Undeclared.make({ folders: undeclared })] : []
  if (A.isReadonlyArrayNonEmpty(refused)) return A.appendAll(refused, note)
  const reserved = A.filter(documents, (document) => O.isSome(reservedOf(document.path))).length
  return A.append(note, OkfFinding.cases.Held.make({ folders, reserved }))
}

/**
 * Reads the corpus and holds it to OKF 0.3. The README of each folder whose statuses are held is read from the tree
 * when the graph holds it, since the graph keeps no document's text; one that cannot be read names no status.
 *
 * @category rules
 */
export const okfCheck = Effect.fn("Okf.check")(function* (): Effect.fn.Return<
  ReadonlyArray<OkfFinding>,
  RepoError,
  Corpus | Repo
> {
  const corpus = yield* Corpus
  const repo = yield* Repo
  const graph = yield* corpus.graph
  const readmes = yield* Effect.forEach(
    A.filter(StatusFolder.literals, (folder) => HashMap.has(graph.documents, `${folder}/README.md`)),
    (folder) =>
      Effect.map(
        repo.text(repo.join(repo.root, folder, "README.md")).pipe(Effect.orElseSucceed(() => "")),
        (text) => [folder, statusesNamed(text)] as const
      ),
    { concurrency: 2 }
  )
  return okfFindings({ graph, named: HashMap.fromIterable(readmes) })
})

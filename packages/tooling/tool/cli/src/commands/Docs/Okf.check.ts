/**
 * The part of `docs check` that holds the corpus to Open Knowledge Format 0.3: every document of the four folders the
 * `Corpus` service reads, the root `decisions/` among them, each folder a bundle, read once. It replaced the OKF
 * skill's Bash validator for 0.2, which is no longer run.
 *
 * **Details**
 *
 * What it holds is what OKF 0.3 calls a conformant bundle (§11.1), read strictly, and the rules the knowledge format
 * exploration decided beyond it, that the frontmatter is YAML, every document has a type, and every folder is a
 * declared bundle:
 *
 * - **Every document names its `type`.** OKF lets a file with no frontmatter or no `type` pass as "not a concept"
 *   (§3.2); here each is refused, with the file and the line. The frontmatter itself is a YAML mapping, fenced by lines
 *   that are exactly `---` (§4): the corpus part (`corpusCheck`) refuses a block that is not, before this part runs.
 * - **A reserved file is held to the format's rule for it** (§3.1, §8, §9), at any level: an `index.md` has a section
 *   under a heading, and no frontmatter unless it is its bundle's root, where it may hold `okf_version` (which is
 *   then "0.3", the version the bundles are held to), `title`, `description`, `license` and keys of our own, never a
 *   key OKF defines for a concept; a `log.md` has no frontmatter, and its dates, the level-two headings, are written
 *   `YYYY-MM-DD`, newest first.
 * - **Every folder the corpus reads is a declared bundle**: its root has an `index.md` whose frontmatter declares
 *   `okf_version`. The format asks it of each bundle (a SHOULD, §8.1); here a folder without one is refused.
 *
 * What OKF leaves to its readers is not refused here (§11.2): an unknown `type`, an unknown key, a `status` outside the
 * format's three, and a broken link. Our own rules hold them in their own parts: the corpus part refuses a link to
 * nothing, and the types part (`typesCheck`) holds each document to the schema of its type, its keys and their shapes
 * with it.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as DateTime from "effect/DateTime"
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

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { $I } from "../../internal/identity.ts"
import { namesSaid } from "../../internal/reportFormatting.ts"
import { CivilDay } from "../../internal/time.ts"
import type { Document, DocumentGraph } from "./Corpus.schema.ts"
import { CorpusFolder, FileLine, Frontmatter, RootPath } from "./Corpus.schema.ts"
import { Corpus } from "./Corpus.service.ts"

/**
 * The version of the format the bundles are held to, and the one a bundle's root `index.md` declares.
 *
 * @category constants
 */
export const okfVersion = "0.3"

/**
 * A file name OKF 0.3 reserves at every level of a bundle
 *
 * **Details**
 *
 * The file names OKF 0.3 reserves at every level of a bundle (§3.1): never a concept, each held to its own rule.
 *
 * @see {@link ReservedName.Encoded} for the `"index.md" | "log.md"` input
 * @category models
 */
// literal-case: the file names OKF reserves
export const ReservedName = LiteralKit(["index.md", "log.md"]).pipe(
  $I.annotate("ReservedName", { description: "A file name OKF 0.3 reserves at every level of a bundle" }),
  withStatics((schema) => ({
    decodeUnknownOption: S.decodeUnknownOption(schema)
  }))
)

export type ReservedName = typeof ReservedName.Type

export declare namespace ReservedName {
  /**
   * `ReservedName` encodes as `"index.md"` or `"log.md"`.
   *
   * @see {@link ReservedName} for the schema that checks the `"index.md" | "log.md"` input
   * @category models
   */
  export type Encoded = "index.md" | "log.md"
}

/**
 * A key OKF 0.3 defines for a concept and not for a bundle
 *
 * **Details**
 *
 * The keys OKF 0.3 defines for a concept and not for a bundle (§4.1, §5, §10): a bundle's root `index.md` may not carry
 * them, since its keys apply to the bundle (§8.1). `title` and `description` are the bundle's too.
 *
 * @see {@link ConceptKey.Encoded} for the input alternatives including `"type"` and `"resource"`
 * @category models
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
]).pipe(
  $I.annotate("ConceptKey", { description: "A key OKF 0.3 defines for a concept and not for a bundle" }),
  withStatics((schema) => ({
    decodeUnknownResult: S.decodeUnknownResult(schema)
  }))
)

export type ConceptKey = typeof ConceptKey.Type

export declare namespace ConceptKey {
  /**
   * The encoded form accepted by the `ConceptKey` schema.
   *
   * @see {@link ConceptKey} for the schema that distinguishes the cases including `"type"` and `"resource"`
   * @category models
   */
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
 * A key of a bundle's root index.md whose value is text
 *
 * **Details**
 *
 * The keys of a bundle's root `index.md` that hold text when they are given (§8.1); `okf_version` is held apart.
 *
 * @see {@link BundleTextKey.Encoded} for the input alternatives including `"title"` and `"description"`
 * @category models
 */
// literal-case: OKF's keys of a bundle's index
export const BundleTextKey = LiteralKit(["title", "description", "license"]).pipe(
  $I.annotate("BundleTextKey", { description: "A key of a bundle's root index.md whose value is text" })
)

export type BundleTextKey = typeof BundleTextKey.Type

export declare namespace BundleTextKey {
  /**
   * `BundleTextKey` encodes as `"title"`, `"description"`, or `"license"`.
   *
   * @see {@link BundleTextKey} for the schema that distinguishes the cases including `"title"` and `"description"`
   * @category models
   */
  export type Encoded = "title" | "description" | "license"
}

/**
 * Why a document's frontmatter names no type
 *
 * **Details**
 *
 * Why a document names no `type`: its frontmatter has no `type` key, one that is empty or null, or one that is not
 * text.
 *
 * @see {@link TypeFault.Encoded} for the input alternatives including `"Absent"` and `"Empty"`
 * @category models
 */
export const TypeFault = LiteralKit(["Absent", "Empty", "NotText"]).pipe(
  $I.annotate("TypeFault", { description: "Why a document's frontmatter names no type" }),
  withStatics((schema) => ({
    /** Why a document names no type, said. */
    typeFaultSaid: schema.match({
      Absent: () => "has no `type`",
      Empty: () => "has a `type` with nothing in it",
      NotText: () => "has a `type` that is not text"
    })
  }))
)

export type TypeFault = typeof TypeFault.Type

export declare namespace TypeFault {
  /**
   * The encoded value of `TypeFault`, written out.
   *
   * @see {@link TypeFault} for the schema that distinguishes the cases including `"Absent"` and `"Empty"`
   * @category models
   */
  export type Encoded = "Absent" | "Empty" | "NotText"
}

const fileKey = RootPath.pipe(S.annotateKey({ description: "The document, from the repository's root" }))
const lineKey = FileLine.pipe(S.annotateKey({ description: "The line, counted from 1 at the top of the file" }))
const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))

/**
 * How many documents of one folder were held
 *
 * @see {@link FolderCount.Encoded} for the `folder` and `documents` fields
 * @category models
 */
export class FolderCount extends S.Opaque<FolderCount, { readonly brand: unique symbol }>()(
  S.Struct({
    folder: CorpusFolder.pipe(S.annotateKey({ description: "The folder, a bundle" })),
    documents: countKey("How many of its documents were held")
  }).pipe($I.annotate("FolderCount", { description: "How many documents of one folder were held" }))
) {}

export declare namespace FolderCount {
  /**
   * The encoded value of `FolderCount`, written out.
   *
   * @see {@link FolderCount} for the schema that checks the `folder` and `documents` fields
   * @category models
   */
  export interface Encoded {
    readonly folder: CorpusFolder.Encoded
    readonly documents: number
  }
}

/**
 * A document refused against OKF 0.3 with its file and line, the bundles that declare no version, or all held
 *
 * **Details**
 *
 * What `docs check` finds against OKF 0.3: each refusal with its file and line, the bundles whose root declares no
 * version, or that the corpus holds.
 *
 * @see {@link OkfFinding.Encoded} for the input alternatives including `NoFrontmatter.Encoded` and `NoType.Encoded`
 * @category models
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
    date: CivilDay.pipe(S.annotateKey({ description: "The date on this line" })),
    previous: CivilDay.pipe(S.annotateKey({ description: "The date of the heading before it" }))
  },
  NothingRead: {},
  NoRootIndex: {
    folders: S.NonEmptyArray(CorpusFolder).pipe(
      S.annotateKey({ description: "The bundles whose root has no index.md declaring okf_version" })
    )
  },
  Held: {
    folders: S.Array(FolderCount).pipe(S.annotateKey({ description: "How many documents of each folder were held" })),
    reserved: countKey("How many of them are an index.md or a log.md")
  }
}).pipe(
  $I.annotate("OkfFinding", {
    description:
      "A document refused against OKF 0.3 with its file and line, the bundles that declare no version, or all held"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints: a refusal to standard error, the rest to standard output.
     *
     * @category rendering
     */
    okfSentence: schema.match({
      NoFrontmatter: ({ file }) =>
        fail(
          `${file}:1 has no frontmatter. Every document opens with a --- line, \`type: <its kind>\` and the rest of its\n` +
            `    frontmatter, and a --- line; only an index.md or a log.md may go without ${cite("§3.2, §4.1")}.`
        ),
      NoType: ({ file, line, fault }) =>
        fail(
          `${file}:${line} ${TypeFault.typeFaultSaid(fault)}. Every document's frontmatter names its kind in words,\n` +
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
        fail(
          `${file}:${line} gives the bundle's \`${key}\` a value that is not text: write it as words ${cite("§8.1")}.`
        ),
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
          `${file}:${line} dates a group ${DateTime.formatIsoDateUtc(date)}, after one dated ${DateTime.formatIsoDateUtc(previous)}: a log.md has one group a day, the newest\n` +
            `    first ${cite("§9")}.`
        ),
      NothingRead: () =>
        fail(
          "no document of docs/, goals/, explorations/ or decisions/ was read, so nothing was held to OKF 0.3: run it\n" +
            "    in the repository, where git lists them."
        ),
      NoRootIndex: ({ folders }) =>
        fail(
          `${namesSaid(A.map(folders, (folder) => `${folder}/`))} ${folders.length === 1 ? "has" : "have"} no index.md at the root declaring okf_version: each folder of\n` +
            `    the corpus is a bundle whose root index.md says \`okf_version: "${okfVersion}"\`, a heading and a link to what the\n` +
            `    folder holds, and lists no packet ${cite("§8.1")}.`
        ),
      Held: ({ folders, reserved }) =>
        out(
          `docs:check OK  ${A.reduce(folders, 0, (sum, count) => sum + count.documents)} documents held to OKF ${okfVersion}: ${A.join(
            A.map(folders, ({ folder, documents }) => `${documents} in ${folder}/`),
            ", "
          )}; ${reserved} of them an index.md or a log.md, held to the format's rule for one`
        )
    })
  }))
)

export type OkfFinding = typeof OkfFinding.Type

export declare namespace OkfFinding {
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NoFrontmatter"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type NoFrontmatter = Extract<OkfFinding, { readonly _tag: "NoFrontmatter" }>
  /**
   * The wire representation of the `NoFrontmatter` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoFrontmatter {
    /**
     * The `NoFrontmatter` case of `OkfFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoFrontmatter"
      readonly file: string
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NoType"`.
   *
   * @category models
   */
  export type NoType = Extract<OkfFinding, { readonly _tag: "NoType" }>
  /**
   * The wire representation of the `NoType` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoType {
    /**
     * The `NoType` case of `OkfFinding` in its serialized form, with `file`, `line`, `fault`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoType"
      readonly file: string
      readonly line: number
      readonly fault: TypeFault.Encoded
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"ReservedFrontmatter"`.
   *
   * @category models
   */
  export type ReservedFrontmatter = Extract<OkfFinding, { readonly _tag: "ReservedFrontmatter" }>
  /**
   * The wire representation of the `ReservedFrontmatter` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ReservedFrontmatter {
    /**
     * The `ReservedFrontmatter` case of `OkfFinding` in its serialized form, with `file`, `line`, `reserved`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ReservedFrontmatter"
      readonly file: string
      readonly line: number
      readonly reserved: ReservedName.Encoded
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"ConceptKeyInIndex"`.
   *
   * @category models
   */
  export type ConceptKeyInIndex = Extract<OkfFinding, { readonly _tag: "ConceptKeyInIndex" }>
  /**
   * The wire representation of the `ConceptKeyInIndex` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace ConceptKeyInIndex {
    /**
     * The `ConceptKeyInIndex` case of `OkfFinding` in its serialized form, with `file`, `line`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "ConceptKeyInIndex"
      readonly file: string
      readonly line: number
      readonly key: ConceptKey.Encoded
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"WrongVersion"`.
   *
   * @category models
   */
  export type WrongVersion = Extract<OkfFinding, { readonly _tag: "WrongVersion" }>
  /**
   * The wire representation of the `WrongVersion` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace WrongVersion {
    /**
     * The `WrongVersion` case of `OkfFinding` in its serialized form, with `file`, `line`, `written`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "WrongVersion"
      readonly file: string
      readonly line: number
      readonly written: string
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NotText"`.
   *
   * @category models
   */
  export type NotText = Extract<OkfFinding, { readonly _tag: "NotText" }>
  /**
   * The wire representation of the `NotText` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NotText {
    /**
     * The `NotText` case of `OkfFinding` in its serialized form, with `file`, `line`, `key`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NotText"
      readonly file: string
      readonly line: number
      readonly key: BundleTextKey.Encoded
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NoSection"`. Read the decoded payload from `file`.
   *
   * @category models
   */
  export type NoSection = Extract<OkfFinding, { readonly _tag: "NoSection" }>
  /**
   * The wire representation of the `NoSection` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoSection {
    /**
     * The `NoSection` case of `OkfFinding` in its serialized form, with `file`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoSection"
      readonly file: string
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"LogDate"`.
   *
   * @category models
   */
  export type LogDate = Extract<OkfFinding, { readonly _tag: "LogDate" }>
  /**
   * The wire representation of the `LogDate` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LogDate {
    /**
     * The `LogDate` case of `OkfFinding` in its serialized form, with `file`, `line`, `heading`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LogDate"
      readonly file: string
      readonly line: number
      readonly heading: string
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"LogOrder"`.
   *
   * @category models
   */
  export type LogOrder = Extract<OkfFinding, { readonly _tag: "LogOrder" }>
  /**
   * The wire representation of the `LogOrder` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace LogOrder {
    /**
     * The `LogOrder` case of `OkfFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "LogOrder"
      readonly file: string
      readonly line: number
      readonly date: string
      readonly previous: string
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NothingRead"`.
   *
   * @category models
   */
  export type NothingRead = Extract<OkfFinding, { readonly _tag: "NothingRead" }>
  /**
   * The wire representation of the `NothingRead` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NothingRead {
    /**
     * The `NothingRead` case of `OkfFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NothingRead"
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"NoRootIndex"`. Read the decoded payload from `folders`.
   *
   * @category models
   */
  export type NoRootIndex = Extract<OkfFinding, { readonly _tag: "NoRootIndex" }>
  /**
   * The wire representation of the `NoRootIndex` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace NoRootIndex {
    /**
     * The `NoRootIndex` case of `OkfFinding` in its serialized form, with `folders`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "NoRootIndex"
      readonly folders: readonly [CorpusFolder.Encoded, ...ReadonlyArray<CorpusFolder.Encoded>]
    }
  }
  /**
   * Narrows `OkfFinding` to records whose `_tag` is `"Held"`.
   *
   * @category models
   */
  export type Held = Extract<OkfFinding, { readonly _tag: "Held" }>
  /**
   * The wire representation of the `Held` case of `OkfFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Held {
    /**
     * The `Held` case of `OkfFinding` in its serialized form, with `folders`, `reserved`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Held"
      readonly folders: ReadonlyArray<FolderCount.Encoded>
      readonly reserved: number
    }
  }
  /**
   * The encoded form accepted by the `OkfFinding` schema.
   *
   * @see {@link OkfFinding} for the schema that distinguishes the cases including `NoFrontmatter.Encoded` and `NoType.Encoded`
   * @category models
   */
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
    | NothingRead.Encoded
    | NoRootIndex.Encoded
    | Held.Encoded
}

const fail = (text: string): Line => err(`docs:check FAIL  ${text}`)

/** Where a refusal's rule is written: the section of the format, and the law that holds it here. */
const cite = (section: string): string => `(OKF 0.3, ${section}; docs/laws.md)`

/** The reserved name a document's file has, if any. */
const reservedOf = (path: string): O.Option<ReservedName> =>
  O.flatMap(A.last(Str.split("/")(path)), (name) => ReservedName.decodeUnknownOption(name))

/** Whether the document is the index immediately inside its bundle root. */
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
const lineOfKey = (input: { readonly keys: R.ReadonlyRecord<string, number>; readonly key: string }): number =>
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
  readonly fields: R.ReadonlyRecord<string, unknown>
  readonly keys: R.ReadonlyRecord<string, number>
}): ReadonlyArray<OkfFinding> => {
  const { file, fields, keys } = input
  const conceptKeys = A.filterMap(R.keys(keys), (key) => ConceptKey.decodeUnknownResult(key))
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
  const [, refused] = A.mapAccum(
    dated,
    O.none<CivilDay>(),
    (last, heading): readonly [O.Option<CivilDay>, O.Option<OkfFinding>] =>
      O.match(CivilDay.decodeOption(heading.text), {
        onNone: () => [
          last,
          O.some(OkfFinding.cases.LogDate.make({ file, line: heading.line, heading: heading.text }))
        ],
        onSome: (date) => [
          O.some(date),
          last.pipe(
            O.filter((previous) => DateTime.isLessThanOrEqualTo(previous, date)),
            O.map((previous) => OkfFinding.cases.LogOrder.make({ file, line: heading.line, date, previous }))
          )
        ]
      })
  )
  return A.getSomes(refused)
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

/** Whether a bundle's root `index.md` declares a version. */
const declares = (document: Document): boolean =>
  Frontmatter.guards.Mapping(document.frontmatter) &&
  O.exists(R.get(document.frontmatter.fields, "okf_version"), isGiven)

/**
 * The corpus held to OKF 0.3: each refusal in the order of the documents' paths, then the bundles whose root declares
 * no version, and when nothing is refused, how many documents of each folder were held.
 *
 * @category getters
 */
export const okfFindings = (graph: DocumentGraph): ReadonlyArray<OkfFinding> => {
  const documents = A.sort(
    graph.documents.pipe(HashMap.values, A.fromIterable),
    Order.mapInput(Order.String, (document: Document) => document.path)
  )
  const byDocument = A.isReadonlyArrayEmpty(documents)
    ? [OkfFinding.cases.NothingRead.make({})]
    : A.flatMap(documents, documentFindings)
  const folders = A.filterMap(CorpusFolder.literals, (folder) => {
    const count = A.filter(documents, (document) => document.folder === folder).length
    return count === 0 ? Result.failVoid : Result.succeed(FolderCount.make({ folder, documents: count }))
  })
  const undeclared = A.filter(
    CorpusFolder.literals,
    (folder) => !graph.documents.pipe(HashMap.get(`${folder}/index.md`), O.exists(declares))
  )
  const refused = A.isReadonlyArrayNonEmpty(undeclared)
    ? A.append(byDocument, OkfFinding.cases.NoRootIndex.make({ folders: undeclared }))
    : byDocument
  if (A.isReadonlyArrayNonEmpty(refused)) return refused
  const reserved = A.filter(documents, (document) => O.isSome(reservedOf(document.path))).length
  return [OkfFinding.cases.Held.make({ folders, reserved })]
}

/**
 * Reads the corpus and holds it to OKF 0.3.
 *
 * @category programs
 */
export const okfCheck = Effect.fn("Okf.check")(function* (): Effect.fn.Return<
  ReadonlyArray<OkfFinding>,
  RepoError,
  Corpus
> {
  const corpus = yield* Corpus
  const graph = yield* corpus.graph
  return okfFindings(graph)
})

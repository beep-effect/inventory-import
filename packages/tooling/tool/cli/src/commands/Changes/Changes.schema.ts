/**
 * Describes the commits of a log and the class of each path a commit changed, for the change-class census.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import { readerOf } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"

/**
 * The kind of change a commit made, the value of its `Change-Class` trailer
 *
 * **Details**
 *
 * The fifteen classes Benjamin chose on 2026-12-05 (explorations/change-taxonomy, research 04 and the decision
 * "fifteen change classes"), each mapped there to the checks a change of it needs. Every class but `doc-comment` is
 * derived from a changed path's `PathClass`; `doc-comment` (a doc block in source, every changed line a comment) is the
 * one an author adds, since a path cannot show it.
 *
 * @category models
 */
export const ChangeClass = LiteralKit([
  "decision",
  "packet",
  "guidance",
  "docs",
  "doc-comment",
  "schema",
  "ui",
  "logic",
  "test",
  "migration",
  "tooling",
  "generated",
  "build",
  "scratch",
  "other"
]).pipe(
  $I.annotate("ChangeClass", {
    description: "The kind of change a commit made, the value of its `Change-Class` trailer"
  })
)

export type ChangeClass = typeof ChangeClass.Type

export declare namespace ChangeClass {
  /**
   * `ChangeClass` encodes as one of its fifteen names.
   *
   * @category models
   */
  export type Encoded =
    | "decision"
    | "packet"
    | "guidance"
    | "docs"
    | "doc-comment"
    | "schema"
    | "ui"
    | "logic"
    | "test"
    | "migration"
    | "tooling"
    | "generated"
    | "build"
    | "scratch"
    | "other"
}

/**
 * The class of a changed path: what kind of file it is to a check that has to run for it
 *
 * **Details**
 *
 * The class of one path a commit changed, read from the path alone (explorations/change-taxonomy, research 04): a
 * decision, the rest of a packet, an agent's guidance, a generated file, other documentation, the scratchpad, a CI
 * workflow, a dependency, a configuration file, a migration, a test, a screen, a schema, the repository's tooling,
 * other source, or anything else. The first that fits is the one: a test of a screen is a test.
 *
 * @category models
 */
export const PathClass = LiteralKit([
  "Decision",
  "Packet",
  "Agent",
  "Generated",
  "Docs",
  "Scratch",
  "Ci",
  "Dependency",
  "Config",
  "Migration",
  "Test",
  "Ui",
  "Schema",
  "Tooling",
  "Source",
  "Other"
]).pipe(
  $I.annotate("PathClass", {
    description: "The class of a changed path: what kind of file it is to a check that has to run for it"
  }),
  withStatics((schema) => ({
    /**
     * Whether a check of code has to run for a path of the class: false for documents, guidance and the scratchpad.
     *
     * @category predicates
     */
    isCode: schema.match({
      Decision: () => false,
      Packet: () => false,
      Agent: () => false,
      Generated: () => true,
      Docs: () => false,
      Scratch: () => false,
      Ci: () => true,
      Dependency: () => true,
      Config: () => true,
      Migration: () => true,
      Test: () => true,
      Ui: () => true,
      Schema: () => true,
      Tooling: () => true,
      Source: () => true,
      Other: () => true
    }),
    /**
     * The change class a path of the class gives a commit: a dependency, configuration and a CI workflow are all
     * `build`, other source is `logic`, an agent's guidance is `guidance`.
     *
     * @category getters
     */
    changeClass: schema.match({
      Decision: (): ChangeClass => "decision",
      Packet: (): ChangeClass => "packet",
      Agent: (): ChangeClass => "guidance",
      Generated: (): ChangeClass => "generated",
      Docs: (): ChangeClass => "docs",
      Scratch: (): ChangeClass => "scratch",
      Ci: (): ChangeClass => "build",
      Dependency: (): ChangeClass => "build",
      Config: (): ChangeClass => "build",
      Migration: (): ChangeClass => "migration",
      Test: (): ChangeClass => "test",
      Ui: (): ChangeClass => "ui",
      Schema: (): ChangeClass => "schema",
      Tooling: (): ChangeClass => "tooling",
      Source: (): ChangeClass => "logic",
      Other: (): ChangeClass => "other"
    })
  }))
)

export type PathClass = typeof PathClass.Type

export declare namespace PathClass {
  /**
   * `PathClass` encodes as one of its sixteen names.
   *
   * @category models
   */
  export type Encoded =
    | "Decision"
    | "Packet"
    | "Agent"
    | "Generated"
    | "Docs"
    | "Scratch"
    | "Ci"
    | "Dependency"
    | "Config"
    | "Migration"
    | "Test"
    | "Ui"
    | "Schema"
    | "Tooling"
    | "Source"
    | "Other"
}

/**
 * A commit of a log: the commit, its day, its subject and the paths it changed
 *
 * **Details**
 *
 * One record of a log written `--format=%x1e%H%x09%cs%x09%s --name-only`: the commit, the day it was committed as
 * `YYYY-MM-DD`, its subject, and each path it changed, none for a commit that changed no file.
 *
 * @category models
 */
export class LoggedCommit extends S.Class<LoggedCommit, { readonly brand: unique symbol }>($I.id("LoggedCommit"))(
  {
    commit: S.String.pipe(S.annotateKey({ description: "The commit" })),
    day: S.String.pipe(S.annotateKey({ description: "The day it was committed, as YYYY-MM-DD" })),
    subject: S.String.pipe(S.annotateKey({ description: "Its subject, the first line of its message" })),
    paths: S.Array(S.String).pipe(S.annotateKey({ description: "Each path it changed, from the repository's root" }))
  },
  { description: "A commit of a log: the commit, its day, its subject and the paths it changed" }
) {}

export declare namespace LoggedCommit {
  /**
   * The encoded form accepted by the `LoggedCommit` schema, with `commit`, `day`, `subject`, `paths`.
   *
   * @category models
   */
  export interface Encoded {
    readonly commit: string
    readonly day: string
    readonly subject: string
    readonly paths: ReadonlyArray<string>
  }
}

/** The record separator the log is written with, before each commit's header line. */
const separator = "\u001e"

/** One record of the log: its header line, split at tabs, then the paths on the lines after it. */
const commitOf = (record: string): O.Option<LoggedCommit.Encoded> => {
  const lines = A.filter(Str.split("\n")(record), Str.isNonEmpty)
  return O.flatMap(A.head(lines), (header) => {
    const [commit = "", day = "", ...rest] = Str.split("\t")(header)
    return Str.isEmpty(commit)
      ? O.none()
      : O.some({ commit, day, subject: A.join(rest, "\t"), paths: A.drop(lines, 1) })
  })
}

/**
 * The commits of a log, each with the paths it changed
 *
 * **Details**
 *
 * The commits of a log written `--format=%x1e%H%x09%cs%x09%s --name-only`, cut at the record separator; encoded,
 * each as its record.
 *
 * @category models
 */
export const LoggedCommits = S.String.pipe(
  S.decodeTo(S.Array(LoggedCommit), {
    decode: SchemaGetter.transform((text: string) => A.getSomes(A.map(Str.split(separator)(text), commitOf))),
    encode: SchemaGetter.transform((commits: ReadonlyArray<LoggedCommit.Encoded>) =>
      A.join(
        A.map(
          commits,
          ({ commit, day, subject, paths }) =>
            `${separator}${commit}\t${day}\t${subject}\n\n${A.join(
              A.map(paths, (path) => `${path}\n`),
              ""
            )}`
        ),
        ""
      )
    )
  }),
  $I.annotate("LoggedCommits", { description: "The commits of a log, each with the paths it changed" })
)

export type LoggedCommits = typeof LoggedCommits.Type

export declare namespace LoggedCommits {
  /**
   * The encoded value of `LoggedCommits`, written out.
   *
   * @category models
   */
  export type Encoded = string
}

/**
 * Reads a `--format=%x1e%H%x09%cs%x09%s --name-only` log through `LoggedCommits`.
 *
 * @category converting
 */
export const readLoggedCommits = readerOf({ codec: LoggedCommits, name: "LoggedCommits" })

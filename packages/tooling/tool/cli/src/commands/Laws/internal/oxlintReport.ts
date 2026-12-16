/**
 * oxlint's JSON report, read once for every law that asks oxlint a question (`fast-refresh`, `promises`,
 * `deprecated-apis`): what it found and how many files it read, with each finding's file as a path from the
 * repository's root.
 *
 * **Details**
 *
 * oxlint does not always write that path the same way. Run from the root with paths from the root, it writes each
 * finding's `filename` as it was handed; with `TERMINAL_EMULATOR` set (a JetBrains terminal sets
 * `JetBrains-JediTerm`) it writes a `file://` address of the whole path, so that the terminal can make a link of it
 * (seen with oxlint 1.93.0 and 1.95.0). A law that compares the name with a ledger's, or prints it, then matched nothing and
 * said of every listed file that it was clean. The schema here gives the path from the root whatever the report
 * holds: a `file://` address, an absolute path or a path from the root. It does not rest on the variable's name,
 * since another terminal may ask for the same under another one.
 *
 * @packageDocumentation
 */

import { flow, identity } from "effect/Function"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

const addressStart = "file://"

/** A `file://` address as the path it names, with its escapes read; anything else as it is. */
const pathOf = (name: string): string =>
  Str.startsWith(addressStart)(name)
    ? O.getOrElse(O.liftThrowable(decodeURIComponent)(Str.slice(Str.length(addressStart))(name)), () =>
        Str.slice(Str.length(addressStart))(name)
      )
    : name

/**
 * A file oxlint names, as a path from `root`: a `file://` address or an absolute path under the root loses the root,
 * and a path that is already from the root, or lies outside it, is kept.
 *
 * **Example** (Decoding a file URL relative to the repository)
 *
 * ```ts
 * import { fromRoot } from "./oxlintReport.ts"
 *
 * fromRoot("/repo")("file:///repo/packages/a%20b/x.ts") // => "packages/a b/x.ts"
 * fromRoot("/repo")("packages/x.ts") // => "packages/x.ts"
 * ```
 *
 * @category converting
 */
export const fromRoot = (root: string): ((name: string) => string) =>
  flow(pathOf, (path) => (Str.startsWith(`${root}/`)(path) ? Str.slice(Str.length(root) + 1)(path) : path))

/**
 * oxlint's report in its JSON format, as text, for a repository at `root` (absolute).
 *
 * @category converting
 */
export const oxlintReport = (root: string) =>
  S.fromJsonString(
    S.Struct({
      diagnostics: S.Struct({
        message: S.String.pipe(S.annotateKey({ description: "The finding in words" })),
        code: S.String.pipe(
          S.annotateKey({ description: "The rule, when the finding is a rule's" }),
          S.OptionFromOptionalKey
        ),
        filename: S.String.pipe(
          S.decodeTo(S.String, SchemaTransformation.transform({ decode: fromRoot(root), encode: identity })),
          S.annotateKey({ description: "The file, from the root, however oxlint wrote it" })
        ),
        labels: S.Struct({
          span: S.Struct({
            line: S.Int.pipe(S.annotateKey({ description: "The line, from 1" })),
            column: S.Int.pipe(S.annotateKey({ description: "The column, from 1" }))
          }).pipe(S.annotateKey({ description: "Where it starts" }))
        }).pipe(S.Array, S.annotateKey({ description: "The places it names: none for a finding on a whole file" }))
      }).pipe(S.Array, S.annotateKey({ description: "Every finding" })),
      number_of_files: S.Int.pipe(S.annotateKey({ description: "How many files were read" }))
    }).annotate({ description: "oxlint's report in its JSON format" })
  )

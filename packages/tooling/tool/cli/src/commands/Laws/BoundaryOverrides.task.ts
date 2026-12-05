/**
 * Writes each workspace's generated Oxlint restriction from the boundaries law's own table, so the editor underlines a
 * forbidden named import while the law stays the one authority (goals/architectural-boundaries).
 *
 * **Details**
 *
 * The generated file holds `no-restricted-imports` with the patterns the workspace already inherits and one group of
 * the workspaces it may never use. Oxlint replaces a rule's options from a later `extends` rather than adding to them,
 * so the inherited patterns are written out again: leaving them out would switch off what the shared profiles forbid.
 * The workspace's `.oxlintrc.json` extends the generated file last, and one that only extends it is made where a
 * workspace has none, but in a vendored workspace, whose lint a config would turn on.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as SchemaGetter from "effect/SchemaGetter"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { err, out } from "../../Report.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { forbiddenNames } from "./Boundaries.check.ts"

/**
 * The generated file's name, beside the workspace's own config.
 *
 * @category constants
 */
export const overrideFile = ".oxlintrc.boundaries.json"

/** The workspace's own Oxlint config, which extends the generated file. */
const configFile = ".oxlintrc.json"

/** The generated file as the workspace's config names it in `extends`. */
const overrideEntry = `./${overrideFile}`

/** The one rule the generated file sets. */
const ruleName = "no-restricted-imports"

/**
 * The parts of an Oxlint config the write mode reads: what it extends and its rules.
 *
 * @category models
 */
class OxlintConfig extends S.Class<OxlintConfig, { readonly brand: unique symbol }>($I.id("OxlintConfig"))(
  {
    extends: S.Array(S.String).pipe(
      S.annotateKey({ description: "The configs it extends, each a path from its own folder" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    rules: S.Record(S.String, S.Unknown).pipe(
      S.annotateKey({ description: "Its own rules, by name" }),
      S.withDecodingDefaultTypeKey(Effect.succeed({}))
    )
  },
  { description: "The configs an Oxlint config extends and the rules it sets itself" }
) {}

declare namespace OxlintConfig {
  /** `OxlintConfig` as the file writes it. */
  export interface Encoded {
    readonly extends?: ReadonlyArray<string>
    readonly rules?: { readonly [name: string]: unknown }
  }
}

/**
 * The options of `no-restricted-imports` a config gives: its patterns and its paths, each kept as written.
 *
 * @category models
 */
class Restriction extends S.Class<Restriction, { readonly brand: unique symbol }>($I.id("Restriction"))(
  {
    patterns: S.Array(S.Unknown).pipe(
      S.annotateKey({ description: "Its pattern entries, each as the config writes it" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    ),
    paths: S.Array(S.Unknown).pipe(
      S.annotateKey({ description: "Its path entries, each as the config writes it" }),
      S.withDecodingDefaultTypeKey(Effect.succeed([]))
    )
  },
  { description: "The patterns and paths a no-restricted-imports rule forbids" }
) {}

declare namespace Restriction {
  /** `Restriction` as the file writes it. */
  export interface Encoded {
    readonly patterns?: ReadonlyArray<unknown>
    readonly paths?: ReadonlyArray<unknown>
  }
}

/** The rule as a config sets it: a level, then its options. */
const RuleEntry = S.Tuple([S.Unknown, Restriction])

/** JSON text written two spaces deep, which the formatter then settles. */
const JsonText = S.String.pipe(
  S.decodeTo(S.Unknown, { decode: SchemaGetter.parseJson(), encode: SchemaGetter.stringifyJson({ space: 2 }) })
)

/**
 * What the formatter does to the files written: the root's own in the command, nothing in a test's tree.
 *
 * @category models
 */
export type FormatWritten = (files: ReadonlyArray<string>) => Effect.Effect<unknown, RepoError, Repo>

/**
 * The generated config of one workspace: the inherited patterns, then the group of the workspaces it may never use.
 *
 * @category constructors
 */
export const overrideOf = ({
  name,
  forbidden,
  inherited
}: {
  readonly name: string
  readonly forbidden: ReadonlyArray<string>
  readonly inherited: Restriction
}): unknown => ({
  rules: {
    [ruleName]: [
      "error",
      {
        ...(A.isReadonlyArrayEmpty(inherited.paths) ? {} : { paths: inherited.paths }),
        patterns: A.append(inherited.patterns, {
          group: A.flatMap(forbidden, (other) => [other, `${other}/*`]),
          message: `${name} may never use this workspace: its family and layer forbid it (bun run beep laws boundaries).`
        })
      }
    ]
  }
})

/**
 * The restriction a config sets or inherits: its own rule, else the last of what it extends that sets one, read
 * through each extended file in turn. The generated file itself is never read back as inherited.
 */
const inheritedFrom = Effect.fnUntraced(function* (
  config: string
): Effect.fn.Return<O.Option<Restriction>, RepoError, Repo> {
  const repo = yield* Repo
  const present = yield* repo.exists(config)
  if (!present) return O.none()
  const text = yield* repo.text(config)
  const read = yield* decodeJsonc(OxlintConfig)(config, text)
  const own = O.flatMap(O.fromUndefinedOr(read.rules[ruleName]), S.decodeUnknownOption(RuleEntry))
  if (O.isSome(own)) return O.some(own.value[1])
  const extended = A.filter(read.extends, (entry) => !Str.endsWith(overrideFile)(entry))
  return yield* Effect.reduce(
    A.reverse(extended),
    () => O.none<Restriction>(),
    (found, entry): Effect.Effect<O.Option<Restriction>, RepoError, Repo> =>
      O.isSome(found) ? Effect.succeed(found) : inheritedFrom(repo.resolve(repo.dirname(config), entry))
  )
})

/** A config's text with the generated file added last to its `extends`, or an `extends` begun with it. */
const extendingText = (text: string): string =>
  O.match(Str.indexOf('"extends"')(text), {
    onNone: () => Str.replace(/\{/, `{\n  "extends": ["${overrideEntry}"],`)(text),
    onSome: (at) => {
      const close = O.getOrElse(Str.indexOf(text, "]", at), () => Str.length(text))
      const before = Str.trimEnd(Str.slice(0, close)(text))
      const separator = Str.endsWith("[")(before) ? "" : ", "
      return `${before}${separator}"${overrideEntry}"${Str.slice(close)(text)}`
    }
  })

/**
 * Writes the generated restriction of each workspace in `folders` (every workspace with a name when none is given),
 * and makes its config extend it; formats what it wrote. Each line says what was written or why nothing was.
 *
 * @category programs
 */
export const writeOverrides = Effect.fn("BoundaryOverrides.writeOverrides")(function* ({
  folders,
  format
}: {
  readonly folders: ReadonlyArray<string>
  readonly format: FormatWritten
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const repo = yield* Repo
  const workspaces = yield* repo.workspaces
  const wanted = A.map(folders, (folder) => repo.resolve(repo.cwd, folder))
  const chosen = A.filter(
    workspaces,
    (workspace) =>
      O.isSome(workspace.manifest.name) && (A.isReadonlyArrayEmpty(wanted) || A.contains(wanted, workspace.dir))
  )
  const lines = yield* Effect.forEach(
    chosen,
    Effect.fnUntraced(function* (workspace): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
      const name = O.getOrElse(workspace.manifest.name, () => workspace.dir)
      const where = repo.relative(workspace.dir, repo.root)
      const forbidden = forbiddenNames({ workspaces, name })
      if (A.isReadonlyArrayEmpty(forbidden))
        return A.of(out(`boundaries:write ${where}: nothing forbidden, nothing written`))
      const config = repo.join(workspace.dir, configFile)
      const hasConfig = yield* repo.exists(config)
      const vendored = yield* repo.exists(repo.join(workspace.dir, "vendor.json"))
      if (vendored && !hasConfig)
        return A.of(out(`boundaries:write ${where}: vendored with no Oxlint config of its own, left alone`))
      const configText = hasConfig ? yield* repo.text(config) : "{}\n"
      const read = yield* decodeJsonc(OxlintConfig)(config, configText)
      const ownRule = O.flatMap(O.fromUndefinedOr(read.rules[ruleName]), S.decodeUnknownOption(RuleEntry))
      if (O.isSome(ownRule))
        return A.of(
          err(
            `boundaries:write ${where}: ${configFile} sets ${ruleName} itself, which would hide the generated file; move its patterns into a profile it extends`
          )
        )
      const found = yield* inheritedFrom(config)
      const inherited = O.getOrElse(found, () => Restriction.make({ patterns: [], paths: [] }))
      const override = repo.join(workspace.dir, overrideFile)
      const generated = yield* S.encodeEffect(JsonText)(overrideOf({ name, forbidden, inherited })).pipe(
        Effect.mapError((cause) =>
          RepoError.make({ path: override, message: `${override} could not be written: ${cause.message}` })
        )
      )
      yield* repo.write(generated)(override)
      const extended = !hasConfig
        ? `{\n  "extends": ["${overrideEntry}"]\n}\n`
        : Str.includes(overrideEntry)(configText)
          ? configText
          : extendingText(configText)
      if (extended !== configText) yield* repo.write(extended)(config)
      yield* format([override, config])
      return A.of(out(`boundaries:write ${where}: ${forbidden.length} workspaces forbidden, ${overrideFile} written`))
    }),
    { concurrency: 1 }
  )
  return A.flatten(lines)
})

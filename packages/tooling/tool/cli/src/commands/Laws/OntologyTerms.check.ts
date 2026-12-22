/**
 * Gate 7 of the vocabulary's thread (report 14 section 6.7): what only the source shows about the marks on records
 * and about the vocabulary's one value. The other gates read the decoded vocabulary, the marks on a schema's tree and
 * the types; none of them sees that a typed helper was bypassed, that a mark sits where no gate looks, or that a
 * module a browser loads imports the vocabulary.
 *
 * **Details**
 *
 * The rules, each named by its number in the report:
 *
 * - 1: an export on the enrolment list (the ontology package's `enrolment.json`) whose declaration carries no helper call,
 *   in its own text or in a constant of the same file it reads by name. A `collection` entry is exempt.
 * - 1b: in a file under a workspace's `src`, a helper call that is in neither: a mark no gate checks.
 * - 3: in a file under a workspace's `src`, a helper whose argument is not the literal form its position takes, or a
 *   helper handed on as a value.
 * - 4: the text of a construct the vocabulary never states, as a CURIE or as a full IRI, in any code file.
 * - 5: the vocabulary's base IRI written out, in any code file but the vocabulary module.
 * - 6: a mark's annotation key written by hand: `term`, `path` or `noTerm` in an annotation object, or anywhere with
 *   the shape a helper returns. Three places are not read for it: the module that makes the helpers
 *   (`Pointer.ts` of the helpers' package), that package's tests, and each folder of the vendored kit, which
 *   has a `term` annotation of its own. The rest of the helpers' package is read.
 * - 7: a value import, a value re-export or a dynamic import that resolves to the vocabulary module, from any file
 *   outside the ontology package. A specifier is resolved, not matched: a relative path, a package's `exports`, a
 *   tsconfig `paths` alias and a `package.json` `imports` alias each lead to a file, and the rule is on that file.
 *   Only a whole-statement `import type` or `export type` passes: `import { type X }` still loads the module.
 *
 * Rule 2 (an Alchemy block without a pointer) does not run: no block is enrolled.
 *
 * The law does not read itself: this file must write the texts rules 4 and 5 search for, and its test must plant
 * what rules 3, 6 and 7 refuse. It reads source text and imports no package of the repository.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as PathFilter from "effect/PathFilter"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as SchemaTransformation from "effect/SchemaTransformation"
import * as Str from "effect/String"

import { LiteralKit } from "@beep/schema/LiteralKit"
import { withStatics } from "@beep/schema/SchemaUtils"

import type { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { err, out } from "../../Report.schema.ts"
import { ModuleSpecifierParts, readModuleSpecifier } from "../../Specifier.schema.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { Unread } from "./internal/budget.ts"
import { linesOf } from "./internal/lines.ts"
import { unlistedCase } from "./internal/listed.ts"
import { helperNames, makerNames, matchOntologyTermsRead, readOntologyTerms } from "./internal/ontologyTermsCode.ts"

/**
 * The one file that holds the vocabulary's value, and the one folder that may import it.
 *
 * @category constants
 */
export const vocabularyModule = "packages/kernel/src/Terms.vocab.ts"
const ontologyPackage = "packages/ontology/"
/**
 * The package that makes the helpers: the one place a mark's keys are written by hand, in the module that returns
 * them and in the tests that hand its reader a mark no helper would make.
 */
const helperPackage = "packages/foundation/modeling/vocabulary/"
/** The module that returns a mark, the one source file that writes a mark's keys by hand (section 6.7, rule 6). */
const helperFiles: ReadonlyArray<string> = [`${helperPackage}src/Pointer.ts`]
/** The one module that makes the five helpers, from the vocabulary's types. */
const helperModule = "packages/kernel/src/Terms.rules.ts"
const enrolmentList = "packages/ontology/enrolment.json"

/**
 * The vocabulary's base IRI, written here because the law imports no package to take it from (rule 5). The law
 * reads the module's text, so it holds this copy to the module's own `const base`: one that differs is a finding.
 */
const baseIri = "https://example.org/inventory-import"

/** The constructs the vocabulary never states (rule 4), by namespace: the prefix, the namespace, the local names. */
const forbiddenConstructs: ReadonlyArray<readonly [string, string, ReadonlyArray<string>]> = [
  ["owl", "http://www.w3.org/2002/07/owl#", ["inverseOf", "sameAs", "equivalentClass", "imports", "hasKey"]],
  ["skos", "http://www.w3.org/2004/02/skos/core#", ["narrower", "hasTopConcept"]]
]

/** Every text rule 4 searches for, with the name it is reported under. */
const forbiddenTexts: ReadonlyArray<readonly [string, string]> = A.flatMap(
  forbiddenConstructs,
  ([prefix, namespace, locals]) =>
    A.flatMap(locals, (local): ReadonlyArray<readonly [string, string]> => [
      [`${prefix}:${local}`, `${prefix}:${local}`],
      [`${namespace}${local}`, `${prefix}:${local}`]
    ])
)

/** What is not read: the agents' skills and the law itself. */
const ownFiles = PathFilter.select(
  [
    "**",
    "!.agents/**",
    "!packages/tooling/tool/cli/src/commands/Laws/OntologyTerms*",
    "!packages/tooling/tool/cli/test/OntologyTerms*"
  ],
  { dot: true }
)
const isCode = (file: string): boolean => O.isSome(Str.match(/\.(?:tsx?|mjs)$/)(file))
/** A file under a workspace's `src`: where the marks on records live. */
const isWorkspaceSource = (file: string): boolean => O.isSome(Str.match(/^(?:apps|packages)\/(?:[^/]+\/)*src\//)(file))

/** Whether a workspace file is one that may make no helper of its own: any but the helpers' module and package. */
const makesNoHelpers = (file: string): boolean =>
  isWorkspaceSource(file) && file !== helperModule && !Str.startsWith(helperPackage)(file)

/** Whether a file may load the vocabulary's value: the ontology package's own, and the vocabulary itself. */
const loadsVocabulary = (file: string): boolean => Str.startsWith(ontologyPackage)(file) || file === vocabularyModule

/**
 * What an entry of the enrolment list enrols, as `@beep/ontology`'s pointers name it. `as` is read as any string and
 * asked with this kit: a malformed one is the ontology's own law's finding, not a decode failure of this one.
 */
// literal-case: mirrors @beep/ontology's EntryKind and the `as` of its enrolment file; renamed with them
const EntryKind = LiteralKit(["record", "scheme", "collection", "noTerm"])

/** One entry of the enrolment list, as far as this law reads it. */
class Enrolled extends S.Opaque<Enrolled, { readonly brand: unique symbol }>()(
  S.Struct({ file: S.String, export: S.String, as: S.String }).pipe(
    $I.annotate("Enrolled", { description: "One entry of the enrolment list, as far as this law reads it." })
  )
) {}
const EnrolmentList = S.Array(Enrolled)
type EnrolmentList = typeof EnrolmentList.Type

class TsConfig extends S.Opaque<TsConfig, { readonly brand: unique symbol }>()(
  S.Struct({
    extends: S.Union([S.String, S.Array(S.String)]).pipe(
      S.decodeTo(
        S.Array(S.String),
        SchemaTransformation.transform({
          decode: (input) => (P.isString(input) ? [input] : input),
          encode: (parents) => parents
        })
      ),
      S.withDecodingDefaultKey(Effect.succeed([]))
    ),
    compilerOptions: S.OptionFromOptionalKey(
      S.Struct({
        baseUrl: S.String.pipe(S.withDecodingDefaultKey(Effect.succeed(""))),
        paths: S.OptionFromOptionalKey(S.Record(S.String, S.Array(S.String)))
      })
    )
  }).pipe($I.annotate("TsConfig", { description: "The aliases and parent files of a TypeScript configuration" }))
) {}

/**
 * A rule of report 14 section 6.7
 *
 * **Details**
 *
 * The rules a finding can name are 1, 1b, 3, 4, 5, 6 and 7; `ruleWords` gives each the number a finding line prints.
 *
 * @see {@link OntologyRule.Encoded} for the input alternatives including `"Rule1"` and `"Rule1B"`
 * @see {@link OntologyTermsFinding} for how the check reports violations
 * @category models
 */
export const OntologyRule = LiteralKit(["Rule1", "Rule1B", "Rule3", "Rule4", "Rule5", "Rule6", "Rule7"]).pipe(
  $I.annotate("OntologyRule", { description: "A rule of report 14 section 6.7" }),
  withStatics((schema) => ({
    /** Each rule as report 14 section 6.7 numbers it, the way a finding line names it. */
    ruleWords: schema.match({
      Rule1: () => "1",
      Rule1B: () => "1b",
      Rule3: () => "3",
      Rule4: () => "4",
      Rule5: () => "5",
      Rule6: () => "6",
      Rule7: () => "7"
    })
  }))
)

export type OntologyRule = typeof OntologyRule.Type

export declare namespace OntologyRule {
  /**
   * The encoded value of `OntologyRule`, written out.
   *
   * @see {@link OntologyRule} for the schema that distinguishes the cases including `"Rule1"` and `"Rule1B"`
   * @category models
   */
  export type Encoded = "Rule1" | "Rule1B" | "Rule3" | "Rule4" | "Rule5" | "Rule6" | "Rule7"
}

/**
 * The marks and the vocabulary are used as the thread's design says, or each place they are not
 *
 * **Details**
 *
 * What `laws ontology-terms` finds: nothing; a refusal and each place a rule refuses; that git could not list the
 * files, so none was checked; and a file the law stopped in, with why.
 *
 * @see {@link OntologyTermsFinding.Encoded} for the input alternatives including `Clean.Encoded` and `Refused.Encoded`
 * @see {@link OntologyRule} for the rules that can be cited in a finding
 * @category models
 */
export const OntologyTermsFinding = S.TaggedUnion({
  Clean: {},
  Refused: {},
  Unlisted: unlistedCase(),
  At: {
    file: S.String.pipe(S.annotateKey({ description: "The file, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line, from 1" })),
    rule: OntologyRule.pipe(S.annotateKey({ description: "The rule of report 14 section 6.7 that refuses it" })),
    what: S.String.pipe(S.annotateKey({ description: "What is refused and what to write, in one sentence" }))
  },
  Unread: {
    file: S.String.pipe(S.annotateKey({ description: "The file the law stopped in, from the root" })),
    line: S.Int.pipe(S.annotateKey({ description: "The line it stopped at, from 1" })),
    why: S.String.pipe(S.annotateKey({ description: "Why the law did not read the file, in words" }))
  }
}).pipe(
  $I.annotate("OntologyTermsFinding", {
    description: "The marks and the vocabulary are used as the thread's design says, or each place they are not"
  }),
  withStatics((schema) => ({
    /**
     * The line each finding prints.
     *
     * @category rendering
     */
    ontologyTermsSentence: schema.match({
      Clean: () =>
        out(
          "ontology-terms:check OK  every mark is a typed helper's, where a gate reads it, and only the ontology package loads the vocabulary"
        ),
      Refused: () =>
        err("ontology-terms:check FAIL  the vocabulary's marks or its module are used as the design forbids:"),
      Unlisted: ({ why }) => err(`git could not list the files, so none was checked: ${why}`),
      At: ({ file, line, rule, what }) => err(`${file}:${line}  rule ${OntologyRule.ruleWords(rule)}: ${what}`),
      Unread: ({ file, line, why }) => err(`${file}:${line}  ${why}`)
    })
  }))
)

export type OntologyTermsFinding = typeof OntologyTermsFinding.Type

export declare namespace OntologyTermsFinding {
  /**
   * Narrows `OntologyTermsFinding` to records whose `_tag` is `"Clean"`.
   *
   * @category models
   */
  export type Clean = Extract<OntologyTermsFinding, { readonly _tag: "Clean" }>
  /**
   * The wire representation of the `Clean` case of `OntologyTermsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Clean {
    /**
     * The `Clean` case of `OntologyTermsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Clean"
    }
  }
  /**
   * Narrows `OntologyTermsFinding` to records whose `_tag` is `"Refused"`.
   *
   * @category models
   */
  export type Refused = Extract<OntologyTermsFinding, { readonly _tag: "Refused" }>
  /**
   * The wire representation of the `Refused` case of `OntologyTermsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Refused {
    /**
     * The `Refused` case of `OntologyTermsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Refused"
    }
  }
  /**
   * Narrows `OntologyTermsFinding` to records whose `_tag` is `"Unlisted"`. Read the decoded payload from `why`.
   *
   * @category models
   */
  export type Unlisted = Extract<OntologyTermsFinding, { readonly _tag: "Unlisted" }>
  /**
   * The wire representation of the `Unlisted` case of `OntologyTermsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unlisted {
    /**
     * The `Unlisted` case of `OntologyTermsFinding` in its serialized form, with `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unlisted"
      readonly why: string
    }
  }
  /**
   * Narrows `OntologyTermsFinding` to records whose `_tag` is `"At"`.
   *
   * @category models
   */
  export type At = Extract<OntologyTermsFinding, { readonly _tag: "At" }>
  /**
   * The wire representation of the `At` case of `OntologyTermsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace At {
    /**
     * The `At` case of `OntologyTermsFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "At"
      readonly file: string
      readonly line: number
      readonly rule: OntologyRule.Encoded
      readonly what: string
    }
  }
  /**
   * Narrows `OntologyTermsFinding` to records whose `_tag` is `"Unread"`.
   *
   * @category models
   */
  export type Unread = Extract<OntologyTermsFinding, { readonly _tag: "Unread" }>
  /**
   * The wire representation of the `Unread` case of `OntologyTermsFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unread {
    /**
     * The `Unread` case of `OntologyTermsFinding` in its serialized form, with `file`, `line`, `why`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unread"
      readonly file: string
      readonly line: number
      readonly why: string
    }
  }
  /**
   * The encoded form accepted by the `OntologyTermsFinding` schema.
   *
   * @see {@link OntologyTermsFinding} for the schema that distinguishes the cases including `Clean.Encoded` and `Refused.Encoded`
   * @category models
   */
  export type Encoded = Clean.Encoded | Refused.Encoded | Unlisted.Encoded | At.Encoded | Unread.Encoded
}

/** A refusal's line; a finding with no place sorts first. */
const lineOf = (finding: OntologyTermsFinding): number =>
  OntologyTermsFinding.match(finding, {
    Clean: () => 0,
    Refused: () => 0,
    Unlisted: () => 0,
    At: ({ line }) => line,
    Unread: ({ line }) => line
  })
const byLine = Order.mapInput(Order.Number, lineOf)

const at: {
  (line: number, rule: OntologyRule, what: string): (file: string) => OntologyTermsFinding.At
  (file: string, line: number, rule: OntologyRule, what: string): OntologyTermsFinding.At
} = dual(4, (file: string, line: number, rule: OntologyRule, what: string): OntologyTermsFinding.At =>
  OntologyTermsFinding.cases.At.make({ file, line, rule, what })
)

/** Every string a conditional `exports` or `imports` target leads to: a string, or the leaves of an object of conditions. */
const leafStrings = function* (target: unknown): Iterable<string> {
  const left: Array<unknown> = [target]
  for (let next = left.pop(); next !== undefined; next = left.pop()) {
    if (P.isString(next)) yield next
    else if (A.isArray(next)) left.push(...next)
    // The `types` condition names what the type-check reads, never the file that is loaded.
    else if (P.isObject(next)) {
      left.push(...R.values(R.filter(next, (_, condition) => condition !== "types")))
    }
  }
}

const leaves = (target: unknown): ReadonlyArray<string> => A.fromIterable(leafStrings(target))

/** The targets a map of patterns gives a name: an exact key, or a key with one `*` that the name fills. */
const targetsOf: {
  (name: string): (map: R.ReadonlyRecord<string, ReadonlyArray<string>>) => ReadonlyArray<string>
  (map: R.ReadonlyRecord<string, ReadonlyArray<string>>, name: string): ReadonlyArray<string>
} = dual(2, (map: R.ReadonlyRecord<string, ReadonlyArray<string>>, name: string): ReadonlyArray<string> =>
  A.flatMap(R.toEntries(map), ([pattern, targets]) => {
    if (pattern === name) return targets
    const star = Str.indexOf("*")(pattern)
    if (O.isNone(star)) return []
    const before = Str.slice(0, star.value)(pattern)
    const after = Str.slice(star.value + 1)(pattern)
    if (!Str.startsWith(before)(name) || !Str.endsWith(after)(name) || name.length < before.length + after.length) {
      return []
    }
    const filled = Str.slice(before.length, name.length - after.length)(name)
    return A.map(targets, Str.replaceAll("*", filled))
  })
)

const asMap = (value: unknown): R.ReadonlyRecord<string, ReadonlyArray<string>> =>
  P.isObject(value) ? R.map(value, leaves) : R.empty<string, ReadonlyArray<string>>()

const ManifestTargets = S.Record(S.String, S.Array(S.String))
const targetMap = (project: (input: unknown) => R.ReadonlyRecord<string, ReadonlyArray<string>>) =>
  S.Unknown.pipe(
    S.decodeTo(
      ManifestTargets,
      SchemaTransformation.transform({ decode: project, encode: (targets): unknown => targets })
    ),
    S.withDecodingDefaultKey(Effect.succeed({}))
  )

/** The parts of a package manifest that say where a specifier leads. */
class PackageJson extends S.Opaque<PackageJson, { readonly brand: unique symbol }>()(
  S.Struct({
    name: S.OptionFromOptionalKey(S.String.pipe(S.annotateKey({ description: "The workspace package name" }))),
    exports: targetMap((value) => (P.isString(value) ? { ".": [value] } : asMap(value))),
    imports: targetMap(asMap)
  }).pipe($I.annotate("OntologyPackageJson", { description: "The runtime target maps of a package manifest" }))
) {}

/** The files a path may name: itself, with a TypeScript ending, with `.js` read as `.ts`, or its `index`. */
const candidates = (path: string): ReadonlyArray<string> => [
  path,
  `${path}.ts`,
  `${path}.tsx`,
  `${path}/index.ts`,
  Str.replace(/\.js$/, ".ts")(path)
]

const folderOf = (file: string): string =>
  O.match(Str.lastIndexOf("/")(file), { onNone: () => "", onSome: (slash) => Str.slice(0, slash)(file) })

/** Whether `folder`, from the root (`""` is the root), holds `file`. */
const holds: {
  (file: string): (folder: string) => boolean
  (folder: string, file: string): boolean
} = dual(2, (folder: string, file: string): boolean => Str.isEmpty(folder) || Str.startsWith(`${folder}/`)(file))

/**
 * Reads every code file git would commit, from the repository's root.
 *
 * @category programs
 */
export const ontologyTerms = Effect.fn("OntologyTerms.ontologyTerms")(function* (): Effect.fn.Return<
  ReadonlyArray<OntologyTermsFinding>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const listed = yield* repo.run("git", [
    "ls-files",
    "-z",
    "--cached",
    "--others",
    "--exclude-standard",
    "--deduplicate"
  ])
  // A list git could not give is not an empty list: nothing was checked, and the law says so.
  if (listed.code !== 0) {
    return A.make<[OntologyTermsFinding, OntologyTermsFinding]>(
      OntologyTermsFinding.cases.Refused.make({}),
      OntologyTermsFinding.cases.Unlisted.make({ why: Str.trim(listed.stderr) })
    )
  }
  const present = yield* Effect.filter(
    A.filter(Str.split("\0")(listed.stdout), (file) => Str.isNonEmpty(file) && !Str.includes("node_modules/")(file)),
    (file) => repo.exists(repo.join(repo.root, file)),
    { concurrency: 1 }
  )
  const text = (file: string) => repo.text(repo.join(repo.root, file))
  const fromRoot = (...segments: ReadonlyArray<string>): string =>
    repo.normalize(A.join(A.filter(segments, Str.isNonEmpty), "/"))

  // Where a specifier leads: every package by name with its `exports`, every `imports` map and every `paths` map by
  // the folder it holds for. A file that does not decode leads nowhere; the type-check is what says so.
  const manifests = yield* Effect.forEach(
    A.filter(present, (file) => file === "package.json" || Str.endsWith("/package.json")(file)),
    (file) =>
      text(file).pipe(
        Effect.flatMap((json) => decodeJsonc(PackageJson)(file, json)),
        Effect.option,
        Effect.map((decoded) =>
          O.map(decoded, (manifest) => ({
            folder: folderOf(file),
            name: manifest.name,
            exports: manifest.exports,
            imports: manifest.imports
          }))
        )
      ),
    { concurrency: 1 }
  ).pipe(Effect.map(A.getSomes))
  const readConfig = (file: string) =>
    text(file).pipe(
      Effect.flatMap((json) => decodeJsonc(TsConfig)(file, json)),
      Effect.option,
      Effect.map((decoded) =>
        O.map(decoded, (config) => ({
          file,
          // Only a configuration in the repository is followed: one a package ships has no alias of ours.
          parents: A.map(A.filter(config.extends, Str.startsWith(".")), (parent) =>
            fromRoot(folderOf(file), Str.endsWith(".json")(parent) ? parent : `${parent}.json`)
          ),
          own: O.flatMap(config.compilerOptions, ({ baseUrl, paths }) =>
            O.map(paths, (map) => ({ base: fromRoot(folderOf(file), baseUrl), paths: map }))
          )
        }))
      )
    )
  const readConfigs = (files: ReadonlyArray<string>) =>
    Effect.map(Effect.forEach(files, readConfig, { concurrency: 1 }), A.getSomes)
  const named = yield* readConfigs(
    A.filter(present, (file) => O.isSome(Str.match(/(?:^|\/)tsconfig[^/]*\.json$/)(file)))
  )
  // A configuration may extend a file of any name: each one named is read too, and what it extends, a few deep.
  type Config = (typeof named)[number]
  const unreadParents = (known: ReadonlyArray<Config>): ReadonlyArray<string> =>
    A.dedupe(
      A.filter(
        A.flatMap(known, (config) => config.parents),
        (parent) => A.contains(present, parent) && !A.some(known, (config) => config.file === parent)
      )
    )
  const first = yield* readConfigs(unreadParents(named))
  const second = yield* readConfigs(unreadParents([...named, ...first]))
  const third = yield* readConfigs(unreadParents([...named, ...first, ...second]))
  const configs = [...named, ...first, ...second, ...third]
  /** The `paths` a configuration works with: its own, or else the nearest its `extends` gives, read from where they are written. */
  const pathsOf: {
    (
      seen: ReadonlyArray<string>
    ): (
      file: string
    ) => ReadonlyArray<{ readonly base: string; readonly paths: R.ReadonlyRecord<string, ReadonlyArray<string>> }>
    (
      file: string,
      seen: ReadonlyArray<string>
    ): ReadonlyArray<{ readonly base: string; readonly paths: R.ReadonlyRecord<string, ReadonlyArray<string>> }>
  } = dual(
    2,
    (
      file: string,
      seen: ReadonlyArray<string>
    ): ReadonlyArray<{ readonly base: string; readonly paths: R.ReadonlyRecord<string, ReadonlyArray<string>> }> => {
      const config = A.findFirst(configs, (candidate) => candidate.file === file)
      if (O.isNone(config) || A.contains(seen, file)) return []
      if (O.isSome(config.value.own)) return [config.value.own.value]
      // A later entry of `extends` wins over an earlier one.
      return A.take(
        A.flatMap(A.reverse(config.value.parents), (parent) => pathsOf(parent, [...seen, file])),
        1
      )
    }
  )
  const aliases = A.flatMap(configs, (config) =>
    A.map(pathsOf(config.file, []), (found) => ({ folder: folderOf(config.file), ...found }))
  )

  /** Every file a specifier that is no path may lead to from `file`: by `#imports`, by `paths` and by `exports`. */
  const namedIn: {
    (specifier: string): (file: string) => ReadonlyArray<string>
    (file: string, specifier: string): ReadonlyArray<string>
  } = dual(2, (file: string, specifier: string): ReadonlyArray<string> => {
    const byImports = Str.startsWith("#")(specifier)
      ? A.flatMap(manifests, (manifest) =>
          holds(manifest.folder, file)
            ? A.map(targetsOf(manifest.imports, specifier), (target) => fromRoot(manifest.folder, target))
            : []
        )
      : []
    const byPaths = A.flatMap(aliases, (alias) =>
      holds(alias.folder, file)
        ? A.map(targetsOf(alias.paths, specifier), (target) => fromRoot(alias.base, target))
        : []
    )
    const byExports = A.flatMap(manifests, (manifest) => {
      if (O.isNone(manifest.name)) return []
      const name = manifest.name.value
      if (specifier !== name && !Str.startsWith(`${name}/`)(specifier)) return []
      const entry = specifier === name ? "." : `.${Str.slice(name.length)(specifier)}`
      return A.map(targetsOf(manifest.exports, entry), (target) => fromRoot(manifest.folder, target))
    })
    return A.flatMap([...byImports, ...byPaths, ...byExports], candidates)
  })

  /** Every file a specifier written in `file` may lead to, from the root. */
  const leadsTo: {
    (written: string): (file: string) => ReadonlyArray<string>
    (file: string, written: string): ReadonlyArray<string>
  } = dual(2, (file: string, written: string): ReadonlyArray<string> =>
    // A bundler's query (`?raw`, `?url`) or a fragment names the same file: the specifier's schema reads it off.
    A.flatMap(
      O.toArray(readModuleSpecifier(written)),
      ModuleSpecifierParts.match({
        Relative: ({ path }) => candidates(fromRoot(folderOf(file), path)),
        Alias: ({ path }) => namedIn(file, path),
        Package: ({ name, subpath }) =>
          namedIn(file, O.match(subpath, { onNone: () => name, onSome: (inside) => `${name}/${inside}` })),
        Builtin: ({ scheme, name }) => namedIn(file, `${scheme}:${name}`),
        Absolute: ({ path }) => namedIn(file, path)
      })
    )
  )

  // A package the kit is copied into keeps beep-effect's code as it is, its own `term` annotation included: rule 6
  // does not read it.
  // The folder is a package's own: a `vendor.json` above several packages exempts none of them.
  const kit = A.filter(
    A.map(
      A.filter(present, (file) => Str.endsWith("/vendor.json")(file)),
      (file) => Str.slice(0, file.length - "vendor.json".length)(file)
    ),
    (folder) => A.contains(present, `${folder}package.json`)
  )
  /** Whether a file may write an annotation key by hand: the helpers' own, their package's tests, and the kit. */
  const writesKeys = (file: string): boolean =>
    A.contains(helperFiles, file) ||
    Str.startsWith(`${helperPackage}test/`)(file) ||
    A.some(kit, (folder) => Str.startsWith(folder)(file))
  // A list that is there and cannot be read stops the law: with no list, rule 1 would pass every record.
  const enrolment = A.contains(present, enrolmentList)
    ? yield* text(enrolmentList).pipe(
        Effect.flatMap((json) => decodeJsonc(EnrolmentList)(enrolmentList, json)),
        Effect.option
      )
    : O.some<EnrolmentList>([])
  if (O.isNone(enrolment)) {
    return [
      OntologyTermsFinding.cases.Refused.make({}),
      OntologyTermsFinding.cases.Unread.make({
        file: enrolmentList,
        line: 1,
        why: "the enrolment list could not be read as a list of file, export and as: no mark was checked"
      })
    ]
  }
  const enrolled = enrolment.value

  const files = A.filter(present, (file) => isCode(file) && !PathFilter.excludes(ownFiles, file))
  const found = yield* Effect.forEach(
    files,
    (file) =>
      Effect.map(text(file), (source): ReadonlyArray<OntologyTermsFinding> => {
        const lineAt = linesOf(source)
        // Rules 4 and 5 read the text itself, comments and strings alike.
        const texts = A.flatMap(forbiddenTexts, ([written, name]) =>
          A.map(
            A.fromIterable(
              Str.matchAll(new RegExp(`${Str.replace(/[.#/]/g, "\\$&")(written)}(?![A-Za-z0-9_])`, "g"))(source)
            ),
            (match) =>
              at(
                file,
                lineAt(match.index ?? 0),
                OntologyRule.Enum.Rule4,
                `${name} is a construct the vocabulary never states: do not write its name in code`
              )
          )
        )
        const bases =
          file === vocabularyModule
            ? A.filterMap(
                A.fromIterable(Str.matchAll(/^const base = "([^"]+)"/gm)(source)),
                Filter.fromPredicateOption((match) =>
                  O.flatMap(A.get(match, 1), (written) =>
                    written === baseIri
                      ? O.none()
                      : O.some(
                          at(
                            file,
                            O.match(Str.indexOf(match[0])(source), { onNone: () => 1, onSome: lineAt }),
                            OntologyRule.Enum.Rule5,
                            `the vocabulary's base is ${written} and this law searches for ${baseIri}: change baseIri in the law to match, or rule 5 lets the new base be written anywhere`
                          )
                        )
                  )
                )
              )
            : A.map(
                A.fromIterable(Str.matchAll(new RegExp(Str.replace(/[./]/g, "\\$&")(baseIri), "g"))(source)),
                (match) =>
                  at(
                    file,
                    lineAt(match.index ?? 0),
                    OntologyRule.Enum.Rule5,
                    `the vocabulary's base IRI is written in ${vocabularyModule} only: read it from the vocabulary`
                  )
              )
        return matchOntologyTermsRead(readOntologyTerms({ file, source }), {
          Stopped: ({ line, unread }) => [
            ...texts,
            ...bases,
            OntologyTermsFinding.cases.Unread.make({
              file,
              line,
              why: Unread.unreadSentence(unread)
            })
          ],
          Read: (read) => {
            // A maker of helpers is no mark: it is read apart from the helpers' calls.
            // A helper is one the file takes from the module that makes the five: a function of the same name is none.
            const comesFrom: {
              (module: string): (use: { readonly from: string }) => boolean
              (use: { readonly from: string }, module: string): boolean
            } = dual(2, (use: { readonly from: string }, module: string): boolean =>
              A.contains(leadsTo(file, use.from), module)
            )
            const marks = A.filter(
              read.uses,
              (use) => A.contains(helperNames, use.helper) && comesFrom(use, helperModule)
            )
            const makers = makesNoHelpers(file)
              ? A.map(
                  A.filter(
                    read.uses,
                    (use) => A.contains(makerNames, use.helper) && A.some(helperFiles, (made) => comesFrom(use, made))
                  ),
                  (use) =>
                    at(
                      file,
                      use.line,
                      OntologyRule.Enum.Rule3,
                      `${use.helper} makes a helper of its own: the five helpers are made in ${helperModule} and nowhere else`
                    )
                )
              : []
            const here = A.filter(enrolled, (entry) => entry.file === file)
            const marked = A.filter(here, (entry) => !EntryKind.is.collection(entry.as))
            const declarationOf = (name: string) =>
              A.findFirst(read.declarations, (declaration) => declaration.name === name)
            // What an enrolled declaration's marks may be written in: itself, and each constant of the file it reads.
            const within = (name: string): ReadonlyArray<string> =>
              O.match(declarationOf(name), {
                onNone: () => [],
                onSome: (declaration) => [
                  name,
                  ...A.map(
                    A.filter(read.declarations, (other) => other.constant && A.contains(declaration.reads, other.name)),
                    (other) => other.name
                  )
                ]
              })
            const owners = A.flatMap(here, (entry) => within(entry.export))
            const unmarked = A.flatMap(marked, (entry) => {
              const homes = within(entry.export)
              const carries = A.some(marks, (use) => O.exists(use.owner, (owner) => A.contains(homes, owner)))
              return carries
                ? []
                : [
                    at(
                      file,
                      O.match(declarationOf(entry.export), {
                        onNone: () => 1,
                        onSome: (declaration) => declaration.line
                      }),
                      OntologyRule.Enum.Rule1,
                      `${entry.export} is on the enrolment list and its declaration carries no mark: point it at its term with a helper of @inventory/kernel/TermsPointer`
                    )
                  ]
            })
            const source_ = isWorkspaceSource(file)
            const stray = source_
              ? A.map(
                  A.filter(marks, (use) => !O.exists(use.owner, (owner) => A.contains(owners, owner))),
                  (use) =>
                    at(
                      file,
                      use.line,
                      OntologyRule.Enum.Rule1B,
                      `${use.helper} marks nothing a gate checks: it is in no declaration ${enrolmentList} lists, and in no constant one reads`
                    )
                )
              : []
            const computed = source_
              ? A.map(
                  A.filter(marks, (use) => !use.literal),
                  (use) =>
                    at(
                      file,
                      use.line,
                      OntologyRule.Enum.Rule3,
                      `${use.helper} is given something other than the literal its position takes: write the strings out, with no name, spread, call or computed key`
                    )
                )
              : []
            const byHand = writesKeys(file)
              ? []
              : A.map(read.handKeys, ({ key, line }) =>
                  at(
                    file,
                    line,
                    OntologyRule.Enum.Rule6,
                    `the annotation key ${key} is written by hand: a mark is made by a helper of @inventory/kernel/TermsPointer, which checks the name`
                  )
                )
            const loads = loadsVocabulary(file)
              ? []
              : A.map(
                  A.filter(
                    read.imports,
                    (imported) => !imported.typeOnly && A.contains(leadsTo(file, imported.specifier), vocabularyModule)
                  ),
                  (imported) =>
                    at(
                      file,
                      imported.line,
                      OntologyRule.Enum.Rule7,
                      `"${imported.specifier}" loads ${vocabularyModule}: only ${ontologyPackage} imports the vocabulary's value; anywhere else write import type`
                    )
                )
            // In the order of the file's lines, whichever rule found each.
            return A.sort(
              [...unmarked, ...stray, ...computed, ...makers, ...texts, ...bases, ...byHand, ...loads],
              byLine
            )
          }
        })
      }),
    { concurrency: 1 }
  )
  // An enrolled export whose file git does not list is rule 1's too: a mark cannot be on a file that is not there.
  const missing = A.map(
    A.filter(enrolled, (entry) => !EntryKind.is.collection(entry.as) && !A.contains(files, entry.file)),
    (entry) =>
      at(
        entry.file,
        1,
        OntologyRule.Enum.Rule1,
        `${entry.export} is on the enrolment list and its file is not in the repository`
      )
  )
  const problems = [...missing, ...A.flatten(found)]
  return A.isArrayNonEmpty(problems)
    ? A.prepend<OntologyTermsFinding, OntologyTermsFinding>(problems, OntologyTermsFinding.cases.Refused.make({}))
    : A.of<OntologyTermsFinding>(OntologyTermsFinding.cases.Clean.make({}))
})

/**
 * Account for every TypeScript source with the pinned Effect diagnostics engine.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as HashSet from "effect/HashSet"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { committedFiles } from "./internal/listed.ts"

const source = /\.(?:[cm]?ts|tsx)$/
const project = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/
const profile = "tsconfig.base.json"
const engineSchema = "node_modules/@effect/tsgo/schema.json"
const inactive = HashSet.make(
  "apiStabilityLeak",
  "experimentalApiUsage",
  "unstableApiUsage",
  "preferBarrelImport",
  "preferNamespaceImport"
)

const Project = S.Struct({
  extends: S.optionalKey(S.String),
  compilerOptions: S.optionalKey(S.Struct({ plugins: S.Unknown.pipe(S.Array, S.optionalKey) })),
  files: S.String.pipe(S.Array, S.optionalKey),
  include: S.String.pipe(S.Array, S.optionalKey),
  references: S.Unknown.pipe(S.Array, S.optionalKey)
}).pipe(
  $I.annotate("EffectProject", { description: "TypeScript project fields relevant to Effect diagnostic ownership" })
)
type Project = typeof Project.Type

const Plugin = S.Struct({
  name: S.Literal("@effect/language-service"),
  diagnostics: S.Literal(true),
  ignoreEffectErrorsInTscExitCode: S.Literal(false),
  ignoreEffectWarningsInTscExitCode: S.Literal(false),
  ignoreEffectSuggestionsInTscExitCode: S.Literal(false),
  includeSuggestionsInTsc: S.Literal(true),
  pipeableMinArgCount: S.Literal(2),
  overrides: S.Tuple([]),
  diagnosticSeverity: S.Record(S.String, S.String)
}).pipe($I.annotate("EffectPluginPolicy", { description: "Shared Effect plugin options required by the repository" }))

const Inventory = S.Struct({
  definitions: S.Struct({
    effectLanguageServicePluginDiagnosticSeverityDefinition: S.Struct({
      properties: S.Record(S.String, S.Struct({ description: S.String, deprecated: S.optionalKey(S.Boolean) }))
    })
  })
}).pipe($I.annotate("EffectDiagnosticInventory", { description: "The pinned engine's published rule inventory" }))

const Report = S.Struct({
  diagnostics: S.Array(S.Struct({ file: S.String, line: S.Int, column: S.Int, name: S.String, message: S.String })),
  files: S.Array(S.Struct({ file: S.String })),
  summary: S.Struct({ totalFiles: S.Int, filesChecked: S.Int, filesWithoutPlugin: S.Int })
}).pipe($I.annotate("EffectDiagnosticReport", { description: "Machine-readable Effect diagnostics and file coverage" }))

const checkProfile = Effect.fn("EffectProjects.profile")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const root = yield* repo.text(repo.join(repo.root, profile))
  const config = yield* decodeJsonc(Project)(profile, root)
  const plugins = config.compilerOptions?.plugins ?? []
  if (config.extends !== undefined || plugins.length !== 1) {
    return yield* RepoError.make({
      path: profile,
      message: "Declare exactly one Effect plugin directly in the shared profile"
    })
  }
  const { diagnosticSeverity } = yield* S.decodeUnknownEffect(Plugin)(plugins[0]).pipe(
    Effect.mapError((error) => RepoError.make({ path: profile, message: error.message }))
  )
  const schema = yield* repo.text(repo.join(repo.root, engineSchema))
  const inventory = yield* decodeJsonc(Inventory)(engineSchema, schema)
  const published = inventory.definitions.effectLanguageServicePluginDiagnosticSeverityDefinition.properties
  const active = A.flatMap(R.toEntries(published), ([name, rule]) =>
    rule.deprecated === true || Str.startsWith("Deprecated:")(rule.description) ? [] : [name]
  )
  const rules = HashSet.fromIterable(active)
  const wrong = A.flatMap(active, (name) => {
    const expected = HashSet.has(inactive, name) ? "off" : "error"
    return diagnosticSeverity[name] === expected
      ? []
      : [`${name}: expected "${expected}", found ${diagnosticSeverity[name] ?? "no entry"}`]
  })
  const extra = A.filter(R.keys(diagnosticSeverity), (name) => !HashSet.has(rules, name))
  const problems = A.appendAll(
    wrong,
    A.map(extra, (name) => `${name}: unknown or retired diagnostic`)
  )
  if (A.isReadonlyArrayNonEmpty(problems)) {
    return yield* RepoError.make({
      path: profile,
      message: `Effect diagnostic policy differs from the pinned engine:\n${A.join(problems, "\n")}`
    })
  }
})

const isSolution = (config: Project) =>
  config.references !== undefined &&
  config.files?.length === 0 &&
  config.include === undefined &&
  config.extends === undefined

const isBrowserBootstrap = (file: string, config: Project) =>
  file === "apps/inventory/tsconfig.public.json" &&
  config.files === undefined &&
  config.include?.length === 1 &&
  config.include[0] === "public/*.js"

const checkInheritance = Effect.fn("EffectProjects.inheritance")(function* (
  file: string,
  configs: Readonly<Record<string, Project>>
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  let seen = HashSet.empty<string>()
  let current = file
  while (current !== profile) {
    const config = configs[current]
    if (config?.extends === undefined || !Str.startsWith(".")(config.extends) || HashSet.has(seen, current)) {
      return yield* RepoError.make({
        path: file,
        message: `Project must extend ${profile} through relative repository tsconfigs (stopped at ${current})`
      })
    }
    const directory = repo.dirname(repo.join(repo.root, current))
    seen = HashSet.add(seen, current)
    current = repo.relative(repo.resolve(directory, config.extends), repo.root)
  }
})

const checkProject = Effect.fn("EffectProjects.project")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(
    repo.join(repo.root, "node_modules", ".bin", "effect-tsgo"),
    ["diagnostics", "--project", file, "--format", "json", "--list-files"],
    { env: { GOMAXPROCS: "2" } }
  )
  const report = yield* S.decodeEffect(S.fromJsonString(Report))(answer.stdout).pipe(
    Effect.mapError((error) =>
      RepoError.make({
        path: file,
        message: `Effect diagnostics exited ${answer.code}: ${answer.stderr || error.message}`
      })
    )
  )
  const { totalFiles, filesChecked, filesWithoutPlugin } = report.summary
  if (
    answer.code !== 0 ||
    A.isReadonlyArrayNonEmpty(report.diagnostics) ||
    filesWithoutPlugin !== 0 ||
    filesChecked !== totalFiles ||
    filesChecked !== report.files.length
  ) {
    const findings = A.map(
      report.diagnostics,
      (finding) =>
        `${repo.relative(finding.file, repo.root)}:${finding.line}:${finding.column} effect(${finding.name}) ${finding.message}`
    )
    return yield* RepoError.make({
      path: file,
      message: `Effect diagnostics exited ${answer.code}, checked ${filesChecked}/${totalFiles} files; ${filesWithoutPlugin} without the plugin.\n${A.join(findings, "\n")}\n${answer.stderr}`
    })
  }
  return A.map(report.files, (entry) => repo.relative(entry.file, repo.root))
})

/**
 * Fail when a project changes its Effect profile, a rule fires, or a TypeScript file has no checked project.
 *
 * @category programs
 */
export const checkEffectProjects = Effect.fn("EffectProjects.check")(function* (): Effect.fn.Return<
  void,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  yield* checkProfile()
  const paths = yield* committedFiles((file) => source.test(file) || project.test(file))
  if (Result.isFailure(paths)) return yield* RepoError.make({ path: ".", message: paths.failure })
  const declarations = yield* Effect.forEach(
    A.filter(paths.success, (file) => project.test(file) && file !== profile),
    Effect.fnUntraced(function* (file: string) {
      const content = yield* repo.text(repo.join(repo.root, file))
      const config = yield* decodeJsonc(Project)(file, content)
      return [file, config] satisfies readonly [string, Project]
    }),
    { concurrency: 1 }
  )
  const configs = R.fromEntries(declarations)
  const projects = yield* Effect.filter(
    declarations,
    Effect.fnUntraced(function* ([file, config]) {
      if (isBrowserBootstrap(file, config)) return false
      if (config.compilerOptions?.plugins !== undefined) {
        return yield* RepoError.make({ path: file, message: `Inherit the Effect plugin from ${profile}` })
      }
      if (isSolution(config)) return false
      yield* checkInheritance(file, configs)
      return true
    }),
    { concurrency: 1 }
  )
  const checked = yield* Effect.forEach(projects, ([file]) => checkProject(file), { concurrency: 2 })
  const covered = HashSet.fromIterable(A.flatten(checked))
  const missing = A.filter(paths.success, (file) => source.test(file) && !HashSet.has(covered, file))
  if (A.isReadonlyArrayNonEmpty(missing)) {
    return yield* RepoError.make({
      path: profile,
      message: `No Effect diagnostics project checked:\n${A.join(missing, "\n")}`
    })
  }
})

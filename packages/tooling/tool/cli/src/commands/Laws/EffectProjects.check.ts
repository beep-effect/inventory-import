/**
 * Account for every TypeScript source with the pinned Effect diagnostics engine, and keep the browser's DOM library out
 * of what the Workers are type-checked with.
 *
 * **Details**
 *
 * The law runs in two halves: the projects of the tests (every `tsconfig.test.json`), and every other project. A
 * project's file name alone says which half reads it, so a new project is always in exactly one.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Console from "effect/Console"
import * as Effect from "effect/Effect"
import * as Filter from "effect/Filter"
import { pipe } from "effect/Function"
import * as HashSet from "effect/HashSet"
import * as Num from "effect/Number"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { decodeJsonc, readLine } from "../../Text.schema.ts"
import { $I } from "../../internal/identity.ts"
import { rayonWidth } from "../../internal/toolThreads.ts"
import { diagnosticLines, leakingLines, uncheckedLines } from "../Scratch/ScratchDirectives.rules.ts"
import { diagnosticsLeftOut } from "./Diagnostics.check.ts"
import { committedFiles, isBombadilSpec } from "./internal/listed.ts"

const source = /\.(?:[cm]?ts|tsx)$/
const project = /(?:^|\/)tsconfig(?:\.[^/]+)?\.json$/
/** A project of the tests: the one thing that puts a project in a half of the law. */
const testProject = /(?:^|\/)tsconfig\.test\.json$/
const profile = "tsconfig.base.json"
const engineSchema = "node_modules/@effect/tsgo/schema.json"
// noStaticLayerOnService reports the service shape "Building a feature" prescribes, a layer kept on its service class.
// decision: 2026-12-21-static-layers-stay-on-services
const inactive = HashSet.make(
  "apiStabilityLeak",
  "experimentalApiUsage",
  "unstableApiUsage",
  "preferBarrelImport",
  "preferNamespaceImport",
  "noStaticLayerOnService"
)

/** In the list of a project's files, the typings a Worker is compiled with. */
const workerTypings = "/@cloudflare/workers-types/"

/** In the same list, the browser's library. */
const domLibrary = "/lib.dom.d.ts"

/**
 * The one project that may read the Workers' typings and load the DOM library without declaring it. It holds the files
 * Node runs at the root and the test runner's configurations: the deploy's entry brings in the Workers' typings and the
 * runner's own typings bring in the DOM. No Worker is bundled from it, and each Worker's source has a project of its own.
 */
const nodeConfigurations = "tsconfig.config.json"

/** Compilers side by side, one thread each: four, or as many as the task's runner gives it when that is fewer. */
const projectsAtOnce = Effect.map(rayonWidth, O.match({ onNone: () => 4, onSome: Num.min(4) }))

class EffectProject extends S.Opaque<EffectProject, { readonly brand: unique symbol }>()(
  S.Struct({
    extends: S.optionalKey(S.String),
    compilerOptions: S.optionalKey(
      S.Struct({
        plugins: S.Unknown.pipe(S.Array, S.optionalKey),
        noCheck: S.optionalKey(S.Literal(false)),
        noResolve: S.optionalKey(S.Literal(false))
      })
    ),
    files: S.String.pipe(S.Array, S.optionalKey),
    include: S.String.pipe(S.Array, S.optionalKey),
    references: S.Unknown.pipe(S.Array, S.optionalKey)
  }).pipe(
    $I.annotate("EffectProject", { description: "TypeScript project fields relevant to Effect diagnostic ownership" })
  )
) {}

/**
 * The shared profile's two overrides: missingPipeableSignature off for the Playwright fixture, asyncFunction off for the example specs
 *
 * **Details**
 *
 * Playwright Test's `test`, re-exported by the guarded fixture, keeps Playwright's overloads, which have no pipeable
 * form, so that file alone does not read `missingPipeableSignature`. The app map's example specs write `async` tests,
 * as Playwright Test does, so their folder alone does not read `asyncFunction`; the spec check still holds them to the
 * guarded fixture.
 *
 * Decoded with `onExcessProperty: "error"` (`decodeStrict`): another include, another rule turned off, any other
 * option key, a third override or a missing one fails the decode.
 *
 * @see {@link PluginOverrides.Encoded} for input fields such as `include` and `options`
 * @category models
 */
export const PluginOverrides = S.Tuple([
  S.Struct({
    // literal-case: a file path, as the profile's include names it
    include: S.Tuple([S.Literal("packages/tooling/tool/app-map/src/Playwright.fixture.ts")]),
    // literal-case: the Effect language service reads these severity names
    options: S.Struct({ diagnosticSeverity: S.Struct({ missingPipeableSignature: S.Literal("off") }) })
  }),
  S.Struct({
    // literal-case: a folder's files, as the profile's include names them
    include: S.Tuple([S.Literal("packages/tooling/tool/app-map/targets/specs/**/*")]),
    // literal-case: the Effect language service reads these severity names
    options: S.Struct({ diagnosticSeverity: S.Struct({ asyncFunction: S.Literal("off") }) })
  })
]).pipe(
  $I.annotate("PluginOverrides", {
    description:
      "The shared profile's two overrides: missingPipeableSignature off for the Playwright fixture, asyncFunction off for the example specs"
  }),
  withStatics((schema) => ({ decodeStrict: S.decodeUnknownResult(schema, { onExcessProperty: "error" }) }))
)
export type PluginOverrides = typeof PluginOverrides.Type
export declare namespace PluginOverrides {
  /**
   * The overrides as the profile writes them.
   *
   * @see {@link PluginOverrides} for the schema that checks input fields such as `include` and `options`
   * @category models
   */
  export type Encoded = readonly [
    {
      readonly include: readonly ["packages/tooling/tool/app-map/src/Playwright.fixture.ts"]
      readonly options: { readonly diagnosticSeverity: { readonly missingPipeableSignature: "off" } }
    },
    {
      readonly include: readonly ["packages/tooling/tool/app-map/targets/specs/**/*"]
      readonly options: { readonly diagnosticSeverity: { readonly asyncFunction: "off" } }
    }
  ]
}

class EffectPluginPolicy extends S.Opaque<EffectPluginPolicy, { readonly brand: unique symbol }>()(
  S.Struct({
    // literal-case: the Effect language service reads this package name
    name: S.Literal("@effect/language-service"),
    diagnostics: S.Literal(true),
    ignoreEffectErrorsInTscExitCode: S.Literal(false),
    ignoreEffectWarningsInTscExitCode: S.Literal(false),
    ignoreEffectSuggestionsInTscExitCode: S.Literal(false),
    includeSuggestionsInTsc: S.Literal(true),
    pipeableMinArgCount: S.Literal(2),
    // The two overrides, read again strictly (`PluginOverrides.decodeStrict`): no key beside their own passes.
    overrides: PluginOverrides,
    diagnosticSeverity: S.Record(S.String, S.String)
  }).pipe($I.annotate("EffectPluginPolicy", { description: "Shared Effect plugin options required by the repository" }))
) {
  static readonly decodeUnknownEffect = S.decodeUnknownEffect(EffectPluginPolicy)
}

class EffectDiagnosticInventory extends S.Opaque<EffectDiagnosticInventory, { readonly brand: unique symbol }>()(
  S.Struct({
    definitions: S.Struct({
      effectLanguageServicePluginDiagnosticSeverityDefinition: S.Struct({
        properties: S.Record(S.String, S.Struct({ description: S.String, deprecated: S.optionalKey(S.Boolean) }))
      })
    })
  }).pipe($I.annotate("EffectDiagnosticInventory", { description: "The pinned engine's published rule inventory" }))
) {}

class EffectDiagnosticReport extends S.Opaque<EffectDiagnosticReport, { readonly brand: unique symbol }>()(
  S.Struct({
    diagnostics: S.Array(S.Struct({ file: S.String, line: S.Int, column: S.Int, name: S.String, message: S.String })),
    files: S.Array(S.Struct({ file: S.String })),
    summary: S.Struct({ totalFiles: S.Int, filesChecked: S.Int, filesWithoutPlugin: S.Int })
  }).pipe(
    $I.annotate("EffectDiagnosticReport", { description: "Machine-readable Effect diagnostics and file coverage" })
  )
) {
  static readonly FromJson = S.fromJsonString(EffectDiagnosticReport).pipe(
    withStatics((codec) => ({
      decodeEffect: S.decodeEffect(codec)
    }))
  )
}

/** The request `effect-tsgo diagnostics --project <file> --format json --list-files` hands its compiler. */
class EffectDiagnosticRequest extends S.Opaque<EffectDiagnosticRequest, { readonly brand: unique symbol }>()(
  S.Struct({
    cwd: S.String.pipe(S.annotateKey({ description: "The folder the wrapper is started in" })),
    project: S.String.pipe(S.annotateKey({ description: "The project's file, absolute as the wrapper resolves it" })),
    // literal-case: the diagnostics engine reads this format name
    format: S.Literal("json").pipe(S.annotateKey({ description: "The machine-readable report" })),
    strict: S.Literal(false).pipe(S.annotateKey({ description: "Whether a warning changes the exit code" })),
    progress: S.Literal(false).pipe(S.annotateKey({ description: "Whether each file is named as it is read" })),
    listFiles: S.Literal(true).pipe(S.annotateKey({ description: "Whether the report names the files it checked" }))
  }).pipe(
    $I.annotate("EffectDiagnosticRequest", { description: "What the diagnostics engine is asked about one project" })
  )
) {
  static readonly FromJson = S.fromJsonString(EffectDiagnosticRequest).pipe(
    withStatics((codec) => ({
      encodeEffect: S.encodeEffect(codec)
    }))
  )
}

/** A project as the compiler resolves it. */
class ResolvedProject extends S.Opaque<ResolvedProject, { readonly brand: unique symbol }>()(
  S.Struct({
    files: S.Array(S.String).pipe(
      S.annotateKey({ description: "Each file its files and include name, never one only an import brings in" })
    )
  }).pipe($I.annotate("ResolvedProject", { description: "The files a TypeScript project names, from its folder" }))
) {}

// The shared profile's one Effect plugin, declared directly in it.
const onePlugin = (config: EffectProject): Effect.Effect<unknown, RepoError> => {
  const plugins = config.compilerOptions?.plugins ?? []
  return config.extends === undefined && plugins.length === 1
    ? Effect.succeed(plugins[0])
    : Effect.fail(
        RepoError.make({ path: profile, message: "Declare exactly one Effect plugin directly in the shared profile" })
      )
}

// Each rule the pinned engine publishes whose severity differs from the policy (off for an inactive rule, error for
// any other), and each severity the profile sets for a rule the engine does not publish or has retired.
const severityProblems = (input: {
  readonly diagnosticSeverity: R.ReadonlyRecord<string, string>
  readonly published: R.ReadonlyRecord<
    string,
    { readonly deprecated?: boolean | undefined; readonly description: string }
  >
}): ReadonlyArray<string> => {
  const { diagnosticSeverity } = input
  const active = A.flatMap(R.toEntries(input.published), ([name, rule]) =>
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
  return A.appendAll(
    wrong,
    A.map(extra, (name) => `${name}: unknown or retired diagnostic`)
  )
}

const checkProfile = Effect.fn("EffectProjects.profile")(function* (): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const root = yield* repo.text(repo.join(repo.root, profile))
  const config = yield* decodeJsonc(EffectProject)(profile, root)
  const plugin = yield* onePlugin(config)
  const { diagnosticSeverity } = yield* EffectPluginPolicy.decodeUnknownEffect(plugin).pipe(
    Effect.mapError((error) => RepoError.make({ path: profile, message: error.message }))
  )
  const overrides = PluginOverrides.decodeStrict(P.isObject(plugin) ? Reflect.get(plugin, "overrides") : undefined)
  if (Result.isFailure(overrides))
    return yield* RepoError.make({ path: profile, message: "The plugin's overrides: " + overrides.failure.message })
  const schema = yield* repo.text(repo.join(repo.root, engineSchema))
  const inventory = yield* decodeJsonc(EffectDiagnosticInventory)(engineSchema, schema)
  const published = inventory.definitions.effectLanguageServicePluginDiagnosticSeverityDefinition.properties
  const problems = severityProblems({ diagnosticSeverity, published })
  if (A.isReadonlyArrayNonEmpty(problems)) {
    return yield* RepoError.make({
      path: profile,
      message: `Effect diagnostic policy differs from the pinned engine:\n${A.join(problems, "\n")}`
    })
  }
})

const isSolution = (config: EffectProject) =>
  config.references !== undefined &&
  config.files !== undefined &&
  A.isReadonlyArrayEmpty(config.files) &&
  config.include === undefined &&
  config.extends === undefined

const isBrowserBootstrap = ([file, config]: readonly [string, EffectProject]) =>
  file === "apps/inventory/tsconfig.public.json" &&
  config.files === undefined &&
  config.include?.length === 1 &&
  config.include[0] === "public/*.js"

const checkInheritance = Effect.fn("EffectProjects.inheritance")(function* ({
  file,
  configs
}: {
  readonly file: string
  readonly configs: R.ReadonlyRecord<string, EffectProject>
}): Effect.fn.Return<void, RepoError, Repo> {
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

// The wrapper starts Node on its whole bundle to find this binary and hand it one request. It is asked once here, so
// each project pays for its compiler alone.
const diagnosticsEngine = Effect.fn("EffectProjects.engine")(function* (): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(repo.join(repo.root, "node_modules", ".bin", "effect-tsgo"), ["get-exe-path"])
  const engine = yield* readLine(answer.stdout)
  if (answer.code === 0 && (yield* repo.exists(engine))) return engine
  return yield* RepoError.make({
    path: "node_modules/@effect/tsgo",
    message: `The Effect diagnostics engine was not found, so no project was checked: effect-tsgo get-exe-path exited ${answer.code} and named "${engine}"\n${answer.stderr}`
  })
})

const checkProject = Effect.fn("EffectProjects.project")(function* ({
  engine,
  file
}: {
  readonly engine: string
  readonly file: string
}): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const request = yield* EffectDiagnosticRequest.FromJson.encodeEffect(
    EffectDiagnosticRequest.make({
      cwd: repo.root,
      project: repo.join(repo.root, file),
      format: "json",
      strict: false,
      progress: false,
      listFiles: true
    })
  ).pipe(Effect.mapError(RepoError.fromPathError(file)))
  const answer = yield* repo.run(engine, ["--effect-cli-diagnostics", request], {
    env: R.singleton("GOMAXPROCS", "1")
  })
  const report = yield* EffectDiagnosticReport.FromJson.decodeEffect(answer.stdout).pipe(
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

/** Each project's checked files or its findings, in the projects' order. Without an engine, that one failure. */
const projectReports = Effect.fn("EffectProjects.reports")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<Result.Result<ReadonlyArray<string>, RepoError>>, never, Repo> {
  const engine = yield* Effect.result(diagnosticsEngine())
  if (Result.isFailure(engine)) return [Result.fail(engine.failure)]
  const width = yield* projectsAtOnce
  return yield* Effect.forEach(files, (file) => Effect.result(checkProject({ engine: engine.success, file })), {
    concurrency: width
  })
})

const checkSourceDirectives = Effect.fn("EffectProjects.directives")(function* (
  sources: ReadonlyArray<string>
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* Effect.forEach(
    sources,
    Effect.fnUntraced(function* (file: string): Effect.fn.Return<void, RepoError> {
      const text = yield* repo.text(repo.join(repo.root, file))
      const unchecked = uncheckedLines(file)(text)
      // The diagnostics ledger checks Effect directives on its own paths.
      const outsideLedger = A.some(diagnosticsLeftOut, (folder) => Str.startsWith(folder)(file))
      const lines = outsideLedger
        ? A.appendAll(unchecked, A.appendAll(diagnosticLines(text), leakingLines(text)))
        : unchecked
      if (A.isReadonlyArrayNonEmpty(lines)) {
        return yield* RepoError.make({
          path: file,
          message: `Remove the directive suppressing Effect diagnostics on line(s) ${A.join(
            A.map(lines, (line) => `${line}`),
            ", "
          )}`
        })
      }
    }),
    { concurrency: 1, discard: true }
  )
})

const typeCheck = Effect.fn("EffectProjects.typeCheck")(function* (
  file: string
): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(
    repo.join(repo.root, "node_modules", ".bin", "tsrs"),
    ["-p", file, "--noEmit", "--pretty", "false"],
    { env: R.singleton("GOMAXPROCS", "2") }
  )
  if (answer.code !== 0) {
    return yield* RepoError.make({
      path: file,
      message: `Type-check exited ${answer.code} for ${file}\n${answer.stdout}${answer.stderr}`
    })
  }
})

// What the compiler prints of a project without checking it. One thread, since the projects run side by side.
const listing = Effect.fn("EffectProjects.listing")(function* ({
  file,
  flags
}: {
  readonly file: string
  readonly flags: ReadonlyArray<string>
}): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  const answer = yield* repo.run(
    repo.join(repo.root, "node_modules", ".bin", "tsrs"),
    ["-p", file, ...flags, "--pretty", "false"],
    { env: R.singleton("RAYON_NUM_THREADS", "1") }
  )
  if (answer.code === 0) return answer.stdout
  // The files are listed after the errors, in their thousands.
  const errors = A.filter(Str.split("\n")(answer.stdout), Str.includes("error TS"))
  return yield* RepoError.make({
    path: file,
    message: `Listing the project's files exited ${answer.code}\n${A.join(errors, "\n")}${answer.stderr}`
  })
})

// The diagnostics engine lists checked source files. It does not promise to list the external
// declarations and default libraries that decide this rule. Ask for the compiler's reasons in one call.
const programFiles = (file: string) => listing({ file, flags: ["--listFilesOnly", "--explainFiles"] })

// The engine reports the files a project names, not those an import brings in, and so does the resolved project. With
// a list of the whole program, the tests' half would answer for each file a test only imports, and refuse it though
// the other half checks it.
const namedFiles = Effect.fn("EffectProjects.namedFiles")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const repo = yield* Repo
  const resolved = yield* listing({ file, flags: ["--showConfig"] })
  const { files } = yield* decodeJsonc(ResolvedProject)(file, resolved)
  const folder = repo.dirname(repo.join(repo.root, file))
  return A.map(files, (named) => repo.relative(repo.resolve(folder, named), repo.root))
})

/** Every file a project of the tests names. Read by both halves, so that each source file is answered for by one. */
const testFiles = Effect.fn("EffectProjects.testFiles")(function* (
  projects: ReadonlyArray<string>
): Effect.fn.Return<HashSet.HashSet<string>, RepoError, Repo> {
  const width = yield* projectsAtOnce
  const named = yield* Effect.forEach(projects, (file) => Effect.result(namedFiles(file)), { concurrency: width })
  // The first project that cannot be read, in the projects' order.
  const read = yield* Effect.fromResult(Result.all(named))
  return HashSet.fromIterable(A.flatten(read))
})

// The compiler prints each file of a project on a line of its own, then, indented, every reason it was loaded for.
const reasonsForDom = (explained: string): ReadonlyArray<string> =>
  pipe(
    Str.split("\n")(explained),
    A.dropWhile((line) => !Str.endsWith(domLibrary)(line)),
    A.drop(1),
    A.takeWhile(Str.startsWith(" "))
  )

const domReference = /^ +Library referenced via '[^']+' from file '(.+)'$/

/** What gave a Worker's project the DOM library: the files that ask for it, none when its own `lib` declares it. */
const undeclaredDom = Effect.fn("EffectProjects.undeclaredDom")(function* (
  file: string
): Effect.fn.Return<ReadonlyArray<string>, RepoError, Repo> {
  const explained = yield* programFiles(file)
  if (!Str.includes(workerTypings)(explained) || !Str.includes(domLibrary)(explained)) return []
  const reasons = reasonsForDom(explained)
  if (A.some(reasons, Str.includes("specified in compilerOptions"))) return []
  const askedBy = A.filterMap(
    reasons,
    Filter.fromPredicateOption((reason) =>
      O.flatMap(Str.match(domReference)(reason), (found) => O.fromUndefinedOr(found[1]))
    )
  )
  return A.isReadonlyArrayNonEmpty(askedBy) ? askedBy : ["a file the compiler did not name"]
})

/** What is wrong with the libraries of the Workers' projects: each project that cannot be listed, then the undeclared. */
const workerLibraryFailures = Effect.fn("EffectProjects.workerLibraries")(function* (
  files: ReadonlyArray<string>
): Effect.fn.Return<ReadonlyArray<RepoError>, never, Repo> {
  const width = yield* projectsAtOnce
  const loaded = yield* Effect.forEach(
    A.filter(files, (file) => file !== nodeConfigurations),
    (file) => undeclaredDom(file).pipe(Effect.map(A.map((askedBy) => ({ file, askedBy }))), Effect.result),
    { concurrency: width }
  )
  const [listed, unlisted] = A.separate(loaded)
  const found = A.flatten(listed)
  if (!A.isReadonlyArrayNonEmpty(found)) return unlisted
  const undeclared = RepoError.make({
    path: found[0].file,
    message: `A Worker's project loads the browser's DOM library without declaring it, so document and window pass its type-check and fail when the Worker runs. Take the file that brings it in out of the project (a test runner's configuration belongs in ${nodeConfigurations}), or declare DOM in the project's lib if its code runs in a browser. Loaded by:\n${A.join(
      A.map(found, ({ file, askedBy }) => `${file}: ${askedBy}`),
      "\n"
    )}`
  })
  return A.append(unlisted, undeclared)
})

/**
 * Fail when a project changes its Effect profile, a rule fires, a TypeScript file has no checked project, or a Worker's
 * project loads the DOM library it does not declare.
 *
 * **Details**
 *
 * With `tests`, the projects are every `tsconfig.test.json`; without it, every other one. A source file that a project
 * of the tests names is answered for by the tests' half, and every other source file by the other half: each half
 * refuses a file it answers for that no project of its own checked, so a file no project checks is always refused.
 *
 * Both halves refuse a changed profile and a project that does not inherit it, since the engine's reports prove
 * nothing under another profile. The half without the tests alone reads every source for a directive that stops the
 * compiler. A project of the scratchpad or of an agent skill has no package task, so its half type-checks it too.
 *
 * @category programs
 */
export const checkEffectProjects = Effect.fn("EffectProjects.check")(function* ({
  tests
}: {
  readonly tests: boolean
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  yield* checkProfile()
  const paths = yield* committedFiles((file) => source.test(file) || project.test(file))
  if (Result.isFailure(paths)) return yield* RepoError.make({ path: ".", message: paths.failure })
  const sources = A.filter(paths.success, (file) => source.test(file) && !isBombadilSpec(file))
  if (!tests) yield* checkSourceDirectives(sources)
  const declarations = yield* Effect.forEach(
    A.filter(paths.success, (file) => project.test(file) && file !== profile),
    Effect.fnUntraced(function* (file: string): Effect.fn.Return<readonly [string, EffectProject], RepoError> {
      const content = yield* repo.text(repo.join(repo.root, file))
      const config = yield* decodeJsonc(EffectProject)(file, content)
      return [file, config]
    }),
    { concurrency: 1 }
  )
  const configs = R.fromEntries(declarations)
  const projects = yield* Effect.filter(
    declarations,
    Effect.fnUntraced(function* (
      declaration: readonly [string, EffectProject]
    ): Effect.fn.Return<boolean, RepoError, Repo> {
      if (isBrowserBootstrap(declaration)) return false
      const [file, config] = declaration
      if (config.compilerOptions?.plugins !== undefined) {
        return yield* RepoError.make({ path: file, message: `Inherit the Effect plugin from ${profile}` })
      }
      if (isSolution(config)) return false
      yield* checkInheritance({ file, configs })
      return true
    }),
    { concurrency: 1 }
  )
  const files = A.map(projects, ([file]) => file)
  const own = A.filter(files, (file) => testProject.test(file) === tests)
  // Every project runs to its end, so one failing project never hides another's findings, nor a Worker's library.
  const libraries = yield* workerLibraryFailures(own)
  const reports = yield* projectReports(own)
  const [checked, undiagnosed] = A.separate(reports)
  const failed = [...libraries, ...undiagnosed]
  if (A.isReadonlyArrayNonEmpty(failed)) {
    const [first] = failed
    return yield* failed.length === 1
      ? first
      : RepoError.make({
          path: first.path,
          message: `${failed.length} checks of ${own.length} Effect diagnostics projects failed.\n\n${A.join(
            A.map(failed, (error) => `${error.path}: ${error.message}`),
            "\n\n"
          )}`
        })
  }
  const covered = HashSet.fromIterable(A.flatten(checked))
  const namedByTests = yield* testFiles(A.filter(files, (file) => testProject.test(file)))
  const answeredFor = A.filter(sources, (file) => HashSet.has(namedByTests, file) === tests)
  const missing = A.filter(answeredFor, (file) => !HashSet.has(covered, file))
  if (A.isReadonlyArrayNonEmpty(missing)) {
    return yield* RepoError.make({
      path: profile,
      message: `No Effect diagnostics project checked:\n${A.join(missing, "\n")}`
    })
  }
  // The workspace and root configuration checks type-check their own projects. These projects have no package task.
  const ordinaryChecks = A.filter(
    own,
    (file) => Str.startsWith(".agents/")(file) || Str.startsWith("scratchpad/")(file)
  )
  yield* Effect.forEach(ordinaryChecks, typeCheck, { concurrency: 2, discard: true })
  yield* Console.log(
    `Effect diagnostics checked ${answeredFor.length} repository TypeScript files across ${own.length} projects`
  )
})

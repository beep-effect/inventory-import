/**
 * `docs model`: the documentation model of the workspace, or of one package, written to the documents' folder of the
 * repository's data, which git ignores (as Effect writes its `jsdocs.json` to its own data folder), with each link
 * that resolves to no record listed by its file and line. A model whose inputs are unchanged is not written again unless `--force` asks.
 *
 * **Details**
 *
 * The one thing not to break: a second run over the same sources writes the same bytes. The records are in the order
 * of the packages' folders and their files, and the time the model was taken is the clock's when its inputs changed,
 * and the time already written when they did not.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import type * as DateTime from "effect/DateTime"
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as Filter from "effect/Filter"
import * as MutableHashMap from "effect/MutableHashMap"
import * as O from "effect/Option"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import type { DocApi, DocLink } from "@beep/doc-model/DocModel.schema"
import { DocLinkResolution, DocModel } from "@beep/doc-model/DocModel.schema"
import { withStatics } from "@beep/schema/SchemaUtils"

import { RepoError } from "../../Cli.errors.ts"
import { Repo } from "../../Repo.service.ts"
import { out } from "../../Report.schema.ts"
import { lineAt } from "../../Sync.rules.ts"
import { $I } from "../../internal/identity.ts"
import { WholeMillis, stopwatch } from "../../internal/time.ts"
import { DocLinkTargets } from "../Laws/DocLaw.schema.ts"
import type { DocExtractorShape, DocPackage } from "./DocExtract.service.ts"
import { DocExtractor, publishedOf } from "./DocExtract.service.ts"

const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))
const outputKey = S.NonEmptyString.pipe(S.annotateKey({ description: "The model's file, from the repository's root" }))

/**
 * What the documentation model's command reports
 *
 * **Details**
 *
 * What `docs model` reports: the compiler input hash written, the model written, the model already current, and each link that resolves to no record.
 *
 * @see {@link ModelFinding.Encoded} for the input alternatives including `Inputs.Encoded` and `Written.Encoded`
 * @category models
 */
export const ModelFinding = S.TaggedUnion({
  Inputs: { output: outputKey },
  Written: {
    output: outputKey,
    packages: countKey("How many packages were read"),
    modules: countKey("How many module records the model holds"),
    records: countKey("How many export, namespace and member records the model holds"),
    links: countKey("How many links the records write"),
    unresolved: countKey("How many of them resolve to no record"),
    millis: WholeMillis.pipe(S.annotateKey({ description: "How long reading and writing took" }))
  },
  Current: {
    output: outputKey
  },
  Unresolved: {
    file: S.NonEmptyString.pipe(S.annotateKey({ description: "The file the link is written in, from the root" })),
    line: S.Int.check(S.isGreaterThanOrEqualTo(1)).pipe(S.annotateKey({ description: "The line, from 1" })),
    raw: S.NonEmptyString.pipe(S.annotateKey({ description: "The link as written" })),
    reason: S.NonEmptyString.pipe(S.annotateKey({ description: "Why it resolves to no record" }))
  }
}).pipe(
  $I.annotate("ModelFinding", { description: "What the documentation model's command reports" }),
  withStatics((schema) => ({
    /**
     * The line each finding prints, every one to standard output: an unresolved link is reported, not refused, until the
     * documentation check refuses it.
     *
     * @category rendering
     */
    modelSentence: schema.match({
      Inputs: ({ output }) => out(`docs model  wrote compiler input hash to ${output}`),
      Written: ({ output, packages, modules, records, links, unresolved, millis }) =>
        out(
          `docs model  ${output} written: ${packages} packages, ${modules} modules, ${records} records, ${links} links (${unresolved} resolve to no record), in ${Math.trunc(Duration.toMillis(millis))} ms`
        ),
      Current: ({ output }) =>
        out(`docs model  ${output} is current: its sources are unchanged (--force writes it again)`),
      Unresolved: ({ file, line, raw, reason }) =>
        out(`  link resolves to no record  ${file}:${line}  ${raw}  ${reason}`)
    })
  }))
)

export type ModelFinding = typeof ModelFinding.Type

export declare namespace ModelFinding {
  /**
   * Narrows `ModelFinding` to records whose `_tag` is `"Inputs"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type Inputs = Extract<ModelFinding, { readonly _tag: "Inputs" }>
  /**
   * The wire representation of the `Inputs` case of `ModelFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Inputs {
    /**
     * The `Inputs` case of `ModelFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Inputs"
      readonly output: string
    }
  }
  /**
   * Narrows `ModelFinding` to records whose `_tag` is `"Written"`.
   *
   * @category models
   */
  export type Written = Extract<ModelFinding, { readonly _tag: "Written" }>
  /**
   * The wire representation of the `Written` case of `ModelFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Written {
    /**
     * The `Written` case of `ModelFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Written"
      readonly output: string
      readonly packages: number
      readonly modules: number
      readonly records: number
      readonly links: number
      readonly unresolved: number
      readonly millis: number
    }
  }
  /**
   * Narrows `ModelFinding` to records whose `_tag` is `"Current"`. Read the decoded payload from `output`.
   *
   * @category models
   */
  export type Current = Extract<ModelFinding, { readonly _tag: "Current" }>
  /**
   * The wire representation of the `Current` case of `ModelFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Current {
    /**
     * The `Current` case of `ModelFinding` in its serialized form, with `output`.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Current"
      readonly output: string
    }
  }
  /**
   * Narrows `ModelFinding` to records whose `_tag` is `"Unresolved"`.
   *
   * @category models
   */
  export type Unresolved = Extract<ModelFinding, { readonly _tag: "Unresolved" }>
  /**
   * The wire representation of the `Unresolved` case of `ModelFinding` is available as `Encoded`.
   *
   * @category models
   */
  export namespace Unresolved {
    /**
     * The `Unresolved` case of `ModelFinding` in its serialized form.
     *
     * @category models
     */
    export interface Encoded {
      readonly _tag: "Unresolved"
      readonly file: string
      readonly line: number
      readonly raw: string
      readonly reason: string
    }
  }
  /**
   * The encoded form accepted by the `ModelFinding` schema.
   *
   * @see {@link ModelFinding} for the schema that distinguishes the cases including `Inputs.Encoded` and `Written.Encoded`
   * @category models
   */
  export type Encoded = Inputs.Encoded | Written.Encoded | Current.Encoded | Unresolved.Encoded
}

/**
 * Where the site's own model is written, apart from the whole workspace's: it holds the published modules alone.
 *
 * @category constants
 */
export const siteModel = ".data/docs/site.json"

/**
 * Where the model of these packages is written, in the documents' folder of the repository's data: `model.json` for
 * the workspace, and for one package its folder with each slash read as `-`.
 *
 * @category getters
 */
export const modelOutput = (packages: O.Option<DocPackage>): string =>
  O.match(packages, {
    onNone: () => ".data/docs/model.json",
    onSome: (pkg) => `.data/docs/${Str.replaceAll("/", "-")(pkg.dir)}.json`
  })

const Stored = S.fromJsonString(
  S.Struct({ inputHash: S.NullOr(S.String), generatedAt: S.optionalKey(S.DateTimeUtcFromString) })
).pipe(
  withStatics((schema) => ({
    decodeOption: S.decodeOption(schema)
  }))
)
type Stored = typeof Stored.Type

// Every link of a record, with the file it is written in.
const linksOf = (api: DocApi.Encoded): ReadonlyArray<readonly [string, DocLink.Encoded]> =>
  A.map([...api.links, ...A.flatMap(api.see, (see) => see.links)], (link) => [api.source.file, link] as const)

/**
 * Each link of a model that resolves to no record, with the line it is on, in the order of the records.
 *
 * @category programs
 */
export const unresolvedFindings = Effect.fn("Docs.model.unresolved")(function* (
  model: DocModel.Encoded
): Effect.fn.Return<ReadonlyArray<ModelFinding>, RepoError, Repo> {
  const repo = yield* Repo
  const texts = MutableHashMap.empty<string, string>()
  const unresolved = A.filterMap(
    [
      ...A.flatMap(model.apis, linksOf),
      ...A.flatMap(model.modules, (module) =>
        A.map(
          [...module.links, ...(module.signatureLinks ?? []), ...A.flatMap(module.see, (tag) => tag.links)],
          (link): readonly [string, DocLink.Encoded] => [module.file, link]
        )
      )
    ],
    Filter.fromPredicateOption(([file, link]) =>
      DocLinkResolution.match(link.resolution, {
        Resolved: () => O.none(),
        Unresolved: ({ reason, candidates }) =>
          O.some({
            file,
            link,
            reason: reason === "Ambiguous" ? `ambiguous: ${A.join(candidates, ", ")}` : "no record of that name"
          })
      })
    )
  )
  return yield* Effect.forEach(
    unresolved,
    Effect.fnUntraced(function* ({ file, link, reason }): Effect.fn.Return<ModelFinding, RepoError> {
      const stored = MutableHashMap.get(texts, file)
      const text = O.isSome(stored) ? stored.value : yield* repo.text(repo.join(repo.root, file))
      MutableHashMap.set(texts, file, text)
      return ModelFinding.cases.Unresolved.make({
        file,
        line: link.range === null ? 1 : lineAt(text)(link.range[0]),
        raw: link.raw,
        reason
      })
    }),
    { concurrency: 1 }
  )
})

/**
 * The options of `docs model`: the one package to read, by its folder or its name, whether to read the published
 * modules alone, and whether to write a model whose sources are unchanged.
 *
 * @category models
 */
export interface ModelOptions {
  readonly package: O.Option<string>
  readonly published?: boolean
  readonly inputsOnly?: boolean
  readonly workspaceInputsOnly?: boolean
  readonly usePreparedInputs?: boolean
  readonly force: boolean
}

const workspaceFingerprint = ".data/docs/workspace.sha256"
const validFingerprint = S.is(S.String.check(S.isPattern(/^[a-f0-9]{64}$/)))

// Other Turbo runs may consume this fingerprint while this run refreshes it.
const writeAtomicText = Effect.fn("Docs.writeAtomicText")(function* ({
  file,
  text
}: {
  readonly file: string
  readonly text: string
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const directory = repo.dirname(file)
  yield* Effect.gen(function* () {
    yield* fs.makeDirectory(directory, { recursive: true })
    const temp = yield* fs.makeTempFileScoped({ directory, prefix: ".docs-" })
    yield* fs.writeFileString(temp, text)
    yield* fs.rename(temp, file)
  }).pipe(
    Effect.scoped,
    Effect.mapError((cause) => RepoError.make({ path: file, message: cause.message }))
  )
})

/** Write the workspace's input fingerprint and prepare each package's inputs and model in one compiler pass. */
const writePackageTargets = Effect.fnUntraced(function* ({
  dir,
  output,
  encoded
}: {
  readonly dir: string
  readonly output: string
  readonly encoded: DocModel.Encoded
}): Effect.fn.Return<void, RepoError, Repo> {
  const repo = yield* Repo
  const targets = A.map(encoded.apis, ({ id, moduleName, apiFqn, apiName, localName, source, twins }) => ({
    id,
    moduleName,
    apiFqn,
    apiName,
    localName,
    source,
    twins
  }))
  const targetJson = yield* S.encodeEffect(DocLinkTargets.pipe(S.toEncoded, S.fromJsonString))(targets).pipe(
    Effect.mapError(RepoError.fromDocModelEncodeError(output))
  )
  yield* repo.write(repo.join(repo.root, dir, ".data/docs/targets.json"), targetJson)
})

const writeModelArtifact = Effect.fnUntraced(function* ({
  path,
  output,
  model
}: {
  readonly path: string
  readonly output: string
  readonly model: DocModel
}): Effect.fn.Return<DocModel.Encoded, RepoError, Repo> {
  const repo = yield* Repo
  const encoded = yield* DocModel.encodeEffect(model).pipe(Effect.mapError(RepoError.fromDocModelEncodeError(output)))
  const json = yield* DocModel.FromJson.encodeEffect(model).pipe(
    Effect.mapError(RepoError.fromDocModelEncodeError(output))
  )
  yield* repo.write(path, `${json}\n`)
  return encoded
})

const prepareOnePackage = Effect.fnUntraced(function* ({
  pkg,
  inputHash,
  extract
}: {
  readonly pkg: DocPackage
  readonly inputHash: string
  readonly extract: (generatedAt: O.Option<DateTime.Utc>) => Effect.Effect<DocModel, RepoError>
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const output = `${pkg.dir}/.data/docs/model.json`
  const fingerprint = `${pkg.dir}/.data/docs/model.sha256`
  const path = repo.join(repo.root, output)
  const targetsPath = repo.join(repo.root, pkg.dir, ".data/docs/targets.json")
  yield* writeAtomicText({ file: repo.join(repo.root, fingerprint), text: inputHash })
  const stored = yield* storedModel({ path, hash: inputHash })
  const targetsReady = yield* repo.exists(targetsPath)
  if (O.isSome(stored) && targetsReady) return
  const generatedAt = O.flatMap(stored, ({ generatedAt }) => O.fromUndefinedOr(generatedAt))
  const model = yield* extract(generatedAt)
  const encoded = yield* writeModelArtifact({ path, output, model })
  yield* writePackageTargets({ dir: pkg.dir, output, encoded })
})

const workspaceInputs = Effect.fnUntraced(function* ({
  options,
  all
}: {
  readonly options: ModelOptions
  readonly all: ReadonlyArray<DocPackage>
}): Effect.fn.Return<ReadonlyArray<ModelFinding>, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  if (
    O.isSome(options.package) ||
    options.published === true ||
    options.inputsOnly === true ||
    options.usePreparedInputs === true
  ) {
    return yield* RepoError.make({
      path: "docs model",
      message: "--workspace-inputs-only is run without package, published or prepared-input options"
    })
  }
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const extractor = yield* DocExtractor
  const hash = yield* extractor.workspaceHash(all)
  yield* writeAtomicText({ file: repo.join(repo.root, workspaceFingerprint), text: hash })
  yield* extractor.laws.preparePackages({
    packages: all,
    workspaceHash: hash,
    onPackage: (prepared) =>
      prepareOnePackage(prepared).pipe(
        Effect.provideService(Repo, repo),
        Effect.provideService(FileSystem.FileSystem, fs)
      )
  })
  return [ModelFinding.cases.Inputs.make({ output: workspaceFingerprint })]
})

/** The packages a model run reads, whether it is one package's own run, and where its model goes. */
interface ModelTarget {
  readonly local: boolean
  readonly one: O.Option<DocPackage>
  readonly chosen: ReadonlyArray<DocPackage>
  readonly output: string
}

/** What `--published` reads: the published modules of every package, so no option may name one or ask for inputs. */
const publishedTarget = ({
  options,
  all
}: {
  readonly options: ModelOptions
  readonly all: ReadonlyArray<DocPackage>
}): Effect.Effect<ModelTarget, RepoError> =>
  O.isSome(options.package) || options.inputsOnly === true || options.usePreparedInputs === true
    ? Effect.fail(
        RepoError.make({
          path: siteModel,
          message:
            "--published reads every package's published modules, so it is run without package or prepared-input options"
        })
      )
    : Effect.succeed({ local: false, one: O.none(), chosen: publishedOf(all), output: siteModel })

/** The package `--package` names, by folder or name, `.` for the one the command runs in; every package without it. */
const targetOf = Effect.fnUntraced(function* ({
  options,
  all
}: {
  readonly options: ModelOptions
  readonly all: ReadonlyArray<DocPackage>
}): Effect.fn.Return<ModelTarget, RepoError, Repo> {
  if (options.published === true) return yield* publishedTarget({ options, all })
  const repo = yield* Repo
  const asked = O.map(options.package, (written) => Str.replace(/\/+$/, "")(Str.replace(/^\.\//, "")(written)))
  const local = O.contains(asked, ".")
  const target = local ? O.some(repo.relative(repo.cwd, repo.root)) : asked
  const one = O.flatMap(target, (written) => A.findFirst(all, (pkg) => pkg.dir === written || pkg.name === written))
  if (O.isSome(asked) && O.isNone(one)) {
    return yield* RepoError.make({
      path: asked.value,
      message: `no package is named ${asked.value}: give a folder under packages/ or apps/ with a package.json and a tsconfig.json, or its name`
    })
  }
  const chosen = O.match(one, { onNone: () => all, onSome: (pkg) => [pkg] })
  const output = local && O.isSome(one) ? `${one.value.dir}/.data/docs/model.json` : modelOutput(one)
  return { local, one, chosen, output }
})

const canUsePreparedPackageFingerprint = Effect.fnUntraced(function* ({
  prepared,
  inputsOnly,
  fingerprint
}: {
  readonly prepared: boolean
  readonly inputsOnly: boolean
  readonly fingerprint: string
}): Effect.fn.Return<boolean, RepoError, Repo> {
  if (!prepared) return false
  if (!inputsOnly) return true
  const repo = yield* Repo
  return yield* repo.exists(repo.join(repo.root, fingerprint))
})

interface ModelInputs {
  readonly options: ModelOptions
  readonly target: ModelTarget
  readonly all: ReadonlyArray<DocPackage>
  readonly fingerprint: string
}

/**
 * The reading a target needs. A package's own run writes the file its documentation laws read, so it prints what they
 * read. Any other model prints every signature.
 */
const readerOf = ({ extractor, target }: { readonly extractor: DocExtractorShape; readonly target: ModelTarget }) =>
  target.local ? extractor.laws : extractor

/** The hash of the model's inputs: the prepared fingerprint, or one read from the packages now. */
const inputHashOf = Effect.fnUntraced(function* ({
  options,
  target,
  all,
  fingerprint
}: ModelInputs): Effect.fn.Return<string, RepoError, Repo | DocExtractor> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const prepared = options.usePreparedInputs === true
  if (prepared && !target.local) {
    return yield* RepoError.make({
      path: target.output,
      message: "--use-prepared-inputs is for the package task and needs --package ."
    })
  }
  const readFingerprint = (file: string) =>
    repo
      .text(repo.join(repo.root, file))
      .pipe(
        Effect.filterOrElse(validFingerprint, () =>
          RepoError.make({ path: file, message: "the prepared documentation fingerprint is not a SHA-256 digest" })
        )
      )
  if (yield* canUsePreparedPackageFingerprint({ prepared, inputsOnly: options.inputsOnly === true, fingerprint })) {
    return yield* readFingerprint(fingerprint)
  }
  const workspaceHash = yield* prepared ? readFingerprint(workspaceFingerprint) : extractor.workspaceHash(all)
  return yield* readerOf({ extractor, target }).inputHash({ packages: target.chosen, workspaceHash })
})

/** Keep the site's compiler programs for a cache miss. Package and fingerprint tasks only need the hash up front. */
const prepareModel = Effect.fnUntraced(function* (input: ModelInputs): Effect.fn.Return<
  {
    readonly inputHash: string
    readonly extract: (generatedAt: O.Option<DateTime.Utc>) => Effect.Effect<DocModel, RepoError>
  },
  RepoError,
  Repo | DocExtractor
> {
  const extractor = yield* DocExtractor
  const { target, options, all } = input
  const packages = target.chosen
  if (O.isNone(target.one) && options.inputsOnly !== true && options.usePreparedInputs !== true) {
    const workspaceHash = yield* extractor.workspaceHash(all)
    // The site's reading is given every package, so that it knows the files it leaves out.
    return yield* options.published === true
      ? extractor.published.prepareWorkspace({ packages: all, workspaceHash })
      : extractor.prepareWorkspace({ packages, workspaceHash })
  }
  const inputHash = yield* inputHashOf(input)
  return {
    inputHash,
    extract: (generatedAt: O.Option<DateTime.Utc>) =>
      readerOf({ extractor, target }).model({ packages, generatedAt, inputHash })
  }
})

/** The model written before, when it was made from the same inputs. */
const storedModel = Effect.fnUntraced(function* ({
  path,
  hash
}: {
  readonly path: string
  readonly hash: string
}): Effect.fn.Return<O.Option<Stored>, RepoError, Repo> {
  const repo = yield* Repo
  const written = (yield* repo.exists(path)) ? yield* Effect.asSome(repo.text(path)) : O.none<string>()
  return written.pipe(
    O.flatMap(Stored.decodeOption),
    O.filter(({ inputHash }) => inputHash === hash)
  )
})

/** One package's own run also writes the link targets its records offer. */
const writeTargets = Effect.fnUntraced(function* ({
  target,
  encoded
}: {
  readonly target: ModelTarget
  readonly encoded: DocModel.Encoded
}): Effect.fn.Return<void, RepoError, Repo> {
  if (!target.local || O.isNone(target.one)) return
  yield* writePackageTargets({ dir: target.one.value.dir, output: target.output, encoded })
})

const hasLocalTargets = (target: ModelTarget): Effect.Effect<boolean, RepoError, Repo> =>
  target.local
    ? O.match(target.one, {
        onNone: () => Effect.succeed(true),
        onSome: (pkg) =>
          Effect.flatMap(Repo, (repo) => repo.exists(repo.join(repo.root, pkg.dir, ".data/docs/targets.json")))
      })
    : Effect.succeed(true)

const isCurrentModel = (input: {
  readonly stored: O.Option<Stored>
  readonly targetsReady: boolean
  readonly options: ModelOptions
}): boolean =>
  O.isSome(input.stored) && input.targetsReady && (!input.options.force || input.options.usePreparedInputs === true)

/** The links a model's records and modules write, see-tags and signatures included. */
const linkCount = (encoded: DocModel.Encoded): number =>
  A.length(A.flatMap(encoded.apis, linksOf)) +
  A.reduce(
    encoded.modules,
    0,
    (count, module) =>
      count +
      module.links.length +
      (module.signatureLinks?.length ?? 0) +
      A.flatMap(module.see, (see) => see.links).length
  )

/**
 * Reads the packages, and writes their model where it is not current.
 *
 * @category programs
 */
export const docsModel = Effect.fn("Docs.model")(function* (
  options: ModelOptions
): Effect.fn.Return<ReadonlyArray<ModelFinding>, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const elapsed = yield* stopwatch
  const all = yield* extractor.packages
  if (options.workspaceInputsOnly === true) return yield* workspaceInputs({ options, all })
  const target = yield* targetOf({ options, all })
  const { chosen, output } = target
  const fingerprint = Str.replace(/\.json$/, ".sha256")(output)
  const { inputHash: hash, extract } = yield* prepareModel({ options, target, all, fingerprint })
  if (options.inputsOnly === true) {
    yield* writeAtomicText({ file: repo.join(repo.root, fingerprint), text: hash })
    return [ModelFinding.cases.Inputs.make({ output: fingerprint })]
  }
  const path = repo.join(repo.root, output)
  const stored = yield* storedModel({ path, hash })
  const targetsReady = yield* hasLocalTargets(target)
  if (isCurrentModel({ stored, targetsReady, options })) return [ModelFinding.cases.Current.make({ output })]
  // A model of unchanged inputs written again keeps the time it was first taken, so its bytes are the same.
  const generatedAt = O.flatMap(stored, ({ generatedAt }) => O.fromUndefinedOr(generatedAt))
  const model = yield* extract(generatedAt)
  const encoded = yield* writeModelArtifact({ path, output, model })
  yield* writeTargets({ target, encoded })
  const unresolved = yield* unresolvedFindings(encoded)
  const millis = yield* elapsed
  return [
    ModelFinding.cases.Written.make({
      output,
      packages: A.length(chosen),
      modules: A.length(encoded.modules),
      records: A.length(encoded.apis),
      links: linkCount(encoded),
      unresolved: A.length(unresolved),
      millis
    }),
    // A page prints a link to a module that is not published as plain text, so the site's model names none of them.
    // The documentation laws read every module and refuse a link that means nothing.
    ...(options.published === true ? [] : unresolved)
  ]
})

/**
 * Read the package's documentation for lookup. Reuse a model only when its current compiler
 * inputs match, and keep the lookup artifact separate from the documentation tasks' outputs.
 *
 * @category programs
 */
export const lookupModel = Effect.fn("Docs.lookupModel")(function* (input: {
  readonly target: DocPackage
  readonly all: ReadonlyArray<DocPackage>
}): Effect.fn.Return<DocModel, RepoError, Repo | DocExtractor | FileSystem.FileSystem> {
  const repo = yield* Repo
  const extractor = yield* DocExtractor
  const file = repo.join(repo.root, input.target.dir, ".data/docs/lookup.json")
  const workspaceHash = yield* extractor.workspaceHash(input.all)
  const prepared = yield* extractor.preparePackage({ package: input.target, workspaceHash })
  const readCurrent = (file: string) =>
    repo
      .text(file)
      .pipe(
        Effect.flatMap(DocModel.FromJson.decodeEffect),
        Effect.option,
        Effect.map(O.filter(({ inputHash }) => O.contains(inputHash, prepared.inputHash)))
      )
  const cached = yield* readCurrent(file)
  if (O.isSome(cached)) return cached.value
  const existing = yield* readCurrent(repo.join(repo.root, modelOutput(O.some(input.target))))
  if (O.isSome(existing)) return existing.value
  const model = yield* prepared.extract(O.none())
  const json = yield* DocModel.FromJson.encodeEffect(model).pipe(
    Effect.mapError(RepoError.fromDocModelEncodeError(file))
  )
  yield* writeAtomicText({ file, text: `${json}\n` })
  return model
})

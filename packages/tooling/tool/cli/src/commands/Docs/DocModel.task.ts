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
import { $I } from "../../internal/identity.ts"
import { WholeMillis, stopwatch } from "../../internal/time.ts"
import { DocLinkTargets } from "../Laws/DocLaw.schema.ts"
import type { DocPackage } from "./DocExtract.service.ts"
import { DocExtractor } from "./DocExtract.service.ts"

const countKey = (description: string) => S.Int.check(S.isGreaterThanOrEqualTo(0)).pipe(S.annotateKey({ description }))
const outputKey = S.NonEmptyString.pipe(S.annotateKey({ description: "The model's file, from the repository's root" }))

/**
 * What the documentation model's command reports
 *
 * **Details**
 *
 * What `docs model` reports: the model written, the model already current, and each link that resolves to no record.
 *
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
   * @category models
   */
  export type Encoded = Inputs.Encoded | Written.Encoded | Current.Encoded | Unresolved.Encoded
}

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

// Every link of a record, with the file it is written in.
const linksOf = (api: DocApi.Encoded): ReadonlyArray<readonly [string, DocLink.Encoded]> =>
  A.map([...api.links, ...A.flatMap(api.see, (see) => see.links)], (link) => [api.source.file, link] as const)

// The line, from 1, of an offset in a text.
const lineAt =
  (text: string) =>
  (offset: number): number =>
    A.length(Str.split(Str.slice(0, offset)(text), "\n"))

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
 * The options of `docs model`: the one package to read, by its folder or its name, and whether to write a model whose
 * sources are unchanged.
 *
 * @category models
 */
export interface ModelOptions {
  readonly package: O.Option<string>
  readonly inputsOnly?: boolean
  readonly workspaceInputsOnly?: boolean
  readonly usePreparedInputs?: boolean
  readonly force: boolean
}

const workspaceFingerprint = ".data/docs/workspace.sha256"
const validFingerprint = S.is(S.String.check(S.isPattern(/^[a-f0-9]{64}$/)))

// Other Turbo runs may consume this fingerprint while this run refreshes it.
const writeFingerprint = Effect.fn("Docs.writeFingerprint")(function* ({
  file,
  hash
}: {
  readonly file: string
  readonly hash: string
}): Effect.fn.Return<void, RepoError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const fs = yield* FileSystem.FileSystem
  const directory = repo.dirname(file)
  yield* Effect.gen(function* () {
    yield* fs.makeDirectory(directory, { recursive: true })
    const temp = yield* fs.makeTempFileScoped({ directory, prefix: ".fingerprint-" })
    yield* fs.writeFileString(temp, hash)
    yield* fs.rename(temp, file)
  }).pipe(
    Effect.scoped,
    Effect.mapError((cause) => RepoError.make({ path: file, message: cause.message }))
  )
})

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
  if (options.workspaceInputsOnly === true) {
    if (O.isSome(options.package) || options.inputsOnly === true || options.usePreparedInputs === true) {
      return yield* RepoError.make({
        path: "docs model",
        message: "--workspace-inputs-only is run without package or prepared-input options"
      })
    }
    const hash = yield* extractor.workspaceHash(all)
    yield* writeFingerprint({ file: repo.join(repo.root, workspaceFingerprint), hash })
    return [ModelFinding.cases.Inputs.make({ output: workspaceFingerprint })]
  }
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
  const path = repo.join(repo.root, output)
  const prepared = options.usePreparedInputs === true
  if (prepared && !local) {
    return yield* RepoError.make({
      path: output,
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
  const fingerprint = Str.replace(/\.json$/, ".sha256")(output)
  const inputsOnly = options.inputsOnly === true
  const hash =
    prepared && !inputsOnly
      ? yield* readFingerprint(fingerprint)
      : yield* Effect.flatMap(
          prepared ? readFingerprint(workspaceFingerprint) : extractor.workspaceHash(all),
          (workspaceHash) => extractor.inputHash({ packages: chosen, workspaceHash })
        )
  if (inputsOnly) {
    yield* writeFingerprint({ file: repo.join(repo.root, fingerprint), hash })
    return [ModelFinding.cases.Inputs.make({ output: fingerprint })]
  }
  const present = yield* repo.exists(path)
  const written = present ? yield* Effect.asSome(repo.text(path)) : O.none<string>()
  const stored = written.pipe(
    O.flatMap(Stored.decodeOption),
    O.filter(({ inputHash }) => inputHash === hash)
  )
  if (O.isSome(stored) && !options.force) {
    return [ModelFinding.cases.Current.make({ output })]
  }
  // A model of unchanged inputs written again keeps the time it was first taken, so its bytes are the same.
  const generatedAt = O.flatMap(stored, ({ generatedAt }) => O.fromUndefinedOr(generatedAt))
  const model = yield* extractor.model({ packages: chosen, generatedAt, inputHash: hash })
  const encoded = yield* DocModel.encodeEffect(model).pipe(Effect.mapError(RepoError.fromDocModelEncodeError(output)))
  const json = yield* DocModel.FromJson.encodeEffect(model).pipe(
    Effect.mapError(RepoError.fromDocModelEncodeError(output))
  )
  yield* repo.write(path, `${json}\n`)
  if (local && O.isSome(one)) {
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
    yield* repo.write(repo.join(repo.root, one.value.dir, ".data/docs/targets.json"), targetJson)
  }
  const unresolved = yield* unresolvedFindings(encoded)
  const millis = yield* elapsed
  const links =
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
  return [
    ModelFinding.cases.Written.make({
      output,
      packages: A.length(chosen),
      modules: A.length(encoded.modules),
      records: A.length(encoded.apis),
      links,
      unresolved: A.length(unresolved),
      millis
    }),
    ...unresolved
  ]
})

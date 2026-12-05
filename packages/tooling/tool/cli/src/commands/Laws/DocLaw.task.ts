/**
 * Package tasks cache findings from the documentation model. A workspace task compares the combined findings
 * with the ledger and its history.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import * as Str from "effect/String"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { DocModel } from "@beep/doc-model/DocModel.schema"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { checkRun } from "../Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../Check/CheckSummary.schema.ts"
import type { HostBudget } from "../Check/HostBudget.service.ts"
import { fixSource } from "../Docs/DocFix.rules.ts"
import { linkResolver } from "../Docs/DocLinks.rules.ts"
import { leadFindings } from "./DocAnnotationLeads.check.ts"
import { categoryFindings, categoryRules } from "./DocCategories.check.ts"
import type { DocLaw } from "./DocLaw.data.ts"
import { docChecks, docLawNames } from "./DocLaw.data.ts"
import type { DocPlace } from "./DocLaw.schema.ts"
import { DocLinkTargets, DocPackageFindings } from "./DocLaw.schema.ts"
import { ledgerAgainst, ledgerOnMain, ledgerShard, readLedger, writeLedger } from "./internal/ledger.ts"

const modelWorkspaces = Effect.fn("DocLaw.modelWorkspaces")(function* (): Effect.fn.Return<
  ReadonlyArray<Workspace>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const packages = yield* repo.workspaces
  const workspaces = yield* Effect.filter(packages, (pkg) => repo.exists(repo.join(pkg.dir, "tsconfig.json")), {
    concurrency: 8
  })
  const missing = A.filter(workspaces, (pkg) => !R.has(pkg.manifest.scripts, "docs:model"))
  if (A.isReadonlyArrayNonEmpty(missing)) {
    return yield* RepoError.make({
      path: "package.json",
      message: `missing docs:model in ${A.join(
        A.map(missing, (pkg) => repo.relative(pkg.dir, repo.root)),
        ", "
      )}`
    })
  }
  return workspaces
})

const findingsPath = (law: DocLaw) => `.data/docs/${law}.json`

const readArtifact = <Sch extends S.Constraint>(schema: Sch) =>
  Effect.fn("DocLaw.readArtifact")(function* (
    path: string
  ): Effect.fn.Return<Sch["Type"], RepoError, Repo | Sch["DecodingServices"]> {
    const repo = yield* Repo
    if (!(yield* repo.exists(path))) {
      return yield* RepoError.make({
        path,
        message: `missing documentation artifact ${repo.relative(path, repo.root)}. Run the workspace documentation law to rebuild its package artifacts`
      })
    }
    return yield* repo.json(schema)(path)
  })

const categoryKey = (rule: (typeof categoryRules)[number]) => (file: string) => `${file}#@${rule}`

const maintenancePlaces = Effect.fn("DocLaw.maintenancePlaces")(function* ({
  law,
  model
}: {
  readonly law: "doc-categories" | "doc-annotation-leads"
  readonly model: DocModel.Encoded
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const repo = yield* Repo
  const decoded = yield* S.decodeEffect(DocModel)(model).pipe(
    Effect.mapError((cause) => RepoError.make({ path: ".data/docs/model.json", message: cause.message }))
  )
  if (law === "doc-annotation-leads") {
    return A.flatMap(decoded.apis, (api) => {
      const { file, range } = api.source
      return A.map(leadFindings(api), ({ message }) => ({
        file,
        key: file,
        offset: range[0],
        message: `${api.apiFqn}: ${message}`
      }))
    })
  }
  const written = A.flatMap(decoded.apis, (api) => {
    const { file, range } = api.source
    return A.map(categoryFindings(api), ({ rule, message }) => ({
      file,
      key: categoryKey(rule)(file),
      offset: range[0],
      message: `${api.apiFqn}: ${message}`
    }))
  })
  const documentedTwins = A.filter(decoded.apis, (api) => A.some(api.twins, (twin) => twin.hasBlock))
  const hashes = R.fromEntries(A.map(decoded.modules, ({ file, hash }) => [file, hash] as const))
  const twins = yield* Effect.forEach(
    R.toEntries(A.groupBy(documentedTwins, (api) => api.source.file)),
    Effect.fnUntraced(function* ([file, records]): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError> {
      const path = repo.join(repo.root, file)
      const source = yield* repo.text(path)
      const hash = yield* repo.sha256(new TextEncoder().encode(source))
      if (hash !== hashes[file]) return yield* RepoError.make({ path, message: "Source changed since extraction" })
      const plan = fixSource({ kind: "categories", file, source, records })
      if (O.isSome(plan.problem)) return yield* RepoError.make({ path, message: plan.problem.value })
      return A.map(plan.leftTwins, (place) => ({ ...place, file, key: categoryKey("twin-words")(file) }))
    }),
    { concurrency: 1 }
  )
  return [...written, ...A.flatten(twins)]
})

const placesOf = Effect.fn("DocLaw.places")(function* (input: {
  readonly law: DocLaw
  readonly model: DocModel.Encoded
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const { law, model } = input
  if (law === "doc-categories" || law === "doc-annotation-leads") return yield* maintenancePlaces({ law, model })
  const repo = yield* Repo
  const check = yield* docChecks[law]
  if (
    law === "doc-links" &&
    (A.some(model.modules, (m) => A.isReadonlyArrayNonEmpty(m.signatureLinks ?? [])) ||
      A.some(
        [...model.modules, ...model.apis],
        (b) => A.isReadonlyArrayNonEmpty(b.links) || A.isReadonlyArrayNonEmpty(b.see)
      ))
  ) {
    const workspaces = yield* modelWorkspaces()
    const indexes = yield* Effect.forEach(
      workspaces,
      (pkg) => readArtifact(DocLinkTargets)(repo.join(pkg.dir, ".data/docs/targets.json")),
      { concurrency: 8 }
    )
    const resolve = linkResolver(A.flatten(indexes))
    const linked =
      <B extends Pick<DocModel.Encoded["modules"][number], "moduleName" | "links" | "see">>(b: B) =>
      (namespacePath: ReadonlyArray<string>) => {
        const here = resolve({ moduleName: b.moduleName, namespacePath })
        const link = (item: B["links"][number]) => ({ ...item, resolution: here(item) })
        return {
          ...b,
          links: A.map(b.links, link),
          see: A.map(b.see, (see) => ({ ...see, links: A.map(see.links, link) }))
        }
      }
    return check({
      ...model,
      modules: A.map(model.modules, (b) => ({
        ...linked(b)([]),
        signatureLinks: A.map(b.signatureLinks ?? [], (link) => ({
          ...link,
          resolution: resolve({ moduleName: b.moduleName, namespacePath: [] })(link)
        }))
      })),
      apis: A.map(model.apis, (b) => linked(b)(b.namespacePath))
    })
  }
  return check(model)
})

const readPackageModel = Effect.fn("DocLaw.readModel")(function* (): Effect.fn.Return<
  DocModel.Encoded,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  return yield* readArtifact(S.toEncoded(DocModel))(repo.join(repo.cwd, ".data/docs/model.json"))
})

/** One law's findings of the package it runs in, from its model: written beside it for turbo to keep, and printed. */
const extracted = Effect.fn("DocLaw.extracted")(function* (input: {
  readonly law: DocLaw
  readonly model: DocModel.Encoded
  readonly list: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const { law, model, list } = input
  const repo = yield* Repo
  const found = yield* placesOf({ law, model })
  const findings = DocPackageFindings.make({ files: A.map(model.modules, (module) => module.file), places: found })
  const { places } = findings
  const lines = list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []
  const path = repo.join(repo.cwd, findingsPath(law))
  const json = yield* S.encodeEffect(S.fromJsonString(DocPackageFindings))(findings).pipe(
    Effect.mapError((cause) => RepoError.make({ path, message: cause.message }))
  )
  yield* repo.write(path, `${json}\n`)
  return [...lines, out(`${law}: extracted ${A.length(places)} places`)]
})

const cachedFindings = Effect.fn("DocLaw.cachedFindings")(function* (
  law: DocLaw
): Effect.fn.Return<DocPackageFindings, RepoError, Repo> {
  const repo = yield* Repo
  const packages = yield* modelWorkspaces()
  const findings = yield* Effect.forEach(
    packages,
    (pkg) => readArtifact(DocPackageFindings)(repo.join(pkg.dir, findingsPath(law))),
    { concurrency: 8 }
  )
  return DocPackageFindings.make({
    files: A.flatMap(findings, (pkg) => pkg.files),
    places: A.flatMap(findings, (pkg) => pkg.places)
  })
})

const shardsOf = (law: DocLaw) => (law === "doc-categories" ? A.map(categoryRules, (rule) => `${law}-${rule}`) : [law])

const compareShard = Effect.fn("DocLaw.compareShard")(function* (input: {
  readonly name: string
  readonly findings: DocPackageFindings
  readonly write: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const { name, findings, write } = input
  const shard = ledgerShard(name)
  const { files, places } = findings
  const byKey = A.groupBy(places, (place) => place.key)
  const counts = R.map(byKey, A.length)
  if (write) {
    yield* writeLedger({ shard, ledger: counts })
    return [out(`${name}: wrote ${A.length(places)} places`)]
  }
  const read = yield* readLedger(shard)
  if (Result.isFailure(read)) return [err(read.failure)]
  const ledger = read.success
  const keys = A.sort(A.dedupe([...R.keys(ledger), ...R.keys(counts)]), Order.String)
  const changes = A.flatMap(keys, (key) => {
    const held = ledger[key] ?? 0
    const found = counts[key] ?? 0
    return held === found
      ? []
      : [
          err(
            `${key}  ledger holds ${held}, found ${found}: ${found < held ? "lower the ledger" : "fix the new places"}`
          ),
          ...A.map(byKey[key] ?? [], (p) => err(`  ${p.offset}: ${p.message}`))
        ]
  })
  const history = yield* ledgerAgainst({
    path: shard,
    now: ledger,
    files,
    ...(name === "doc-tags" ? { keySeparator: "#@" } : {})
  })
  return [...changes, ...A.map(history, err), out(`${name}: ${A.length(places)} places`)]
})

const findingsOf = (law: DocLaw) =>
  Effect.fn("DocLaw.check")(function* (options: {
    readonly local: boolean
    readonly write: boolean
    readonly list: boolean
  }): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
    const shards = shardsOf(law)
    if (
      options.write &&
      (options.local ||
        (yield* Effect.map(
          Effect.findFirst(shards, (name) => ledgerOnMain(ledgerShard(name))),
          O.isSome
        )))
    ) {
      return [err(`${law}: the initial ledger can only be written for the whole workspace before main holds it`)]
    }
    if (options.local) {
      const model = yield* readPackageModel()
      return yield* extracted({ law, model, list: options.list })
    }
    const findings = yield* cachedFindings(law)
    const { files, places } = findings
    const lines = options.list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []
    const compared = yield* Effect.forEach(
      shards,
      (name) => {
        const forShard =
          law === "doc-categories"
            ? DocPackageFindings.make({
                files,
                places: A.map(
                  A.filter(places, (place) => Str.endsWith(`#@${Str.slice(law.length + 1)(name)}`)(place.key)),
                  (place) => ({ ...place, key: place.file })
                )
              })
            : findings
        return compareShard({ name, findings: forShard, write: options.write })
      },
      { concurrency: 1 }
    )
    return [...lines, ...A.flatten(compared)]
  })

/**
 * Checks the ledger for each selected law from the package findings restored by Turbo.
 *
 * @category programs
 */
export const documentationLedgers = Effect.fn("DocLaw.workspace")(function* (flags: {
  readonly law: O.Option<DocLaw>
  readonly write: boolean
  readonly list: boolean
}): Effect.fn.Return<void, CheckFailed | RepoError, Repo> {
  const print = emit((line: Line) => line)
  if (flags.write && O.isNone(flags.law)) {
    yield* print([err("doc-ledgers: give one documentation law when writing its initial ledger")])
    return
  }
  const laws = O.match(flags.law, { onNone: () => docLawNames, onSome: A.of })
  const findings = yield* Effect.forEach(laws, (law) => findingsOf(law)({ ...flags, local: false }), { concurrency: 1 })
  yield* print(A.flatten(findings))
})

/**
 * Extracts every documentation law's findings of the package it runs in, in one start of the CLI: the package's model is
 * read once and each law writes its own findings file beside it, as `laws <law> --local` does for one. Each law prints
 * under its own name, and the run fails when any law could not extract, after every other law has had its turn.
 *
 * @category programs
 */
export const documentationFindings = Effect.fn("DocLaw.findings")(function* (flags: {
  readonly list: boolean
}): Effect.fn.Return<void, CheckFailed, Repo> {
  const model = yield* Effect.result(readPackageModel())
  const each = yield* Effect.forEach(
    docLawNames,
    (law) =>
      Effect.fromResult(model).pipe(
        Effect.flatMap((read) => extracted({ law, model: read, list: flags.list })),
        Effect.catchTag("RepoError", (failure) => Effect.succeed([err(`${law}: ${failure.message}`)]))
      ),
    { concurrency: 1 }
  )
  yield* emit((line: Line) => line)(A.flatten(each))
})

/**
 * Checks the workspace ledger after package extraction, or runs an explicit read or write.
 *
 * @category programs
 */
export const documentationLaw = (law: DocLaw) =>
  Effect.fn("DocLaw.run")(function* (flags: {
    readonly local: boolean
    readonly write: boolean
    readonly list: boolean
  }): Effect.fn.Return<
    void,
    CheckFailed | CheckRunFailed | RepoError,
    Repo | HostBudget | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
  > {
    if (flags.local) {
      yield* Effect.flatMap(
        findingsOf(law)(flags),
        emit((line: Line) => line)
      )
    } else {
      yield* modelWorkspaces()
      yield* checkRun(["turbo", "run", "doc-findings"])
      yield* documentationLedgers({ ...flags, law: O.some(law) })
    }
  })

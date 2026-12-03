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
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { checkRun } from "../Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../Check/CheckSummary.schema.ts"
import { HostBudget } from "../Check/HostBudget.service.ts"
import { linkResolver } from "../Docs/DocLinks.rules.ts"
import { DocModel } from "../Docs/DocModel.schema.ts"
import { docBlocks } from "./DocBlocks.check.ts"
import type { DocPlace } from "./DocLaw.schema.ts"
import { DocLinkTargets, DocPackageFindings } from "./DocLaw.schema.ts"
import { docLayout } from "./DocLayout.check.ts"
import { docLinks } from "./DocLinks.check.ts"
import { docOverloads } from "./DocOverloads.check.ts"
import { docTags } from "./DocTags.check.ts"
import { ledgerAgainst, ledgerOnMain, ledgerShard, readLedger, writeLedger } from "./internal/ledger.ts"

const checks = {
  "doc-blocks": docBlocks,
  "doc-layout": docLayout,
  "doc-links": docLinks,
  "doc-overloads": docOverloads,
  "doc-tags": docTags
}

/** The documentation laws that have package findings and a workspace ledger. */
export const docLawNames: ReadonlyArray<DocLaw> = R.keys(checks)

/** A documentation law that contributes to the workspace ledger gate. */
export type DocLaw = keyof typeof checks

const modelWorkspaces = Effect.fn("DocLaw.modelWorkspaces")(function* (): Effect.fn.Return<
  ReadonlyArray<Workspace>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const workspaces = yield* Effect.filter(
    yield* repo.workspaces,
    (pkg) => repo.exists(repo.join(pkg.dir, "tsconfig.json")),
    { concurrency: 8 }
  )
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

const placesOf = Effect.fn("DocLaw.places")(function* (input: {
  readonly law: DocLaw
  readonly model: DocModel.Encoded
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const { law, model } = input
  const repo = yield* Repo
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
    return docLinks({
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
  return checks[law](model)
})

const readModel = Effect.fn("DocLaw.readModel")(function* (
  law: DocLaw
): Effect.fn.Return<DocPackageFindings, RepoError, Repo> {
  const repo = yield* Repo
  const output = repo.join(repo.cwd, ".data/docs/model.json")
  const model = yield* readArtifact(S.toEncoded(DocModel))(output)
  return DocPackageFindings.make({
    files: A.map(model.modules, (module) => module.file),
    places: yield* placesOf({ law, model })
  })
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

const findingsOf = (law: DocLaw) =>
  Effect.fn("DocLaw.check")(function* (options: {
    readonly local: boolean
    readonly write: boolean
    readonly list: boolean
  }): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
    const repo = yield* Repo
    const shard = ledgerShard(law)
    if (options.write && (options.local || (yield* ledgerOnMain(shard)))) {
      return [err(`${law}: the initial ledger can only be written for the whole workspace before main holds it`)]
    }
    const findings = options.local ? yield* readModel(law) : yield* cachedFindings(law)
    const { files, places } = findings
    const lines = options.list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []
    if (options.local) {
      const path = repo.join(repo.cwd, findingsPath(law))
      const json = yield* S.encodeEffect(S.fromJsonString(DocPackageFindings))(findings).pipe(
        Effect.mapError((cause) => RepoError.make({ path, message: cause.message }))
      )
      yield* repo.write(path, `${json}\n`)
      return [...lines, out(`${law}: extracted ${A.length(places)} places`)]
    }
    const byKey = A.groupBy(places, (place) => place.key)
    const counts = R.map(byKey, A.length)
    if (options.write) {
      yield* writeLedger({ shard, ledger: counts })
      return [...lines, out(`${law}: wrote ${A.length(places)} places`)]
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
      ...(law === "doc-tags" ? { keySeparator: "#@" } : {})
    })
    return [...lines, ...changes, ...A.map(history, err), out(`${law}: ${A.length(places)} places`)]
  })

/** Checks the ledger for each selected law from the package findings restored by Turbo. */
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

/** Checks the workspace ledger after package extraction, or runs an explicit read or write. */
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
      yield* checkRun(["turbo", "run", `${law}:check`])
      yield* documentationLedgers({ ...flags, law: O.some(law) })
    }
  }, Effect.provide(HostBudget.layer))

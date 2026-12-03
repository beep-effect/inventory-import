/**
 * The documentation laws read the model once per package and compare each count to its package's ledger.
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

import type { CheckFailed, RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { checkRun } from "../Check/CheckRunner.task.ts"
import type { CheckRunFailed } from "../Check/CheckSummary.schema.ts"
import { HostBudget } from "../Check/HostBudget.service.ts"
import { DocExtractor, DocExtractorLive } from "../Docs/DocExtract.service.ts"
import { linkResolver } from "../Docs/DocLinks.rules.ts"
import { DocModel } from "../Docs/DocModel.schema.ts"
import { docsModel, modelOutput } from "../Docs/DocModel.task.ts"
import { docBlocks } from "./DocBlocks.check.ts"
import type { DocPlace } from "./DocLaw.schema.ts"
import { DocLinkTargets } from "./DocLaw.schema.ts"
import { docLayout } from "./DocLayout.check.ts"
import { docLinks } from "./DocLinks.check.ts"
import { docOverloads } from "./DocOverloads.check.ts"
import { docTags } from "./DocTags.check.ts"
import { ledgerAgainst, ledgerOnMain, ledgerShard, readLedger, writeLedger } from "./internal/ledger.ts"

const checks = {
  "doc-blocks": docBlocks,
  "doc-layout": docLayout,
  "doc-tags": docTags,
  "doc-links": docLinks,
  "doc-overloads": docOverloads
}

const placesOf = Effect.fn("DocLaw.places")(function* (input: {
  readonly law: keyof typeof checks
  readonly model: DocModel.Encoded
  readonly local: boolean
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const { law, model, local } = input
  const repo = yield* Repo
  if (
    law === "doc-links" &&
    local &&
    (A.some(model.modules, (m) => A.isReadonlyArrayNonEmpty(m.signatureLinks ?? [])) ||
      A.some(
        [...model.modules, ...model.apis],
        (b) => A.isReadonlyArrayNonEmpty(b.links) || A.isReadonlyArrayNonEmpty(b.see)
      ))
  ) {
    const workspaces = yield* repo.workspaces
    const indexes = yield* Effect.forEach(
      workspaces,
      Effect.fnUntraced(function* (pkg: Workspace): Effect.fn.Return<DocLinkTargets, RepoError> {
        const path = repo.join(pkg.dir, ".data/docs/targets.json")
        return (yield* repo.exists(repo.join(pkg.dir, "tsconfig.json"))) ? yield* repo.json(DocLinkTargets)(path) : []
      }),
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

/** Reads one law's findings from the workspace model or its package's cached extract. */
const findingsOf = (law: keyof typeof checks) =>
  Effect.fn("DocLaw.check")(function* (options: {
    readonly local: boolean
    readonly write: boolean
    readonly list: boolean
  }): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo | DocExtractor> {
    const repo = yield* Repo
    const shard = ledgerShard(law)
    if (options.write && (options.local || (yield* ledgerOnMain(shard)))) {
      return [err(`${law}: the initial ledger can only be written for the whole workspace before main holds it`)]
    }
    const output = options.local
      ? repo.join(repo.cwd, ".data/docs/model.json")
      : repo.join(repo.root, modelOutput(O.none()))
    if (!options.local) yield* docsModel({ package: O.none(), force: false })
    const model = yield* repo.json(S.toEncoded(DocModel))(output)
    const places: ReadonlyArray<DocPlace.Encoded> = yield* placesOf({ law, model, local: options.local })
    const counts = R.map(
      A.groupBy(places, (place) => place.key),
      (group) => group.length
    )
    const lines = options.list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []
    if (options.write) {
      yield* writeLedger({ shard, ledger: counts })
      return [...lines, out(`${law}: wrote ${places.length} places`)]
    }
    const read = yield* readLedger(shard)
    if (Result.isFailure(read)) return [err(read.failure)]
    const prefix = `${repo.relative(repo.cwd, repo.root)}/`
    const ledger = R.filter(read.success, (_, key) => !options.local || Str.startsWith(prefix)(key))
    const files = A.map(model.modules, (module) => module.file)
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
            ...A.map(
              A.filter(places, (p) => p.key === key),
              (p) => err(`  ${p.offset}: ${p.message}`)
            )
          ]
    })
    const history = yield* ledgerAgainst({
      path: shard,
      now: ledger,
      files: [...files, ...A.filter(keys, (key) => A.some(files, (file) => Str.startsWith(`${file}#@`)(key)))]
    })
    return [...lines, ...changes, ...A.map(history, err), out(`${law}: ${places.length} places`)]
  }, Effect.provide(DocExtractorLive))

/** Runs a workspace law through the package cache or reads its findings for the ledger. */
export const documentationLaw = (law: keyof typeof checks) =>
  Effect.fn("DocLaw.run")(function* (flags: {
    readonly local: boolean
    readonly write: boolean
    readonly list: boolean
  }): Effect.fn.Return<
    void,
    CheckFailed | CheckRunFailed | RepoError,
    Repo | HostBudget | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
  > {
    if (flags.local || flags.write || flags.list) {
      yield* Effect.flatMap(
        findingsOf(law)(flags),
        emit((line: Line) => line)
      )
    } else {
      yield* checkRun(["turbo", "run", `${law}:check`])
    }
  }, Effect.provide(HostBudget.layer))

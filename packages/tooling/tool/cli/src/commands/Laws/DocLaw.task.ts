/**
 * The documentation laws over the models the shared TypeScript pass writes, one a package. One process reads every
 * package's model and holds each law at none, since no documentation law has a ledger; a package that cannot be read
 * fails under its own name and hides no other package's places. A package's own findings are extracted by themselves
 * for a person at a terminal.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import type * as Scope from "effect/Scope"
import type * as ChildProcessSpawner from "effect/process/ChildProcessSpawner"

import { DocModel } from "@beep/doc-model/DocModel.schema"

import type { CheckFailed } from "../../Cli.errors.ts"
import { RepoError } from "../../Cli.errors.ts"
import type { Workspace } from "../../Repo.service.ts"
import { Repo } from "../../Repo.service.ts"
import type { Line } from "../../Report.schema.ts"
import { emit, err, out } from "../../Report.schema.ts"
import { docModelsTask } from "../../Turbo.schema.ts"
import type { TurboCache } from "../Cache/TurboCache.service.ts"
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

/** Every package that compiles, and so has a documentation model. */
const modelWorkspaces = Effect.fn("DocLaw.modelWorkspaces")(function* (): Effect.fn.Return<
  ReadonlyArray<Workspace>,
  RepoError,
  Repo
> {
  const repo = yield* Repo
  const packages = yield* repo.workspaces
  return yield* Effect.filter(packages, (pkg) => repo.exists(repo.join(pkg.dir, "tsconfig.json")), { concurrency: 8 })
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
        root: repo.root,
        message: `missing documentation artifact ${repo.relative(path, repo.root)}. Run bun run beep docs model --workspace-inputs-only to write it`
      })
    }
    return yield* repo.json(schema)(path)
  })

/** What a link means from the place it is written in, over the records of every package. */
type ResolveLink = ReturnType<typeof linkResolver>

/** What the laws read of one package: its model as written, and the same model decoded, once for all who ask. */
interface PackageReading {
  readonly model: DocModel.Encoded
  readonly decoded: Effect.Effect<DocModel, RepoError>
}

const readPackage = Effect.fn("DocLaw.readPackage")(function* (
  dir: string
): Effect.fn.Return<PackageReading, RepoError, Repo> {
  const repo = yield* Repo
  const path = repo.join(dir, ".data/docs/model.json")
  const model = yield* readArtifact(S.toEncoded(DocModel))(path)
  const decoded = yield* Effect.cached(
    DocModel.decodeEffect(model).pipe(
      Effect.mapError((cause) => RepoError.make({ path, root: repo.root, message: cause.message }))
    )
  )
  return { model, decoded }
})

/** The link targets of every package, read once: a link may name a record of any of them. */
const workspaceLinks = Effect.fn("DocLaw.workspaceLinks")(function* (): Effect.fn.Return<ResolveLink, RepoError, Repo> {
  const repo = yield* Repo
  const workspaces = yield* modelWorkspaces()
  const indexes = yield* Effect.forEach(
    workspaces,
    (pkg) => readArtifact(DocLinkTargets)(repo.join(pkg.dir, ".data/docs/targets.json")),
    { concurrency: 8 }
  )
  return linkResolver(A.flatten(indexes))
})

const categoryKey = (rule: (typeof categoryRules)[number]) => (file: string) => `${file}#@${rule}`

const maintenancePlaces = Effect.fn("DocLaw.maintenancePlaces")(function* ({
  law,
  reading
}: {
  readonly law: "doc-categories" | "doc-annotation-leads"
  readonly reading: PackageReading
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const repo = yield* Repo
  const decoded = yield* reading.decoded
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
  const hashes = R.fromIterableWith(decoded.modules, ({ file, hash }) => [file, hash] as const)
  const twins = yield* Effect.forEach(
    R.toEntries(A.groupBy(documentedTwins, (api) => api.source.file)),
    Effect.fnUntraced(function* ([file, records]): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError> {
      const path = repo.join(repo.root, file)
      const source = yield* repo.text(path)
      const hash = yield* repo.sha256(new TextEncoder().encode(source))
      if (hash !== hashes[file])
        return yield* RepoError.make({ path, root: repo.root, message: "Source changed since extraction" })
      const plan = fixSource({ kind: "categories", file, source, records })
      if (O.isSome(plan.problem)) return yield* RepoError.make({ path, root: repo.root, message: plan.problem.value })
      return A.map(plan.leftTwins, (place) => ({ ...place, file, key: categoryKey("twin-words")(file) }))
    }),
    { concurrency: 1 }
  )
  return [...written, ...A.flatten(twins)]
})

/** The places one law finds in one package. `links` is asked only for a package that writes a link. */
const placesOf = Effect.fn("DocLaw.places")(function* (input: {
  readonly law: DocLaw
  readonly reading: PackageReading
  readonly links: Effect.Effect<ResolveLink, RepoError, Repo>
}): Effect.fn.Return<ReadonlyArray<DocPlace.Encoded>, RepoError, Repo> {
  const { law, reading } = input
  if (law === "doc-categories" || law === "doc-annotation-leads") return yield* maintenancePlaces({ law, reading })
  const { model } = reading
  const check = yield* docChecks[law]
  if (
    law === "doc-links" &&
    (A.some(model.modules, (m) => A.isReadonlyArrayNonEmpty(m.signatureLinks ?? [])) ||
      A.some(
        [...model.modules, ...model.apis],
        (b) => A.isReadonlyArrayNonEmpty(b.links) || A.isReadonlyArrayNonEmpty(b.see)
      ))
  ) {
    const resolve = yield* input.links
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

/** One law's findings of the package it runs in, from its model: written beside it, and printed. */
const extracted = Effect.fn("DocLaw.extracted")(function* (input: {
  readonly law: DocLaw
  readonly reading: PackageReading
  readonly links: Effect.Effect<ResolveLink, RepoError, Repo>
  readonly list: boolean
}): Effect.fn.Return<ReadonlyArray<Line>, RepoError, Repo> {
  const { law, reading, links, list } = input
  const repo = yield* Repo
  const places = yield* placesOf({ law, reading, links })
  const findings = DocPackageFindings.make({ files: A.map(reading.model.modules, (module) => module.file), places })
  const lines = list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []
  const path = repo.join(repo.cwd, findingsPath(law))
  const json = yield* DocPackageFindings.FromJson.encodeEffect(findings).pipe(
    Effect.mapError((cause) => RepoError.make({ path, root: repo.root, message: cause.message }))
  )
  yield* repo.write(path, `${json}\n`)
  return [...lines, out(`${law}: extracted ${A.length(places)} places`)]
})

/** What one law found in one package, or why it could not read what it needed there. */
interface LawReading {
  readonly law: DocLaw
  readonly places: ReadonlyArray<DocPlace.Encoded>
  readonly unread: ReadonlyArray<string>
}

/** Every asked law over one package. What cannot be read is told of that law, and the laws after it still run. */
const packageReadings = Effect.fn("DocLaw.packageReadings")(function* (input: {
  readonly dir: string
  readonly laws: ReadonlyArray<DocLaw>
  readonly links: Effect.Effect<ResolveLink, RepoError, Repo>
}): Effect.fn.Return<ReadonlyArray<LawReading>, never, Repo> {
  const repo = yield* Repo
  const read = yield* Effect.result(readPackage(input.dir))
  return yield* Effect.forEach(
    input.laws,
    (law) =>
      Effect.fromResult(read).pipe(
        Effect.flatMap((reading) => placesOf({ law, reading, links: input.links })),
        Effect.map((places): LawReading => ({ law, places, unread: [] })),
        Effect.catchTag("RepoError", (failure) =>
          Effect.succeed<LawReading>({
            law,
            places: [],
            unread: [`${repo.relative(repo.resolve(repo.root, failure.path), repo.root)}  ${failure.message}`]
          })
        )
      ),
    { concurrency: 1 }
  )
})

/**
 * One law's places over the workspace, held at none: the law has no ledger, so every place fails, listed under its
 * key (a file, or a file and the category rule it breaks) with its offset and what it says.
 */
const againstNone =
  (law: DocLaw) =>
  (places: ReadonlyArray<DocPlace.Encoded>): ReadonlyArray<Line> => {
    const byKey = A.sortWith(R.toEntries(A.groupBy(places, (place) => place.key)), ([key]) => key, Order.String)
    const refused = A.flatMap(byKey, ([key, held]) => [
      err(`${key}  ${A.length(held)} places, and the law allows none: fix them`),
      ...A.map(held, (place) => err(`  ${place.offset}: ${place.message}`))
    ])
    return [...refused, out(`${law}: ${A.length(places)} places`)]
  }

/** The refusal of compiling packages that lack the script a person writes their model with, or nothing. */
const withoutScript = Effect.fn("DocLaw.withoutScript")(function* (
  workspaces: ReadonlyArray<Workspace>
): Effect.fn.Return<ReadonlyArray<Line>, never, Repo> {
  const repo = yield* Repo
  const missing = A.filter(workspaces, (pkg) => !R.has(pkg.manifest.scripts, "docs:model"))
  if (A.isReadonlyArrayEmpty(missing)) return []
  const folders = A.map(missing, (pkg) => repo.relative(pkg.dir, repo.root))
  return [err(`missing docs:model in ${A.join(folders, ", ")}`)]
})

/**
 * Checks each selected law over every package's model in this one process: a documentation law has no ledger, so any
 * place it finds fails the check. The packages are read one at a time, and the link targets of them all once.
 *
 * **Details**
 *
 * A package whose model is missing or cannot be read is refused by name under each law, and every other package is
 * still checked. Without every package's link targets no link can be judged, so the links law then says which file is
 * missing, and the other laws still run.
 *
 * @category programs
 */
export const documentationLedgers = Effect.fn("DocLaw.workspace")(function* (flags: {
  readonly law: O.Option<DocLaw>
  readonly list: boolean
}): Effect.fn.Return<void, CheckFailed | RepoError, Repo> {
  const laws = O.match(flags.law, { onNone: () => docLawNames, onSome: A.of })
  const workspaces = yield* modelWorkspaces()
  const links = yield* Effect.cached(workspaceLinks())
  const read = yield* Effect.forEach(workspaces, (pkg) => packageReadings({ dir: pkg.dir, laws, links }), {
    concurrency: 1
  })
  const every = A.flatten(read)
  const lines = A.flatMap(laws, (law) => {
    const readings = A.filter(every, (reading) => reading.law === law)
    const places = A.flatMap(readings, (reading) => reading.places)
    return [
      ...(flags.list ? A.map(places, (place) => out(`${place.file}:${place.offset}  ${place.message}`)) : []),
      ...A.map(A.dedupe(A.flatMap(readings, (reading) => reading.unread)), (why) => err(`${law}: ${why}`)),
      ...againstNone(law)(places)
    ]
  })
  const unscripted = yield* withoutScript(workspaces)
  yield* emit((line: Line) => line)([...unscripted, ...lines])
  // The aggregate runs companion-links:check separately. Keep the full check for explicit doc-links requests.
  if (O.contains(flags.law, "doc-links")) {
    const { workspaceCompanions } = yield* Effect.promise(() => import("./DocCompanionLinks.task.ts"))
    yield* workspaceCompanions(flags.list)
  }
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
  const repo = yield* Repo
  const read = yield* Effect.result(readPackage(repo.cwd))
  const links = yield* Effect.cached(workspaceLinks())
  const each = yield* Effect.forEach(
    docLawNames,
    (law) =>
      Effect.fromResult(read).pipe(
        Effect.flatMap((reading) => extracted({ law, reading, links, list: flags.list })),
        Effect.catchTag("RepoError", (failure) => Effect.succeed([err(`${law}: ${failure.message}`)]))
      ),
    { concurrency: 1 }
  )
  yield* emit((line: Line) => line)(A.flatten(each))
})

/**
 * Extracts one law's findings of the package it runs in (`--local`), or brings every package's model up to date and
 * checks the law over the workspace at none.
 *
 * @category programs
 */
export const documentationLaw = (law: DocLaw) =>
  Effect.fn("DocLaw.run")(function* (flags: {
    readonly local: boolean
    readonly list: boolean
  }): Effect.fn.Return<
    void,
    CheckFailed | CheckRunFailed | RepoError,
    Repo | HostBudget | TurboCache | Scope.Scope | ChildProcessSpawner.ChildProcessSpawner
  > {
    if (flags.local) {
      const repo = yield* Repo
      const reading = yield* readPackage(repo.cwd)
      const lines = yield* extracted({ law, reading, links: workspaceLinks(), list: flags.list })
      yield* emit((line: Line) => line)(lines)
    } else {
      yield* checkRun(["turbo", "run", docModelsTask])
      yield* documentationLedgers({ ...flags, law: O.some(law) })
    }
  })

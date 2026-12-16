/**
 * Determines whether a workspace's source or tests may use a concrete public path.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import type { Workspace } from "../../Repo.service.ts"
import {
  WorkspaceKind,
  allowedDependency,
  closedTo,
  drizzleAppPlaces,
  drizzleDrivers,
  drizzleInApp,
  hostAppPlaces,
  isHost,
  kindOf,
  localStackEntry,
  modelApp,
  tablesOnly,
  webDriverEntries,
  workerEntry
} from "../Laws/Boundaries.check.ts"
import { endingOf } from "../Laws/Kinds.schema.ts"

/**
 * A workspace with the names used in dependency declarations and caller diagnostics.
 *
 * @category models
 */
export interface LookupWorkspace {
  readonly workspace: Workspace
  readonly name: string
  readonly directory: string
}

/**
 * The result of checking the caller's permission and declaration.
 *
 * @category models
 */
export interface LookupAccess {
  readonly status: "allowed" | "missing-dependency" | "forbidden" | "unknown-caller" | "caller-unspecified"
  readonly reason: string
}

const forbid = (reason: string): LookupAccess => ({ status: "forbidden", reason })

interface ImportSite {
  readonly from: WorkspaceKind
  readonly to: WorkspaceKind
  readonly caller: LookupWorkspace
  readonly target: LookupWorkspace
  readonly source: string
  readonly specifier: string
  readonly file: O.Option<string>
  readonly relativeFile: O.Option<string>
  readonly test: boolean
  readonly codeDependency: boolean
}

const stackTestEntry = ({ from, to, target, test, specifier, codeDependency }: ImportSite): boolean =>
  WorkspaceKind.guards.App(from) &&
  test &&
  !codeDependency &&
  WorkspaceKind.familyOf(to) === "infra" &&
  specifier === `${target.name}/${localStackEntry}`

const stackWorkerEntry = ({ from, target, specifier }: ImportSite): boolean =>
  WorkspaceKind.familyOf(from) === "infra" && target.name === modelApp && specifier === `${target.name}/${workerEntry}`

const permittedDependency = (site: ImportSite): boolean =>
  stackTestEntry(site) ||
  stackWorkerEntry(site) ||
  allowedDependency({ from: site.from, to: site.to, caller: site.caller.name, target: site.target.name })

const serverSide = ({ file, relativeFile, caller }: ImportSite): boolean =>
  O.exists(relativeFile, drizzleInApp) ||
  O.exists(file, (path) => A.some(hostAppPlaces, (place) => Str.startsWith(place)(path))) ||
  Str.startsWith("apps/model/")(`${caller.directory}/`)

const drizzleLocation = ({ file, relativeFile }: ImportSite): boolean =>
  O.exists(relativeFile, drizzleInApp) ||
  O.exists(file, (path) => A.some(drizzleAppPlaces, (place) => Str.startsWith(place)(path)))

const serverDriver = ({ target, specifier }: ImportSite): boolean =>
  A.contains(drizzleDrivers, target.name) && !A.contains(webDriverEntries, specifier)

const checkAppEntry = (site: ImportSite): LookupAccess | undefined => {
  const host = isHost(site.to)
  if ((host || serverDriver(site)) && !serverSide(site))
    return forbid("This entry is server-only. Pass --from with an eligible server file if applicable.")
  const stored = O.exists(endingOf(site.source), (ending) => A.contains([tablesOnly, "relations"], ending))
  if (host && stored && !drizzleLocation(site))
    return forbid("This host table or relation requires a caller file in a Drizzle-enabled location.")
  return undefined
}

const checkContextEntry = (site: ImportSite): LookupAccess | undefined => {
  if (!WorkspaceKind.guards.Context(site.from)) return
  if (site.from.layer === "web" && serverDriver(site))
    return forbid("A web workspace can import only the browser entries of this driver.")
  if (isHost(site.to) && isHost(site.from) && !O.contains(endingOf(site.source), tablesOnly))
    return forbid("A host can import only table entries from another host.")
  return undefined
}

const checkKind = ({ from, to, test, source }: ImportSite): LookupAccess | undefined => {
  const closed =
    WorkspaceKind.guards.Context(to) && !test
      ? O.flatMap(WorkspaceKind.importerOf(from), (from) => closedTo({ from, target: source }))
      : O.none()
  if (O.isSome(closed)) return forbid(`The module kind .${closed.value.ending} is closed to this caller.`)
  return undefined
}

const checkDeclaration = ({ caller, target, test, codeDependency }: ImportSite): LookupAccess => {
  const { name, directory, workspace } = caller
  const devDependency = R.has(workspace.manifest.devDependencies, target.name)
  if (!codeDependency && devDependency && !test)
    return forbid(`${target.name} is declared only for tests. Pass --from with an eligible test file if applicable.`)
  if (!codeDependency && !(test && devDependency))
    return {
      status: "missing-dependency",
      reason: `${directory}/package.json does not declare ${target.name}. Check dependency cycles before adding it.`
    }
  return { status: "allowed", reason: `${name} declares the dependency and the boundary allows this entry.` }
}

const accessAt = (site: ImportSite): LookupAccess => {
  if (!permittedDependency(site))
    return forbid(`The workspace boundary does not let ${site.caller.name} depend on ${site.target.name}.`)
  const refusal = WorkspaceKind.guards.App(site.from) ? checkAppEntry(site) : checkContextEntry(site)
  return refusal ?? checkKind(site) ?? checkDeclaration(site)
}

/**
 * Check the boundary row, entry restrictions and the dependency declaration for this import.
 *
 * @category getters
 */
export const accessFor = (input: {
  readonly caller: O.Option<LookupWorkspace>
  readonly asked: O.Option<string>
  readonly file: O.Option<string>
  readonly target: LookupWorkspace
  readonly specifier: string
  readonly source: string
}): LookupAccess => {
  const { asked, caller, file, source, specifier, target } = input
  if (O.isNone(asked)) return { status: "caller-unspecified", reason: "Pass --caller to check this import." }
  if (O.isNone(caller)) return { status: "unknown-caller", reason: `No workspace matches ${asked.value}.` }
  const { directory, name, workspace } = caller.value
  if (workspace.dir === target.workspace.dir) return forbid("Use a relative import within the same workspace.")

  const from = Result.getSuccess(kindOf(workspace))
  const to = Result.getSuccess(kindOf(target.workspace))
  if (O.isNone(from)) return { status: "unknown-caller", reason: `${name} has no recognized boundary row.` }
  if (O.isNone(to)) return forbid(`${target.name} has no recognized boundary row.`)

  const relativeFile = O.map(file, Str.slice(directory.length + 1))
  const test = O.exists(relativeFile, Str.startsWith("test/"))
  const codeDependency =
    R.has(workspace.manifest.dependencies, target.name) || R.has(workspace.manifest.peerDependencies, target.name)
  const site = {
    caller: caller.value,
    from: from.value,
    to: to.value,
    target,
    specifier,
    source,
    file,
    relativeFile,
    test,
    codeDependency
  }
  return accessAt(site)
}

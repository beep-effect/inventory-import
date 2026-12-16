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

/** A workspace with the names used in dependency declarations and caller diagnostics. */
export interface LookupWorkspace {
  readonly workspace: Workspace
  readonly name: string
  readonly directory: string
}

/** The result of checking the caller's permission and declaration. */
export interface LookupAccess {
  readonly status: "allowed" | "missing-dependency" | "forbidden" | "unknown-caller" | "caller-unspecified"
  readonly reason: string
}

const forbid = (reason: string): LookupAccess => ({ status: "forbidden", reason })

/** Check the boundary row, entry restrictions and the dependency declaration for this import. */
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

  const app = WorkspaceKind.guards.App(from.value)
  const host = isHost(to.value)
  const driver = A.contains(drizzleDrivers, target.name) && !A.contains(webDriverEntries, specifier)
  const relativeFile = O.map(file, Str.slice(directory.length + 1))
  const test = O.exists(relativeFile, Str.startsWith("test/"))
  const server =
    O.exists(relativeFile, drizzleInApp) ||
    O.exists(file, (path) => A.some(hostAppPlaces, (place) => Str.startsWith(place)(path))) ||
    Str.startsWith("apps/model/")(`${directory}/`)
  const codeDependency =
    R.has(workspace.manifest.dependencies, target.name) || R.has(workspace.manifest.peerDependencies, target.name)
  const devDependency = R.has(workspace.manifest.devDependencies, target.name)
  const stackTest =
    app &&
    test &&
    !codeDependency &&
    WorkspaceKind.familyOf(to.value) === "infra" &&
    specifier === `${target.name}/${localStackEntry}`
  const stackWorker =
    WorkspaceKind.familyOf(from.value) === "infra" &&
    target.name === modelApp &&
    specifier === `${target.name}/${workerEntry}`
  if (
    !stackTest &&
    !stackWorker &&
    !allowedDependency({ from: from.value, to: to.value, caller: name, target: target.name })
  )
    return forbid(`The workspace boundary does not let ${name} depend on ${target.name}.`)

  const ending = endingOf(source)
  const table = O.contains(ending, tablesOnly)
  const drizzleHere =
    O.exists(relativeFile, drizzleInApp) ||
    O.exists(file, (path) => A.some(drizzleAppPlaces, (place) => Str.startsWith(place)(path)))
  if (app && (host || driver) && !server) {
    return forbid("This entry is server-only. Pass --from with an eligible server file if applicable.")
  }
  if (app && host && (table || O.contains(ending, "relations")) && !drizzleHere)
    return forbid("This host table or relation requires a caller file in a Drizzle-enabled location.")
  if (WorkspaceKind.guards.Context(from.value) && from.value.layer === "web" && driver)
    return forbid("A web workspace can import only the browser entries of this driver.")
  if (host && isHost(from.value) && !table) return forbid("A host can import only table entries from another host.")

  const closed =
    WorkspaceKind.guards.Context(to.value) && !test
      ? O.flatMap(WorkspaceKind.importerOf(from.value), (from) => closedTo({ from, target: source }))
      : O.none()
  if (O.isSome(closed)) return forbid(`The module kind .${closed.value.ending} is closed to this caller.`)
  if (!codeDependency && devDependency && !test)
    return forbid(`${target.name} is declared only for tests. Pass --from with an eligible test file if applicable.`)
  if (!codeDependency && !(test && devDependency))
    return {
      status: "missing-dependency",
      reason: `${directory}/package.json does not declare ${target.name}. Check dependency cycles before adding it.`
    }
  return { status: "allowed", reason: `${name} declares the dependency and the boundary allows this entry.` }
}

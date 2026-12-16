/**
 * Metadata checks and their mechanical repairs. Authored text and identity changes require review.
 *
 * @packageDocumentation
 */

import * as A from "effect/Array"
import * as O from "effect/Option"
import * as P from "effect/Predicate"
import * as R from "effect/Record"
import * as S from "effect/Schema"
import * as Str from "effect/String"

import { UnknownValue } from "@beep/schema/Wire"

import { WorkspaceRepository, gitHubRepository } from "../../Repo.schema.ts"
import { targetsOf } from "../Laws/internal/internalsCode.ts"
import type { ManifestIdentity } from "./ManifestIdentity.rules.ts"
import { identityAt, workspaceDefaults } from "./ManifestIdentity.rules.ts"
import { ManifestFinding, ManifestObject } from "./Manifests.schema.ts"

const readObject = S.decodeUnknownOption(ManifestObject)
const readUrl = S.decodeUnknownOption(S.URLFromString)

const record = (value: unknown): ManifestObject => O.getOrElse(readObject(value), R.empty<string, unknown>)

/**
 * Prints an observed field without treating absent values as JSON null.
 *
 * @category formatting
 */
export const manifestValue = (value: unknown): string =>
  value === undefined ? "(missing)" : O.getOrElse(UnknownValue.FromJson.encodeUnknownOption(value), () => "(invalid)")

const welcomesReaders = (value: unknown) =>
  P.isString(value) &&
  !Str.isEmpty(Str.trim(value)) &&
  !/^(?:(?:todo|tbd|placeholder|fixme)\b|(?:description|package description|your description here|a new package|a package)\W*$)/i.test(
    Str.trim(value)
  )

const isSourceFolder = ({ hostname, pathname }: URL): boolean => {
  if (hostname !== "github.com") return false
  const path = Str.replace(/\/+$/, "")(pathname)
  const canonical = `/${gitHubRepository}`
  return path === canonical || path === `${canonical}.git` || Str.startsWith(`${canonical}/tree/`)(path)
}

const homepageAllowed = (value: unknown): boolean =>
  P.isString(value) &&
  /^https?:\/\//i.test(value) &&
  O.exists(readUrl(value), (url) => {
    const { protocol, hostname, username, password } = url
    return (
      (protocol === "https:" || protocol === "http:") &&
      A.every([username, password], Str.isEmpty) &&
      !isSourceFolder(url) &&
      !/^(?:www\.)?example\.(?:com|org|net)$|\.(?:example|invalid|test)$/i.test(hostname)
    )
  })

const hasPublicExport = (exports: unknown): boolean =>
  O.match(readObject(exports), {
    onNone: () => A.isReadonlyArrayNonEmpty(targetsOf(exports)),
    onSome: (exportMap) =>
      A.some(
        R.toEntries(exportMap),
        ([key, target]) => key !== "./package.json" && A.isReadonlyArrayNonEmpty(targetsOf(target))
      )
  })

const hasPublicEntry = (manifest: ManifestObject) => {
  const { exports, scripts, bin, main, module } = manifest
  const commands = record(scripts)
  return (
    hasPublicExport(exports) ||
    P.isString(bin) ||
    A.isReadonlyArrayNonEmpty(R.keys(record(bin))) ||
    A.some([main, module], P.isString) ||
    A.some(["start", "dev", "preview"], (script) => P.isString(commands[script]))
  )
}

/**
 * The metadata changes an owned manifest can make without changing its public identity.
 *
 * @category models
 */
export interface ManifestEdit {
  readonly parent?: "beep" | "repository"
  readonly key: string
  readonly value: unknown
}

type ReportFinding = (detail: Omit<Parameters<typeof ManifestFinding.make>[0], "path">) => void
type ExpectedField = ManifestEdit & { readonly actual: unknown; readonly remedy?: string }
type CompareField = (detail: ExpectedField) => void

interface AuthoredMetadata {
  readonly manifest: ManifestObject
  readonly vendored: boolean
  readonly report: ReportFinding
}

const checkDescription = ({ manifest, vendored, report }: AuthoredMetadata) => {
  if (hasPublicEntry(manifest) && !welcomesReaders(manifest["description"]))
    report({
      field: "description",
      expected: "an authored description of what the package provides",
      actual: manifestValue(manifest["description"]),
      remedy: vendored
        ? "Review it upstream or with the vendor owner."
        : "Write a specific description before exposing a module or command."
    })
}

const checkHomepage = ({ manifest, vendored, report }: AuthoredMetadata) => {
  if (manifest["homepage"] !== undefined && !homepageAllowed(manifest["homepage"]))
    report({
      field: "homepage",
      expected: "an HTTP(S) URL for a real documentation or product page, or no field",
      actual: manifestValue(manifest["homepage"]),
      remedy: vendored
        ? "Review the destination with the vendor owner."
        : "Review the destination and correct or remove the homepage."
    })
}

const checkBeep = ({
  existing,
  beep,
  expect,
  report
}: {
  readonly existing: unknown
  readonly beep: ManifestIdentity["beep"]
  readonly expect: CompareField
  readonly report: ReportFinding
}) => {
  const fields = existing === undefined ? O.some(R.empty<string, unknown>()) : readObject(existing)
  if (O.isNone(fields)) {
    report({
      field: "beep",
      expected: "an object for the workspace metadata",
      actual: manifestValue(existing),
      remedy: "Restore the metadata object and review any authored values."
    })
    return
  }
  A.forEach(["family", "context", "layer", "kind"], (key) => {
    const actual = fields.value[key]
    if (R.has(beep, key)) expect({ parent: "beep", key, actual, value: beep[key] })
    else if (R.has(fields.value, key))
      report({
        field: `beep.${key}`,
        expected: "no value for this family",
        actual: manifestValue(actual),
        remedy: "Review consumers of this field before removing it."
      })
  })
}

const checkIdentity = ({
  identity,
  directory,
  manifest,
  consumers,
  expect,
  report
}: {
  readonly identity: O.Option<ManifestIdentity>
  readonly directory: string
  readonly manifest: ManifestObject
  readonly consumers: ReadonlyArray<string>
  readonly expect: CompareField
  readonly report: ReportFinding
}) => {
  if (O.isNone(identity)) {
    report({
      field: "workspace identity",
      expected: "a known family or a registered app or singleton",
      actual: directory,
      remedy: "Review this workspace path and add its family rule before repairing identity metadata."
    })
    return
  }
  const { name, beep, releaseManaged } = identity.value
  const rename = A.isReadonlyArrayEmpty(consumers)
    ? "Review the package name and update its imports and workspace references together."
    : `Review the package name with its declared consumers (${A.join(consumers, ", ")}) and update all references together.`
  expect({ key: "name", actual: manifest["name"], value: name, remedy: rename })
  if (releaseManaged !== true)
    expect({
      key: "version",
      actual: manifest["version"],
      value: workspaceDefaults.version,
      remedy: "Review the version with its owner. The scoped repair preserves version fields."
    })
  checkBeep({ existing: manifest["beep"], beep, expect, report })
}

const checkDefaults = ({
  directory,
  manifest,
  expect
}: {
  readonly directory: string
  readonly manifest: ManifestObject
  readonly expect: CompareField
}) => {
  expect({ key: "license", value: workspaceDefaults.license, actual: manifest["license"] })
  expect({
    key: "type",
    value: workspaceDefaults.type,
    actual: manifest["type"],
    ...(manifest["type"] === undefined
      ? {}
      : { remedy: "Review entry points and consumers before changing module format." })
  })
  expect({
    key: "private",
    value: workspaceDefaults.private,
    actual: manifest["private"],
    ...(manifest["private"] === undefined
      ? {}
      : { remedy: "Review the package's publishing policy before changing it." })
  })
  const repository = WorkspaceRepository.forDirectory(directory)
  const present = record(manifest["repository"])
  for (const [key, value] of R.toEntries({
    type: repository.type,
    url: repository.url,
    directory: repository.directory
  }))
    expect({ parent: "repository", key, value, actual: present[key] })
}

/**
 * Expected metadata, proposed edits and diagnostic rows for a workspace.
 *
 * @category getters
 */
export const metadataOf = (input: {
  readonly directory: string
  readonly manifest: ManifestObject
  readonly vendored: boolean
  readonly consumers: ReadonlyArray<string>
}) => {
  const { directory, manifest, vendored, consumers } = input
  const path = `${directory}/package.json`
  const findings = A.empty<ManifestFinding>()
  const edits = A.empty<ManifestEdit>()
  const identity = identityAt(directory)
  const report: ReportFinding = (detail) => {
    findings.push(ManifestFinding.make({ path, ...detail }))
  }
  const expect: CompareField = (detail) => {
    if (detail.actual === detail.value) return
    const { parent, key, value, actual, remedy } = detail
    report({
      field: parent === undefined ? key : `${parent}.${key}`,
      expected: manifestValue(value),
      actual: manifestValue(actual),
      remedy: remedy ?? "Apply the scoped manifest repair."
    })
    if (remedy === undefined) edits.push(detail)
  }

  const authored = { manifest, vendored, report }
  checkDescription(authored)
  checkHomepage(authored)
  if (vendored) return { findings, edits, identity }
  checkIdentity({ identity, directory, manifest, consumers, expect, report })
  checkDefaults({ directory, manifest, expect })
  return { findings, edits, identity }
}

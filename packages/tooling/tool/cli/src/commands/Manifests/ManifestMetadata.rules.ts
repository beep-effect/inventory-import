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

const homepageAllowed = (value: unknown): boolean =>
  P.isString(value) &&
  /^https?:\/\//i.test(value) &&
  O.exists(readUrl(value), (url) => {
    const { protocol, hostname, username, password, pathname } = url
    const path = Str.replace(/\/+$/, "")(pathname)
    const canonical = `/${gitHubRepository}`
    const sourceFolder =
      hostname === "github.com" &&
      (path === canonical || path === `${canonical}.git` || Str.startsWith(`${canonical}/tree/`)(path))
    return (
      (protocol === "https:" || protocol === "http:") &&
      Str.isEmpty(username) &&
      Str.isEmpty(password) &&
      !sourceFolder &&
      !/^(?:www\.)?example\.(?:com|org|net)$|\.(?:example|invalid|test)$/i.test(hostname)
    )
  })

const hasPublicEntry = (manifest: ManifestObject) => {
  const { exports, scripts, bin, main, module } = manifest
  const exportMap = record(exports)
  const commands = record(scripts)
  return (
    (A.isReadonlyArrayNonEmpty(targetsOf(exports)) && O.isNone(readObject(exports))) ||
    A.some(
      R.toEntries(exportMap),
      ([key, target]) => key !== "./package.json" && A.isReadonlyArrayNonEmpty(targetsOf(target))
    ) ||
    P.isString(bin) ||
    A.isReadonlyArrayNonEmpty(R.keys(record(bin))) ||
    P.isString(main) ||
    P.isString(module) ||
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
  const report = (detail: Omit<Parameters<typeof ManifestFinding.make>[0], "path">) =>
    findings.push(ManifestFinding.make({ path, ...detail }))
  const expect = (detail: ManifestEdit & { readonly actual: unknown; readonly remedy?: string }) => {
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

  if (hasPublicEntry(manifest) && !welcomesReaders(manifest["description"]))
    report({
      field: "description",
      expected: "an authored description of what the package provides",
      actual: manifestValue(manifest["description"]),
      remedy: vendored
        ? "Review it upstream or with the vendor owner."
        : "Write a specific description before exposing a module or command."
    })

  if (manifest["homepage"] !== undefined && !homepageAllowed(manifest["homepage"]))
    report({
      field: "homepage",
      expected: "an HTTP(S) URL for a real documentation or product page, or no field",
      actual: manifestValue(manifest["homepage"]),
      remedy: vendored
        ? "Review the destination with the vendor owner."
        : "Review the destination and correct or remove the homepage."
    })

  if (vendored) return { findings, edits, identity }
  if (O.isNone(identity))
    report({
      field: "workspace identity",
      expected: "a known family or a registered app or singleton",
      actual: directory,
      remedy: "Review this workspace path and add its family rule before repairing identity metadata."
    })
  else {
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
    const existing = manifest["beep"]
    const beepFields = record(existing)
    if (existing !== undefined && O.isNone(readObject(existing))) {
      report({
        field: "beep",
        expected: "an object for the workspace metadata",
        actual: manifestValue(existing),
        remedy: "Restore the metadata object and review any authored values."
      })
    } else {
      for (const key of ["family", "context", "layer", "kind"]) {
        if (R.has(beep, key)) expect({ parent: "beep", key, actual: beepFields[key], value: beep[key] })
        else if (R.has(beepFields, key))
          report({
            field: `beep.${key}`,
            expected: "no value for this family",
            actual: manifestValue(beepFields[key]),
            remedy: "Review consumers of this field before removing it."
          })
      }
    }
  }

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

  return { findings, edits, identity }
}

/**
 * The package identity expected at a workspace path, independently of its manifest.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { License, PrivateVersion, WorkspaceType } from "../../Repo.schema.ts"
import { beepOf } from "../CreatePackage/CreatePackage.rules.ts"
import {
  ContextLayer,
  ContextPackage,
  DriversPackage,
  FoundationKind,
  FoundationPackage,
  PackageName,
  PackageTarget,
  ToolingPackage,
  UiSystemPackage
} from "../CreatePackage/CreatePackage.schema.ts"

/**
 * The stable fields expected at an owned workspace path.
 *
 * @category models
 */
export interface ManifestIdentity {
  readonly name: string
  readonly family: string
  readonly beep: R.ReadonlyRecord<string, string>
  readonly releaseManaged?: true
}

const fixed: R.ReadonlyRecord<string, ManifestIdentity> = {
  "apps/docs": { name: "@inventory/docs", family: "app", beep: {} },
  "apps/inventory": { name: "@inventory/app", family: "app", beep: {}, releaseManaged: true },
  "apps/model": { name: "@inventory/model-app", family: "app", beep: {} },
  "apps/taxonomy": { name: "@inventory/taxonomy", family: "app", beep: {} },
  "packages/client": { name: "@inventory/client", family: "web-kit", beep: { family: "web-kit" } },
  "packages/infra": { name: "@beep/infra", family: "infra", beep: { family: "infra" } },
  "packages/kernel": { name: "@inventory/kernel", family: "kernel", beep: { family: "kernel" } },
  "packages/ontology": { name: "@inventory/ontology", family: "ontology", beep: { family: "ontology" } },
  "packages/patches": { name: "@inventory/patches", family: "tooling", beep: { family: "tooling" } },
  "packages/review": { name: "@inventory/review", family: "ui-system", beep: { family: "ui-system", layer: "review" } },
  "packages/tooling/tool/cli": { name: "@beep/repo-cli", family: "tooling", beep: { family: "tooling", kind: "tool" } }
}

const contextOrDriverTarget = ({
  family,
  layer
}: {
  readonly family: string | undefined
  readonly layer: string | undefined
}): O.Option<PackageTarget> => {
  if (family === "drivers" && PackageName.is(layer)) return O.some(DriversPackage.make({ name: layer }))
  if (PackageName.is(family) && ContextLayer.is(layer)) return O.some(ContextPackage.make({ context: family, layer }))
  return O.none()
}

const foundationTarget = ({
  layer,
  name
}: {
  readonly layer: string | undefined
  readonly name: PackageName
}): O.Option<PackageTarget> => {
  if (FoundationKind.is(layer)) return O.some(FoundationPackage.make({ name, kind: layer }))
  if (layer === "ui-system") return O.some(UiSystemPackage.make({ name, layer: "library" }))
  return O.none()
}

const targetAt = (folder: string): O.Option<PackageTarget> => {
  const [root, family, layer, name] = Str.split("/")(folder)
  if (root !== "packages") return O.none()
  if (name === undefined) return contextOrDriverTarget({ family, layer })
  return O.flatMap(O.liftPredicate(PackageName.is)(name), (name) => {
    if (family === "foundation") return foundationTarget({ layer, name })
    if (family === "tooling" && layer === "tool") return O.some(ToolingPackage.make({ name }))
    return O.none()
  })
}

/**
 * Uses the creator's identity rules and the repository's existing app and singleton identities.
 *
 * @category getters
 */
export const identityAt = (folder: string): O.Option<ManifestIdentity> =>
  R.get(fixed, folder).pipe(
    O.orElse(() =>
      targetAt(folder).pipe(
        O.filter((target) => PackageTarget.folderOf(target) === folder),
        O.map((target) => {
          const beep = beepOf(target)
          return {
            name: PackageTarget.packageNameOf(target),
            family: beep.family,
            beep: {
              family: beep.family,
              ...R.getSomes({ context: beep.context, layer: beep.layer, kind: beep.kind })
            }
          }
        })
      )
    )
  )

/**
 * Values shared with the package creator.
 *
 * @category constants
 */
export const workspaceDefaults = { type: WorkspaceType, private: true, license: License, version: PrivateVersion }

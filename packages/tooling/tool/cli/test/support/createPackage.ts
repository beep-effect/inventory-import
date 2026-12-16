/**
 * A package request as the command line gives it, for the tests of `create-package`.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { PackageRequest } from "../../src/commands/CreatePackage/CreatePackage.schema.ts"

/** Tests that only exercise layout share a description. */
export type FixtureRequest = Omit<PackageRequest.Encoded, "description"> & { readonly description?: string }

/** The request an encoded one stands for: each flag left out is none, and `dryRun` is false unless it is set. */
export const requestOf = (encoded: FixtureRequest): PackageRequest =>
  PackageRequest.make({
    name: encoded.name,
    family: encoded.family,
    layer: O.fromUndefinedOr(encoded.layer),
    kind: O.fromUndefinedOr(encoded.kind),
    module: O.fromUndefinedOr(encoded.module),
    description: encoded.description ?? "Calculate prices before tax.",
    dryRun: encoded.dryRun === true
  })

/** One package of every family and layer or kind, each named apart so all fourteen sit in one repository. */
export const requests: ReadonlyArray<FixtureRequest> = [
  { name: "pricing", family: "context", layer: "contract" },
  { name: "pricing", family: "context", layer: "domain" },
  { name: "pricing", family: "context", layer: "host" },
  { name: "pricing", family: "context", layer: "web", module: "Prices" },
  { name: "stripe", family: "drivers" },
  { name: "clipboard", family: "foundation", kind: "browser" },
  { name: "walker", family: "foundation", kind: "capability" },
  { name: "shapes", family: "foundation", kind: "modeling" },
  { name: "money", family: "foundation", kind: "primitive" },
  { name: "fakes", family: "foundation", kind: "testing" },
  { name: "brands", family: "foundation", kind: "typing" },
  { name: "release-notes", family: "tooling" },
  { name: "charts", family: "ui-system", layer: "review", module: "Charts" },
  { name: "gauges", family: "ui-system", layer: "library" }
]

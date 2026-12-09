/**
 * A package request as the command line gives it, for the tests of `create-package`.
 *
 * @packageDocumentation
 */

import * as O from "effect/Option"

import { PackageRequest } from "../../src/commands/CreatePackage/CreatePackage.schema.ts"

/** The request an encoded one stands for: each flag left out is none, and `dryRun` is false unless it is set. */
export const requestOf = (encoded: PackageRequest.Encoded): PackageRequest =>
  PackageRequest.make({
    name: encoded.name,
    family: encoded.family,
    layer: O.fromUndefinedOr(encoded.layer),
    kind: O.fromUndefinedOr(encoded.kind),
    module: O.fromUndefinedOr(encoded.module),
    description: O.fromUndefinedOr(encoded.description),
    dryRun: encoded.dryRun === true
  })

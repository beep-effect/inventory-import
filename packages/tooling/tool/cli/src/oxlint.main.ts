#!/usr/bin/env bun
/**
 * The Oxlint entrypoint: forwards ordinary lint checks directly to `oxlint`, and wraps `oxlint --lsp` to keep
 * `packages/catalog/domain/.oxlintrc.json` synchronized on manifest changes without restarting the editor session.
 *
 * @packageDocumentation
 */

import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Stdio from "effect/Stdio"
import * as Digest from "effect/crypto/Digest"

import { sayEnding } from "./Ending.rules.ts"
import { Repo } from "./Repo.service.ts"
import { runOxlintWithBoundaryRefresh } from "./commands/Lint/BoundaryOverrides.task.ts"

const services = Repo.layer().pipe(Layer.provideMerge(Layer.merge(BunServices.layer, Digest.layerWebCrypto)))

const program = Stdio.Stdio.use(({ args }) => Effect.flatMap(args, runOxlintWithBoundaryRefresh))

Layer.build(services).pipe(
  Effect.flatMap((context) => Effect.provideContext(program, context)),
  Effect.scoped,
  Effect.tapCause(sayEnding),
  BunRuntime.runMain({ disableErrorReporting: true })
)

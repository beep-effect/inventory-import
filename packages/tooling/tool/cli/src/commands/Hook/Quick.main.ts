/**
 * The entry `hook build` bundles into one file, which the launcher in Claude Code's project settings starts before
 * it considers the full command. It imports the file system alone and not all of Bun's services, whose loading costs
 * more than the answer.
 *
 * @packageDocumentation
 */

import * as Process from "node:process"

import * as BunFileSystem from "@effect/platform-bun/BunFileSystem"
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"

import { quickHook } from "./Quick.task.ts"

const [, file = "", hook] = Process.argv

quickHook({ file, hook, elapsed: () => performance.now() }).pipe(
  Effect.provide([BunFileSystem.layer, Digest.layerWebCrypto]),
  BunRuntime.runMain({ disableErrorReporting: true })
)

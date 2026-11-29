#!/usr/bin/env bun
/**
 * Dedicated Bun entrypoint for the schema idiom `PostToolUse` hook; avoids
 * loading the command tree so the hook stays cheap on every edit.
 *
 * @internal
 * @packageDocumentation
 */

import * as BunFileSystem from "@effect/platform-bun/BunFileSystem"
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunStdio from "@effect/platform-bun/BunStdio"
import * as Effect from "effect/Effect"
import * as Digest from "effect/crypto/Digest"

import { schemaIdiomHookMain } from "./SchemaIdiomsHook.task.ts"

BunRuntime.runMain(
  schemaIdiomHookMain.pipe(Effect.provide([BunFileSystem.layer, BunStdio.layer, Digest.layerWebCrypto])),
  {
    disableErrorReporting: true
  }
)

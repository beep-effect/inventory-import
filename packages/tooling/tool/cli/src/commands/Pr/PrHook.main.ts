#!/usr/bin/env bun
/**
 * The Bun entry of the `PreToolUse` hook on Bash; it loads the hook's rules alone, not the command tree, so a Bash
 * call that names `gh pr` costs one small start.
 *
 * @internal
 * @packageDocumentation
 */
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunStdio from "@effect/platform-bun/BunStdio"
import * as Effect from "effect/Effect"
import { prHookMain } from "./PrHook.task.ts"

BunRuntime.runMain(prHookMain.pipe(Effect.provide(BunStdio.layer)), { disableErrorReporting: true })

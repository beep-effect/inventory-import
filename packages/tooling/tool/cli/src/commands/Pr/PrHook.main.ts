#!/usr/bin/env bun
/**
 * The Bun entry of the `PreToolUse` hook on Bash; it loads the hook's rules alone, not the command tree, so a Bash
 * call that names `gh pr` or `git push` costs one small start. A repository it cannot read leaves it the words of the
 * command alone: no push is read as sending a checked-out branch.
 *
 * @internal
 * @packageDocumentation
 */
import * as BunRuntime from "@effect/platform-bun/BunRuntime"
import * as BunServices from "@effect/platform-bun/BunServices"
import * as BunStdio from "@effect/platform-bun/BunStdio"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Digest from "effect/crypto/Digest"
import { Repo } from "../../Repo.service.ts"
import { CheckedOutLive, CheckedOutNone } from "./CheckedOut.service.ts"
import { prHookMain } from "./PrHook.task.ts"

const checkedOut = CheckedOutLive.pipe(
  Layer.provide(Repo.layer()),
  Layer.provide(BunServices.layer),
  Layer.provide(Digest.layerWebCrypto),
  Layer.catchCause(() => CheckedOutNone)
)

BunRuntime.runMain(prHookMain.pipe(Effect.provide(Layer.merge(BunStdio.layer, checkedOut))), {
  disableErrorReporting: true
})

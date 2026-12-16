/**
 * The rules for reaching a running T3 server when the T3 CLI on disk is a newer build than the running app.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertNone, assertSome } from "@effect/vitest/utils"
import * as A from "effect/Array"

import {
  mountedCli,
  runningServerMount,
  sendSteers,
  serverOwnsDatabase
} from "../src/commands/Orchestrator/T3Cli.rules.ts"

/** The process list of a machine whose desktop app runs from one mount while an older CLI run used another. */
const desktop = A.join(
  [
    "/usr/bin/zsh",
    "/tmp/.mount_T3-OldCli/t3code /tmp/.mount_T3-OldCli/resources/app.asar/apps/server/dist/bin.mjs thread send a -",
    "/tmp/.mount_T3-Live/t3code --no-sandbox",
    "/tmp/.mount_T3-Live/t3code --require /tmp/.mount_T3-Live/resources/app.asar/apps/desktop/dist-electron/compileCache.cjs",
    "/tmp/.mount_T3-Live/t3code --type=zygote --no-sandbox"
  ],
  "\n"
)

describe("reaching a running T3 server", () => {
  it("a refusal naming the server's ownership of the database is recognised, and no other", () => {
    expect(
      serverOwnsDatabase("ServerOwnsDatabaseError: Another T3 Code process, usually a running server, owns it")
    ).toBe(true)
    expect(serverOwnsDatabase("thread not found")).toBe(false)
  })

  it("the desktop app's mount is found, never a CLI run's", () => {
    assertSome(runningServerMount(desktop), "/tmp/.mount_T3-Live")
  })

  it("a headless `t3 serve` is a running server too", () => {
    const served = "/tmp/.mount_T3-Srv/t3code /tmp/.mount_T3-Srv/resources/app.asar/apps/server/dist/bin.mjs serve"
    assertSome(runningServerMount(served), "/tmp/.mount_T3-Srv")
  })

  it("with no mounted T3 build running, there is no server to send through", () => {
    assertNone(runningServerMount("/usr/bin/zsh\n/usr/bin/bun run beep orchestrator sweep --deliver\n"))
  })

  it("the mounted build's CLI is its program and the server's entry point", () => {
    expect(mountedCli("/tmp/.mount_T3-Live")).toEqual([
      "/tmp/.mount_T3-Live/t3code",
      "/tmp/.mount_T3-Live/resources/app.asar/apps/server/dist/bin.mjs"
    ])
  })
})

describe("steering a busy thread", () => {
  it("a CLI whose `thread send --help` lists --steer can steer, and one before the flag cannot", () => {
    expect(
      sendSteers(
        "FLAGS\n  --output-schema string  File holding a JSON Schema.\n  --steer  Give a busy thread the message inside its running turn.\n  --wait"
      )
    ).toBe(true)
    expect(sendSteers("FLAGS\n  --output-schema string  File holding a JSON Schema.\n  --wait")).toBe(false)
    expect(sendSteers("Thread runs steer each other's work. --steering is not a flag")).toBe(false)
  })
})

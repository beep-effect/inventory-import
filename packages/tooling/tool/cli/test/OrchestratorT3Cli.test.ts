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
  serverOwnsDatabase,
  threadIsMissing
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

describe("a thread the T3 CLI says is missing", () => {
  it("only the CLI's own sentence confirms it, after a warning line too", () => {
    const sentence =
      "Thread lane-one is no longer available. Thread ids belong to one environment: for a thread on a linked one, find it with `t3_environment_links`."
    expect(A.map([sentence, `(node:7) Warning: a flag\n${sentence}\n`], threadIsMissing)).toStrictEqual([true, true])
  })

  it("no other refusal does, nor a sentence in changed words", () => {
    expect(
      A.filter(
        [
          "",
          "The server is restarting",
          "connect ECONNREFUSED 127.0.0.1:3773",
          "The server is no longer available.",
          "Thread lane-one is not available. Thread ids belong to one environment",
          "Thread lane-one could not be found"
        ],
        threadIsMissing
      )
    ).toStrictEqual([])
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

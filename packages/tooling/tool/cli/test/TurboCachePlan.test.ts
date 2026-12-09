/**
 * The rule that decides a turbo run's cache, as a matrix: CI, a caller's mode, a checkout's environment, the
 * machine's file, neither, a token that cannot be read, Node or Bun off its pin, and the local folder named or not.
 * Each case checks the plan, what turbo is given and the line it prints, which never holds the token.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertTrue } from "@effect/vitest/utils"
import * as O from "effect/Option"
import * as Redacted from "effect/Redacted"

import { CacheEnrollment, localFolderOf, machineFileOf } from "../src/commands/Cache/CacheEnrollment.schema.ts"
import { RemoteUse, cachePlanOf, callerModeOf, nodePinOf, versionOf } from "../src/commands/Cache/TurboCache.rules.ts"
import {
  CacheEnvironment,
  CacheInputs,
  CachePlan,
  LocalFolder,
  LocalWhy,
  MachineFile,
  RuntimePin,
  TokenReading,
  cacheLine,
  planArgs,
  planEnv
} from "../src/commands/Cache/TurboCache.schema.ts"

const home = "/h"
const file = `${home}/.config/beep/inventory-import/turbo-cache.json`
const reference = "op://tbk-worker-development/Inventory turbo cache tbk-worker/credential"
const secret = "the-token-itself"

const enrolled = MachineFile.cases.Enrolled.make({
  file,
  enrollment: CacheEnrollment.make({
    api: "https://beep-turbo-cache.beep-effect.workers.dev",
    team: "inventory",
    principal: "tbk-worker",
    reference
  })
})

const onPins = [
  RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.some("22.23.4") }),
  RuntimePin.make({ runtime: "Bun", pinned: O.some("1.4.4"), found: O.some("1.4.4") })
]

const environmentOf = (fields: Partial<CacheEnvironment.Encoded> = {}) =>
  CacheEnvironment.make({
    ci: false,
    turboCache: O.none(),
    turboCacheDir: O.none(),
    api: O.none(),
    team: O.none(),
    token: O.none(),
    home: O.some(home),
    configHome: O.none(),
    ...fields
  })

/** A run on tbk-worker, enrolled, on the pins, its token read, unless the case says otherwise. */
const planOf = (fields: {
  readonly environment?: CacheEnvironment
  readonly machine?: MachineFile
  readonly args?: ReadonlyArray<string>
  readonly pins?: ReadonlyArray<RuntimePin>
  readonly reading?: TokenReading
}) =>
  cachePlanOf(
    CacheInputs.make({
      environment: fields.environment ?? environmentOf(),
      machine: fields.machine ?? enrolled,
      args: fields.args ?? ["run", "check"],
      pins: fields.pins ?? onPins,
      reading: fields.reading ?? TokenReading.cases.Read.make({ token: Redacted.make(secret) })
    })
  )

/** What turbo is given, with the token's value read out, and the line. */
const given = (plan: CachePlan) => {
  const env = planEnv(plan)
  const token = env["TURBO_TOKEN"]
  return {
    tag: plan._tag,
    cache: env["TURBO_CACHE"],
    api: env["TURBO_API"],
    team: env["TURBO_TEAM"],
    token: Redacted.isRedacted(token) ? Redacted.value(token) : token,
    tokenGiven: "TURBO_TOKEN" in env,
    args: planArgs(plan),
    line: cacheLine({ plan, home: O.some(home) })
  }
}

describe("the rule that decides a turbo run's cache", () => {
  it("adds nothing at all on CI: no credentials, no mode, no folder", () => {
    const plan = planOf({ environment: environmentOf({ ci: true }) })
    expect(plan).toEqual(CachePlan.cases.Workflow.make({}))
    expect(planEnv(plan)).toEqual({})
    expect(planArgs(plan)).toEqual([])
  })

  it("reads and writes the remote cache from the machine's enrollment on the pins, in the shared folder", () => {
    const run = given(planOf({}))
    expect(run).toMatchObject({
      tag: "ReadWrite",
      cache: "local:rw,remote:rw",
      api: "https://beep-turbo-cache.beep-effect.workers.dev",
      team: "inventory",
      token: secret,
      args: [`--cache-dir=${home}/.cache/beep/turbo`]
    })
    expect(run.line).toBe(
      "Cache: remote read and write as tbk-worker (this machine's enrollment), local ~/.cache/beep/turbo"
    )
  })

  it.each([
    { words: "TURBO_CACHE=local:r", environment: environmentOf({ turboCache: O.some("local:r") }), args: [] },
    { words: "TURBO_CACHE=local:rw", environment: environmentOf({ turboCache: O.some("local:rw") }), args: [] },
    { words: "--cache=local:rw", environment: environmentOf(), args: ["--cache=local:rw"] },
    { words: "--cache local:r", environment: environmentOf(), args: ["--cache", "local:r"] }
  ])("keeps a caller's $words and gives no remote credentials from the machine's file", ({ environment, args }) => {
    // The pre-push hook's steps set TURBO_CACHE themselves: they read the machine's local folder and write nothing.
    const plan = planOf({ environment, args: ["run", "check", ...args] })
    assertTrue(CachePlan.guards.Local(plan))
    expect(CachePlan.guards.Local(plan) && LocalWhy.guards.CallerLocal(plan.why)).toBe(true)
    const env = planEnv(plan)
    expect(env).toEqual({ TURBO_TOKEN: undefined })
    expect("TURBO_CACHE" in env).toBe(false)
    expect("TURBO_API" in env).toBe(false)
  })

  it("keeps a caller's --force on the pins: credentials given, no mode set", () => {
    const run = given(planOf({ args: ["run", "check", "--force"] }))
    expect(run).toMatchObject({ tag: "ReadWrite", cache: undefined, token: secret })
    expect(run.line).toContain("mode set by the caller's --force")
  })

  it.each([["--no-cache"], ["--remote-cache-read-only"], ["--cache=local:rw,remote:r"]])(
    "keeps a caller's %s, which reads the remote cache: credentials given, no mode set",
    (flag) => {
      const run = given(planOf({ args: ["run", "check", flag] }))
      expect(run).toMatchObject({ tag: "ReadOnly", cache: undefined, token: secret })
    }
  )

  it("gives no credentials off the pins when the caller's mode writes the remote cache, and says so", () => {
    const pins = [RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.some("24.22.1") })]
    const run = given(planOf({ args: ["run", "check", "--force"], pins }))
    expect(run).toMatchObject({ tag: "Local", token: undefined, tokenGiven: true, cache: undefined })
    expect(run.line).toContain("Node 24.22.1 is not the pinned 22.23.4, so no credentials are given")
  })

  it("reads the words after turbo's -- as a task's: a task's --force sets no mode", () => {
    assertTrue(CachePlan.guards.ReadWrite(planOf({ args: ["run", "test", "--", "--force", "--cache-dir=x"] })))
    expect(given(planOf({ args: ["run", "test", "--", "--cache-dir=x"] })).args).toEqual([
      `--cache-dir=${home}/.cache/beep/turbo`
    ])
  })

  it("uses the checkout's environment over the machine's file when it names all three, a plain token as it is", () => {
    const environment = environmentOf({
      api: O.some("https://cache.example"),
      team: O.some("other"),
      token: O.some(Redacted.make("plain-token"))
    })
    const run = given(planOf({ environment, reading: TokenReading.cases.NotAsked.make({}) }))
    expect(run).toMatchObject({ tag: "ReadWrite", api: "https://cache.example", team: "other", token: "plain-token" })
    expect(run.line).toBe(
      "Cache: remote read and write for team other (this checkout's environment), local ~/.cache/beep/turbo"
    )
  })

  it("reads a checkout's token reference, and falls back to the machine's file when the checkout names only some", () => {
    const withReference = environmentOf({
      api: O.some("https://cache.example"),
      team: O.some("other"),
      token: O.some(Redacted.make(reference))
    })
    expect(given(planOf({ environment: withReference })).token).toBe(secret)
    const partial = environmentOf({ api: O.some("https://cache.example"), team: O.some(" ") })
    expect(given(planOf({ environment: partial })).api).toBe("https://beep-turbo-cache.beep-effect.workers.dev")
  })

  it("runs local, not enrolled, with neither the checkout's environment nor the machine's file", () => {
    const run = given(planOf({ machine: MachineFile.cases.Absent.make({ file: O.some(file) }) }))
    expect(run).toMatchObject({ tag: "Local", cache: "local:rw", token: undefined, tokenGiven: true })
    expect(run.line).toBe(
      "Cache: local only, this machine is not enrolled; run `bun run beep cache enroll`; local ~/.cache/beep/turbo"
    )
  })

  it("runs local on a malformed machine's file, naming the file and the fault", () => {
    const machine = MachineFile.cases.Malformed.make({ file, fault: "Expected a 1Password reference" })
    const run = given(planOf({ machine }))
    expect(run).toMatchObject({ tag: "Local", cache: "local:rw", token: undefined })
    expect(run.line).toContain(`the machine's file ${file} is malformed (Expected a 1Password reference)`)
  })

  it("runs local when the token cannot be read, and the run goes on", () => {
    const run = given(planOf({ reading: TokenReading.cases.Unread.make({ why: "op read failed" }) }))
    expect(run).toMatchObject({ tag: "Local", cache: "local:rw", token: undefined })
    expect(run.line).toBe(
      "Cache: local only, the cache token could not be read (op read failed); run `bun run beep cache status`; local ~/.cache/beep/turbo"
    )
  })

  it.each([
    {
      runtime: "Node",
      pin: RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.some("24.22.1") }),
      words: "Node 24.22.1 is not the pinned 22.23.4"
    },
    {
      runtime: "Bun",
      pin: RuntimePin.make({ runtime: "Bun", pinned: O.some("1.4.4"), found: O.some("1.4.2") }),
      words: "Bun 1.4.2 is not the pinned 1.4.4"
    },
    {
      runtime: "an unreadable pin",
      pin: RuntimePin.make({ runtime: "Bun", pinned: O.none(), found: O.some("1.4.4") }),
      words: "the Bun pin could not be read"
    }
  ])("reads the remote cache and publishes nothing off the pins: $runtime", ({ pin, words }) => {
    const run = given(planOf({ pins: [pin] }))
    expect(run).toMatchObject({ tag: "ReadOnly", cache: "local:rw,remote:r", token: secret })
    expect(run.line).toContain(`publishing nothing: ${words}`)
  })

  it("leaves a named folder to turbo, and names none without a HOME", () => {
    const named = given(planOf({ environment: environmentOf({ turboCacheDir: O.some("/shared/turbo") }) }))
    expect(named.args).toEqual([])
    expect(named.line).toContain("local /shared/turbo")
    expect(given(planOf({ args: ["run", "check", "--cache-dir=.turbo/mine"] })).args).toEqual([])
    const homeless = planOf({ environment: environmentOf({ home: O.none() }) })
    expect(CachePlan.guards.ReadWrite(homeless) && LocalFolder.guards.Unnamed(homeless.folder)).toBe(true)
    expect(planArgs(homeless)).toEqual([])
  })

  it("sets the mode itself when TURBO_CACHE is set but empty", () => {
    const run = given(planOf({ environment: environmentOf({ turboCache: O.some("") }) }))
    expect(run).toMatchObject({ tag: "ReadWrite", cache: "local:rw,remote:rw" })
  })

  it("falls to the machine's file when TURBO_API is blank beside the other two", () => {
    const plan = planOf({
      environment: environmentOf({
        api: O.some("  "),
        team: O.some("other"),
        token: O.some(Redacted.make("plain-value"))
      })
    })
    expect(CachePlan.guards.ReadWrite(plan) && plan.settings.file).toEqual(O.some(file))
    expect(given(plan)).toMatchObject({ team: "inventory", token: secret })
  })

  it("reads --cache-dir written as two words as a named folder", () => {
    const run = given(planOf({ args: ["run", "check", "--cache-dir", ".turbo/mine"] }))
    expect(run.args).toEqual([])
    expect(run.line).toContain("local .turbo/mine")
  })

  it("never gives the token among turbo's words", () => {
    const plans = [
      planOf({}),
      planOf({ environment: environmentOf({ turboCache: O.some("local:rw,remote:r") }) }),
      planOf({ pins: [RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.none() })] }),
      planOf({ reading: TokenReading.cases.Unread.make({ why: "op read failed" }) })
    ]
    for (const plan of plans)
      for (const word of planArgs(plan)) {
        expect(word).not.toContain(secret)
        expect(word).not.toContain("TURBO_TOKEN")
      }
  })

  it("never prints the token", () => {
    const plans = [
      planOf({}),
      planOf({ pins: [RuntimePin.make({ runtime: "Node", pinned: O.some("22.23.4"), found: O.none() })] }),
      planOf({ args: ["run", "check", "--no-cache"] })
    ]
    for (const plan of plans) expect(cacheLine({ plan, home: O.some(home) })).not.toContain(secret)
  })
})

describe("the pieces the rule reads", () => {
  it("reads the caller's mode, the widest where several are given", () => {
    expect(callerModeOf({ turboCache: O.none(), args: ["run", "check"] })).toEqual(O.none())
    expect(callerModeOf({ turboCache: O.some("  "), args: [] })).toEqual(O.none())
    expect(callerModeOf({ turboCache: O.some("local:r"), args: [] })).toEqual(
      O.some({ words: "TURBO_CACHE=local:r", use: RemoteUse.Enum.None })
    )
    expect(callerModeOf({ turboCache: O.none(), args: ["--remote-only"] })).toEqual(
      O.some({ words: "--remote-only", use: RemoteUse.Enum.Write })
    )
    // `--force` beside a mode keeps that mode.
    expect(callerModeOf({ turboCache: O.some("local:rw"), args: ["--force"] })).toEqual(
      O.some({ words: "TURBO_CACHE=local:rw --force", use: RemoteUse.Enum.None })
    )
  })

  it("reads the versions and the pins as their files and --version write them", () => {
    expect(versionOf("v22.23.4\n")).toEqual(O.some("22.23.4"))
    expect(versionOf("1.4.4\n")).toEqual(O.some("1.4.4"))
    expect(versionOf("  ")).toEqual(O.none())
    expect(nodePinOf("node 22.23.4\n")).toEqual(O.some("22.23.4"))
    expect(nodePinOf("python 3.12.1\nnodejs   22.23.4\n")).toEqual(O.some("22.23.4"))
    expect(nodePinOf("python 3.12.1\n")).toEqual(O.none())
  })

  it("finds the machine's file and the local folder from the environment", () => {
    expect(machineFileOf({ configHome: O.some("/xdg"), home: O.some(home) })).toEqual(
      O.some("/xdg/beep/inventory-import/turbo-cache.json")
    )
    expect(machineFileOf({ configHome: O.some(""), home: O.some(home) })).toEqual(O.some(file))
    expect(machineFileOf({ configHome: O.none(), home: O.none() })).toEqual(O.none())
    expect(localFolderOf({ turboCacheDir: O.some("/named"), home: O.some(home) })).toEqual(O.some("/named"))
    expect(localFolderOf({ turboCacheDir: O.some(" "), home: O.some(home) })).toEqual(
      O.some(`${home}/.cache/beep/turbo`)
    )
  })
})

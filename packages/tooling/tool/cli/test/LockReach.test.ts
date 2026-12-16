/**
 * `bun.lock` read by workspace: a change to the lock reaches the workspaces whose
 * resolved packages changed, and every job when the root's tools are reached, a section the root manifest writes
 * changed, or a side does not read.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { dual } from "effect/Function"
import * as O from "effect/Option"
import type * as R from "effect/Record"

import { UnknownValue } from "@beep/schema/Wire"

import type { ChangeProfile, ProfileJob } from "../src/commands/Check/CheckProfile.schema.ts"
import {
  ChangeKind,
  LockReach,
  ProfileInput,
  ProfilePackage,
  changeProfile,
  lockfile
} from "../src/commands/Check/CheckProfile.schema.ts"
import { lockReach } from "../src/commands/Check/LockReach.rules.ts"

/** A value written as JSON. */
const json = (value: unknown): string => O.getOrElse(UnknownValue.FromJson.encodeOption(value), () => "")

/** A lock as bun writes it, trailing commas and all, from its workspaces, packages and catalog. */
const lock = (options: {
  readonly workspaces: R.ReadonlyRecord<string, unknown>
  readonly packages: R.ReadonlyRecord<string, unknown>
  readonly catalog?: R.ReadonlyRecord<string, string>
}): string =>
  `{\n  "lockfileVersion": 2,\n  "workspaces": ${json(options.workspaces)},\n  "catalog": ${json(
    options.catalog ?? { effect: "4.2.0" }
  )},\n  "packages": ${json(options.packages)},\n}\n`

const workspaces = {
  "": { name: "inventory-import", devDependencies: { typescript: "6.0.0" } },
  "packages/review": { name: "@inventory/review", dependencies: { "date-fns": "4.1.0", "@beep/types": "workspace:*" } },
  "packages/types": { name: "@beep/types", dependencies: { zod: "4.0.0" } },
  "apps/docs": { name: "@inventory/docs", devDependencies: { "playwright-core": "1.65.2" } }
}
const packages = {
  typescript: ["typescript@6.0.0", "", {}, "sha512-a"],
  "date-fns": ["date-fns@4.1.0", "", { dependencies: { tslib: "2.8.0" } }, "sha512-b"],
  tslib: ["tslib@2.8.0", "", {}, "sha512-c"],
  "date-fns/tslib": ["tslib@2.6.0", "", {}, "sha512-d"],
  zod: ["zod@4.0.0", "", { peerDependencies: { "zod-peer": "*" }, optionalPeers: ["zod-peer"] }, "sha512-e"],
  "zod-peer": ["zod-peer@1.0.0", "", {}, "sha512-f"],
  "playwright-core": ["playwright-core@1.65.2", "", {}, "sha512-g"],
  "@beep/types": ["@beep/types@workspace:packages/types"]
}
const base = lock({ workspaces, packages })
const reach = (after: string): LockReach => lockReach({ before: O.some(base), after: O.some(after) })

describe("what a change to bun.lock reaches", () => {
  it("a specifier changed in one workspace's entry reaches that workspace alone", () => {
    const after = lock({
      workspaces: {
        ...workspaces,
        "apps/docs": { name: "@inventory/docs", devDependencies: { "playwright-core": "catalog:" } }
      },
      packages
    })
    expect(reach(after)).toEqual(LockReach.cases.Workspaces.make({ names: ["@inventory/docs"] }))
  })
  it("a changed package reaches each workspace whose dependencies lead to it, through a nested copy too", () => {
    const after = lock({ workspaces, packages: { ...packages, "date-fns/tslib": ["tslib@2.6.1", "", {}, "sha512-x"] } })
    expect(reach(after)).toEqual(LockReach.cases.Workspaces.make({ names: ["@inventory/review"] }))
  })
  it("follows peers, the optional ones among them", () => {
    const after = lock({ workspaces, packages: { ...packages, "zod-peer": ["zod-peer@1.0.1", "", {}, "sha512-y"] } })
    expect(reach(after)).toEqual(LockReach.cases.Workspaces.make({ names: ["@beep/types"] }))
  })
  it("stops at another workspace's entry: the workspace graph carries that edge", () => {
    const after = lock({ workspaces, packages: { ...packages, zod: ["zod@4.0.1", "", {}, "sha512-z"] } })
    expect(reach(after)).toEqual(LockReach.cases.Workspaces.make({ names: ["@beep/types"] }))
  })
  it("a package added or removed counts as changed, on the side that has it", () => {
    const after = lock({
      workspaces: {
        ...workspaces,
        "packages/types": { name: "@beep/types", dependencies: { zod: "4.0.0", ms: "2.0.0" } }
      },
      packages: { ...packages, ms: ["ms@2.0.0", "", {}, "sha512-m"] }
    })
    expect(reach(after)).toEqual(LockReach.cases.Workspaces.make({ names: ["@beep/types"] }))
  })
  it("reaching the root's tools runs every job", () => {
    const after = lock({ workspaces, packages: { ...packages, typescript: ["typescript@6.0.1", "", {}, "sha512-t"] } })
    expect(LockReach.guards.Everything(reach(after))).toBe(true)
  })
  it("a section the root manifest writes runs every job", () => {
    expect(reach(lock({ workspaces, packages, catalog: { effect: "4.2.1" } }))).toEqual(
      LockReach.cases.Everything.make({
        why: "its catalog changed, which the root manifest writes for every workspace"
      })
    )
  })
  it("a side that is absent or does not read runs every job", () => {
    expect(LockReach.guards.Everything(lockReach({ before: O.none(), after: O.some(base) }))).toBe(true)
    expect(LockReach.guards.Everything(lockReach({ before: O.some(base), after: O.some("{ not a lock") }))).toBe(true)
  })
  it("an unchanged lock reaches nothing", () => {
    expect(reach(base)).toEqual(LockReach.cases.Workspaces.make({ names: [] }))
  })
})

const graph = [
  ProfilePackage.make({ name: "@beep/types", dir: "packages/types", dependencies: [], scripts: ["test"] }),
  ProfilePackage.make({
    name: "@inventory/review",
    dir: "packages/review",
    dependencies: ["@beep/types"],
    scripts: ["test"]
  }),
  ProfilePackage.make({
    name: "@inventory/catalog-web",
    dir: "packages/catalog/web",
    dependencies: ["@inventory/review"],
    scripts: ["test"]
  }),
  ProfilePackage.make({ name: "@inventory/model", dir: "packages/model", dependencies: [], scripts: ["prove"] })
]
const profile: {
  (lockSaid: LockReach): (job: ProfileJob) => ChangeProfile
  (job: ProfileJob, lockSaid: LockReach): ChangeProfile
} = dual(2, (job: ProfileJob, lockSaid: LockReach): ChangeProfile =>
  changeProfile(
    ProfileInput.make({
      job,
      base: "1234567890abcdef",
      packages: graph,
      taskReads: [],
      changedFiles: [lockfile],
      lock: lockSaid
    })
  )
)

describe("the profile of a change to bun.lock", () => {
  it("is code of the workspaces it reaches: a job runs when its subjects reach one, and skips otherwise", () => {
    const reached = LockReach.cases.Workspaces.make({ names: ["@beep/types"] })
    expect(profile("web", reached).run).toBe(true)
    expect(profile("web", reached).change).toEqual(ChangeKind.cases.Code.make({ files: 1 }))
    expect(profile("prove", reached).run).toBe(false)
    expect(profile("rest", reached).run).toBe(true)
  })
  it("reaching nothing is still code: rest and the fallow audit run, a job with subjects skips", () => {
    const nothing = LockReach.cases.Workspaces.make({ names: [] })
    expect(profile("fallow", nothing).run).toBe(true)
    expect(profile("web", nothing).run).toBe(false)
  })
  it("runs every job when it cannot be told by workspace, was not read, or reaches a workspace no manifest names", () => {
    for (const [said, why] of [
      [LockReach.cases.Everything.make({ why: "its catalog changed" }), "its catalog changed"],
      [LockReach.cases.NotRead.make({}), "what it reaches was not read"],
      [
        LockReach.cases.Workspaces.make({ names: ["@inventory/gone"] }),
        "it reaches @inventory/gone, which no workspace here is named"
      ]
    ] as const) {
      const answer = profile("prove", said)
      expect(answer.run).toBe(true)
      expect(answer.change).toEqual(ChangeKind.cases.Rules.make({ file: lockfile, entry: lockfile, kind: "Install" }))
      expect(answer.sentence).toBe(`runs: bun.lock changed since 12345678, and ${why}.`)
    }
  })
})

/**
 * Checks consumer resolution for exact and pattern exports, including a wrong target, invalid source
 * types and a wildcard that opens a private file present in the compiler's virtual filesystem.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as Effect from "effect/Effect"

import { Repo } from "../src/Repo.service.ts"
import { verifyPublicModule } from "../src/commands/CreatePackage/PublicModuleVerification.task.ts"
import type { Tree } from "./support/tree.ts"
import { inTree, json } from "./support/tree.ts"

const config = {
  directory: "packages/foundation/capability/config-file",
  source: "src/ConfigSnapshot.ts",
  specifier: "@beep/config-file/ConfigSnapshot"
}
const access = {
  directory: "packages/access/domain",
  source: "src/People/Invite.rules.ts",
  specifier: "@inventory/access-domain/People/Invite.rules"
}
const configTree = (exports: Readonly<Record<string, unknown>>): Tree => ({
  [`${config.directory}/package.json`]: json({
    name: "@beep/config-file",
    type: "module",
    beep: { family: "foundation", kind: "capability" },
    exports
  }),
  [`${config.directory}/${config.source}`]: "export const snapshot: readonly string[] = []\n",
  [`${config.directory}/src/Other.ts`]: "export const other = true\n"
})
const exact = { "./ConfigSnapshot": "./src/ConfigSnapshot.ts" }

const verify = (target: typeof config) => Effect.flatMap(Repo, ({ root }) => verifyPublicModule({ root, ...target }))

describe("public module consumer verification", () => {
  it.effect("type-checks an exact export without executing its source or writing a consumer", () =>
    inTree(
      {
        ...configTree(exact),
        [`${config.directory}/${config.source}`]: "export const snapshot = (() => { throw new Error('executed') })()\n"
      },
      Effect.gen(function* () {
        const repo = yield* Repo
        const before = yield* repo.files(repo.root)
        yield* verify(config)
        const after = yield* repo.files(repo.root)
        expect(after).toStrictEqual(before)
      })
    )
  )

  it.effect("type-checks the domain's nested rules import through its existing pattern", () =>
    inTree(
      {
        [`${access.directory}/package.json`]: json({
          name: "@inventory/access-domain",
          type: "module",
          beep: { family: "context", context: "access", layer: "domain" },
          exports: { "./*.rules": "./src/*.rules.ts", "./internal/*": null }
        }),
        [`${access.directory}/${access.source}`]:
          'import type { Person } from "./Person.ts"\nexport type Invite = { readonly person: Person }\n',
        [`${access.directory}/src/People/Person.ts`]: "export interface Person { readonly name: string }\n"
      },
      verify(access)
    )
  )

  it.effect("refuses a valid import redirected by a condition to a different file", () =>
    inTree(
      configTree({ "./ConfigSnapshot": { types: "./src/Other.ts", import: "./src/ConfigSnapshot.ts" } }),
      Effect.gen(function* () {
        const error = yield* Effect.flip(verify(config))
        expect(error.message).toContain("src/Other.ts")
        expect(error.message).toContain("Make its export resolve to src/ConfigSnapshot.ts")
      })
    )
  )

  it.effect("requires an export even when the requested source exists", () =>
    inTree(
      configTree({}),
      Effect.gen(function* () {
        const error = yield* Effect.flip(verify(config))
        expect(error.message).toContain("the consumer could not resolve @beep/config-file/ConfigSnapshot")
      })
    )
  )

  it.effect("refuses an import whose source has a type error", () =>
    inTree(
      {
        ...configTree(exact),
        [`${config.directory}/${config.source}`]: "export const snapshot: readonly string[] = true\n"
      },
      Effect.gen(function* () {
        const error = yield* Effect.flip(verify(config))
        expect(error.message).toContain("could not type-check @beep/config-file/ConfigSnapshot")
        expect(error.message).toContain("TS2322")
      })
    )
  )

  it.effect("refuses a wildcard that opens the private sibling", () =>
    inTree(
      configTree({ ...exact, "./*": "./src/*.ts" }),
      Effect.gen(function* () {
        const error = yield* Effect.flip(verify(config))
        expect(error.message).toContain("resolved private sibling @beep/config-file/ConfigSnapshot.beep-private-probe")
      })
    )
  )

  it.effect("refuses an entry in a package the app's boundary row forbids", () =>
    inTree(
      {
        ...configTree(exact),
        [`${config.directory}/package.json`]: json({
          name: "@beep/config-file",
          type: "module",
          beep: { family: "tooling", kind: "tool" },
          exports: exact
        })
      },
      Effect.gen(function* () {
        const error = yield* Effect.flip(verify(config))
        expect(error.message).toContain("no permitted server app consumer")
      })
    )
  )
})

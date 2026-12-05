import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { overrideFile, staleOverrides, writeOverrides } from "../src/commands/Laws/BoundaryOverrides.task.ts"
import { inTree, json } from "./support/tree.ts"

const context = ({
  name,
  context,
  layer
}: {
  readonly name: string
  readonly context: string
  readonly layer: string
}) => json({ name, beep: { family: "context", context, layer } })

// A generated file as it is read back: the rule's level, then its paths and patterns.
const Override = S.fromJsonString(
  S.Struct({
    rules: S.Struct({
      "no-restricted-imports": S.Tuple([
        S.String,
        S.Struct({
          paths: S.Unknown.pipe(S.Array, S.optionalKey),
          patterns: S.Array(S.Struct({ group: S.Array(S.String), message: S.String }))
        })
      ])
    })
  })
)
const JsonText = S.Unknown.pipe(S.fromJsonString)

// Two contexts' domains and a web package whose config extends a shared profile that already restricts imports.
const tree = {
  ".oxlintrc.atoms.jsonc": `{
  // The shared profile: one path and one pattern.
  "rules": {
    "no-restricted-imports": ["error", { "paths": [{ "name": "left-pad", "message": "no" }], "patterns": [{ "group": ["**/hooks/*"], "message": "no hooks" }] }]
  }
}
`,
  "packages/kernel/package.json": json({ name: "@x/kernel", beep: { family: "kernel" } }),
  "packages/catalog/domain/package.json": context({ name: "@x/catalog-domain", context: "catalog", layer: "domain" }),
  "packages/usage/domain/package.json": context({ name: "@x/usage-domain", context: "usage", layer: "domain" }),
  "packages/catalog/web/package.json": context({ name: "@x/catalog-web", context: "catalog", layer: "web" }),
  "packages/catalog/web/.oxlintrc.json": `{
  // The screens' lint.
  "extends": ["../../../.oxlintrc.atoms.jsonc"]
}
`
}

const written = (folders: ReadonlyArray<string>) =>
  inTree(
    tree,
    Effect.gen(function* () {
      const repo = yield* Repo
      const lines = yield* writeOverrides({ folders, format: () => Effect.void, stage: false })
      const read = (file: string) => repo.text(repo.join(repo.root, file))
      const domainConfig = yield* read("packages/catalog/domain/.oxlintrc.json")
      const domainOverride = yield* read(`packages/catalog/domain/${overrideFile}`)
      const webConfig = yield* read("packages/catalog/web/.oxlintrc.json")
      const webOverride = yield* read(`packages/catalog/web/${overrideFile}`)
      return {
        lines,
        webConfig,
        domainConfig: yield* S.decodeEffect(JsonText)(domainConfig),
        domainOverride: yield* S.decodeEffect(JsonText)(domainOverride),
        webOptions: (yield* S.decodeEffect(Override)(webOverride)).rules["no-restricted-imports"][1]
      }
    })
  )

describe("laws boundaries --write", () => {
  it.effect(
    "gives a workspace with no config one that extends its generated restriction",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const result = yield* written([])
      expect(result.domainConfig).toEqual({ extends: ["./.oxlintrc.boundaries.json"] })
      expect(result.domainOverride).toEqual({
        rules: {
          "no-restricted-imports": [
            "error",
            {
              patterns: [
                {
                  group: ["@x/catalog-web", "@x/catalog-web/*", "@x/usage-domain", "@x/usage-domain/*"],
                  message:
                    "@x/catalog-domain may never use this workspace: its family and layer forbid it (bun run beep laws boundaries)."
                }
              ]
            }
          ]
        }
      })
    })
  )

  it.effect(
    "keeps what a shared profile forbids beside the boundary group, and adds the file to the config's extends last",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const result = yield* written([])
      expect(result.webConfig).toContain('"extends": ["../../../.oxlintrc.atoms.jsonc", "./.oxlintrc.boundaries.json"]')
      expect(result.webConfig).toContain("// The screens' lint.")
      const options = result.webOptions
      expect(options.paths).toEqual([{ name: "left-pad", message: "no" }])
      expect(A.get(options.patterns, 0)).toEqual(O.some({ group: ["**/hooks/*"], message: "no hooks" }))
      expect(A.get(options.patterns, 1).pipe(O.map((pattern) => pattern.group))).toEqual(
        O.some(["@x/usage-domain", "@x/usage-domain/*"])
      )
    })
  )

  it.effect(
    "writes the same files a second time, and nothing at all a third",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const result = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          yield* writeOverrides({ folders: [], format: () => Effect.void, stage: false })
          const first = yield* repo.text(repo.join(repo.root, "packages/catalog/web/.oxlintrc.json"))
          yield* writeOverrides({ folders: [], format: () => Effect.void, stage: false })
          const second = yield* repo.text(repo.join(repo.root, "packages/catalog/web/.oxlintrc.json"))
          const again = yield* writeOverrides({ folders: [], format: () => Effect.void, stage: false })
          return { first, second, again: A.map(again, (line) => line.text) }
        })
      )
      expect(result.second).toEqual(result.first)
      expect(result.again).toEqual(["boundaries:write 0 files written, 4 generated restrictions already current"])
    })
  )

  it.effect(
    "leaves a vendored workspace with no config alone, and refuses a config that sets the rule itself",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const lines = yield* inTree(
        {
          ...tree,
          "packages/catalog/domain/vendor.json": "{}\n",
          "packages/usage/domain/.oxlintrc.json": json({ rules: { "no-restricted-imports": ["error", {}] } })
        },
        writeOverrides({
          folders: ["packages/catalog/domain", "packages/usage/domain"],
          format: () => Effect.void,
          stage: false
        })
      )
      expect(A.map(lines, (line) => line.text)).toEqual([
        "boundaries:write packages/usage/domain: .oxlintrc.json sets no-restricted-imports itself, which would hide the generated file; move its patterns into a profile it extends",
        "boundaries:write 0 files written, 0 generated restrictions already current"
      ])
    })
  )

  it.effect(
    "finds the generated files current after a write, and names a missing, stale or stray one with its repair",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError> {
      const result = yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const at = (file: string) => repo.join(repo.root, file)
          const texts = (lines: ReadonlyArray<{ readonly text: string }>) => A.map(lines, (line) => line.text)
          const before = yield* staleOverrides()
          yield* writeOverrides({ folders: [], format: () => Effect.void, stage: false })
          const current = yield* staleOverrides()
          // A new context's domain: every restriction now misses it, and it has none of its own; and a stray file in a
          // workspace the table gives nothing.
          yield* repo.write(context({ name: "@x/finance-domain", context: "finance", layer: "domain" }))(
            at("packages/finance/domain/package.json")
          )
          yield* repo.write(json({ name: "@x/odd" }))(at("packages/odd/package.json"))
          yield* repo.write("{}\n")(at(`packages/odd/${overrideFile}`))
          const after = yield* staleOverrides()
          return { before: texts(before), current: texts(current), after: texts(after) }
        })
      )
      expect(result.before).toContain(
        "  packages/catalog/domain/.oxlintrc.boundaries.json is missing: run bun run beep laws boundaries --write"
      )
      expect(result.current).toEqual(["boundaries-overrides OK  4 generated restrictions current"])
      expect(result.after).toEqual([
        "boundaries-overrides FAIL",
        "  packages/catalog/domain/.oxlintrc.boundaries.json is stale: run bun run beep laws boundaries --write",
        "  packages/catalog/web/.oxlintrc.boundaries.json is stale: run bun run beep laws boundaries --write",
        "  packages/finance/domain/.oxlintrc.boundaries.json is missing: run bun run beep laws boundaries --write",
        "  packages/kernel/.oxlintrc.boundaries.json is stale: run bun run beep laws boundaries --write",
        "  packages/usage/domain/.oxlintrc.boundaries.json is stale: run bun run beep laws boundaries --write",
        "  packages/odd/.oxlintrc.boundaries.json is not one the law writes: remove it, or run bun run beep laws boundaries --write"
      ])
    })
  )
})

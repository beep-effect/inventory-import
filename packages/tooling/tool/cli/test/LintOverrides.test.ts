/**
 * The atoms rule's two exceptions, each an `overrides` entry of one package's `.oxlintrc.json` instead of a comment on
 * the line it lets through. An override restates the rule's whole list, since oxlint replaces a rule's options rather than merging
 * them, so the restated list could drift from the rule's and let an import through by accident. This holds each one
 * equal to `.oxlintrc.atoms.jsonc`'s list but for its one exception, and holds the exception to be there to lift.
 *
 * **Details**
 *
 * decision: 2026-12-01-the-form-reads-tanstacks-store-by-an-override
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Str from "effect/String"
import * as Digest from "effect/crypto/Digest"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { decodeJsonc } from "../src/Text.schema.ts"
import { atomsProfileSource, formLintSource, reviewLintSource } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

/** The options of `no-restricted-imports` as the atoms rule writes them. */
const RestrictedImports = S.Tuple([
  // literal-case: ESLint's severity word in the rule options
  S.Literal("error"),
  S.Struct({
    patterns: S.Array(S.Struct({ group: S.Array(S.String), message: S.String })),
    paths: S.Array(S.Struct({ name: S.String, importNames: S.Array(S.String).pipe(S.optionalKey), message: S.String }))
  })
])

/** The shared rules and local plugin that package lint must load. */
class AtomsProfile extends S.Opaque<AtomsProfile, { readonly brand: unique symbol }>()(
  S.Struct({
    jsPlugins: S.Array(S.String),
    rules: S.Struct({ "no-restricted-imports": RestrictedImports, "beep/no-manual-atom-wait": S.String })
  })
) {}

/** A package's profile: its overrides, each restating the rule for some of its files. */
class PackageProfile extends S.Opaque<PackageProfile, { readonly brand: unique symbol }>()(
  S.Struct({
    overrides: S.Array(
      S.Struct({ files: S.Array(S.String), rules: S.Struct({ "no-restricted-imports": RestrictedImports }) })
    )
  })
) {}

/** A file from the root, as text. */
const textOf = Effect.fnUntraced(function* (file: string): Effect.fn.Return<string, RepoError, Repo> {
  const repo = yield* Repo
  return yield* repo.text(repo.join(repo.root, file))
})

/** The atoms rule's own options. */
const profileOfAtoms = textOf(atomsProfileSource).pipe(
  Effect.flatMap((text) => decodeJsonc(AtomsProfile)(atomsProfileSource, text))
)
const atomsOptions = profileOfAtoms.pipe(Effect.map((profile) => profile.rules["no-restricted-imports"]))

/** The files and options of a package's override. */
const overrideOf = (file: string) =>
  textOf(file).pipe(
    Effect.flatMap((text) => decodeJsonc(PackageProfile)(file, text)),
    Effect.map((profile) =>
      A.map(profile.overrides, (override) => ({
        files: override.files,
        options: override.rules["no-restricted-imports"]
      }))
    )
  )

layer(here)("the shared atom lint profile", (it) => {
  it.effect(
    "loads the registry wait plugin and blocks handwritten waits in quiet package lint",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const profile = yield* profileOfAtoms
      expect(profile.jsPlugins).toContain("./packages/tooling/tool/cli/src/commands/Laws/internal/atomWaits.ts")
      expect(profile.rules["beep/no-manual-atom-wait"]).toBe("error")
    })
  )

  it.effect(
    "the form's override is the atoms list for Form.component.tsx alone, without its @tanstack/react-form entry",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const [level, options] = yield* atomsOptions
      const overrides = yield* overrideOf(formLintSource)
      expect(A.some(options.paths, (entry) => entry.name === "@tanstack/react-form")).toBe(true)
      expect(overrides).toEqual([
        {
          files: ["src/Form.component.tsx"],
          options: [
            level,
            {
              patterns: options.patterns,
              paths: A.filter(options.paths, (entry) => entry.name !== "@tanstack/react-form")
            }
          ]
        }
      ])
    })
  )

  it.effect(
    "the review region's override is the atoms list for its tests alone, without @tanstack/store",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError, Repo> {
      const [level, options] = yield* atomsOptions
      const overrides = yield* overrideOf(reviewLintSource)
      const store = Str.startsWith("@tanstack/store")
      expect(A.some(options.patterns, (pattern) => A.some(pattern.group, store))).toBe(true)
      expect(overrides).toEqual([
        {
          files: ["test/**"],
          options: [
            level,
            {
              patterns: A.map(options.patterns, (pattern) => ({
                ...pattern,
                group: A.filter(pattern.group, (name) => !store(name))
              })),
              paths: options.paths
            }
          ]
        }
      ])
    })
  )
})

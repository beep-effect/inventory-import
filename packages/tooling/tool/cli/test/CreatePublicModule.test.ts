/**
 * Exercise the creator against disposable copies of two workspace manifests.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as FileSystem from "effect/FileSystem"
import * as O from "effect/Option"
import * as Order from "effect/Order"
import type { PlatformError } from "effect/PlatformError"
import * as R from "effect/Record"
import * as Str from "effect/String"

import { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { publicModule } from "../src/commands/CreatePackage/PublicModule.task.ts"
import { inTree, json } from "./support/tree.ts"

const config = "packages/foundation/capability/config-file"
const access = "packages/access/domain"
const invite = "src/People/Invite.rules.ts"
const bytes = "export const invite = (name: string) => name.trim()\r\n"

const fixtures = Effect.gen(function* () {
  const fs = yield* FileSystem.FileSystem
  const copy = (directory: string) =>
    fs.readFileString(new URL(`../../../../../${directory}/package.json`, import.meta.url).pathname)
  const dir = new URL(`../../../../../${config}/src/`, import.meta.url).pathname
  const names = yield* fs.readDirectory(dir, { recursive: true })
  const files = A.filter(names, Str.endsWith(".ts"))
  return {
    ...R.fromEntries(A.map(files, (file) => [`${config}/src/${file}`, "export {}\n"] as const)),
    "package.json": json({ name: "root", workspaces: ["packages/foundation/*/*", "packages/access/*"] }),
    [`${config}/package.json`]: yield* copy(config),
    [`${access}/package.json`]: yield* copy(access),
    [`${access}/${invite}`]: bytes,
    "unrelated.md": "work in progress\n"
  }
})

layer(NodeServices.layer)((it) => {
  it.effect(
    "starts with an exact map and an already public rules file",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | PlatformError, FileSystem.FileSystem> {
      const tree = yield* fixtures
      yield* inTree(
        tree,
        Effect.gen(function* () {
          const repo = yield* Repo
          const contents = yield* repo.text(repo.join(repo.root, access, invite))
          expect(contents).toBe(bytes)
          expect(tree[`${access}/package.json`]).toContain('"./*.rules": "./src/*.rules.ts"')
          expect(tree[`${config}/package.json`]).not.toContain('"./ConfigSnapshot"')
          const exists = yield* repo.exists(repo.join(repo.root, config, "src/ConfigSnapshot.ts"))
          expect(exists).toBe(false)
        })
      )
    })
  )
})

const create = {
  name: "@beep/config-file",
  path: "ConfigSnapshot.ts",
  adopt: false,
  dryRun: false,
  accept: O.none<string>()
}
const adopt = { ...create, name: "@inventory/access-domain", path: "People/Invite.rules.ts", adopt: true }

const snapshot = Effect.gen(function* () {
  const repo = yield* Repo
  const files = yield* repo.files(repo.root)
  const paths = yield* repo.tree(repo.root)
  const data = yield* Effect.forEach(A.sort(files, Order.String), (file) => repo.text(file), { concurrency: 1 })
  return { paths: A.sort(paths, Order.String), data }
})

const example = Effect.fn("test.example")(function* (
  request: typeof create
): Effect.fn.Return<void, RepoError | PlatformError, Repo | FileSystem.FileSystem> {
  const repo = yield* Repo
  const before = yield* snapshot
  const preview = yield* publicModule({ ...request, dryRun: true })
  const afterPreview = yield* snapshot
  expect(afterPreview).toStrictEqual(before)
  const written = yield* publicModule(request)
  expect(A.drop(preview, 1)).toStrictEqual(A.dropRight(written, 1))
  const after = yield* snapshot
  if (request.adopt) {
    expect(after).toStrictEqual(before)
    expect(A.last(written)).toStrictEqual(
      O.some(`Verified @inventory/access-domain/People/Invite.rules → ${access}/${invite}`)
    )
  } else {
    const path = repo.join(repo.root, config, "package.json")
    const updated = yield* repo.text(path)
    expect(preview).toContain(`Update ${config}/package.json\n${updated}`)
    expect(A.last(written)).toStrictEqual(
      O.some(`Verified @beep/config-file/ConfigSnapshot → ${config}/src/ConfigSnapshot.ts`)
    )
    const original = yield* fixtures
    expect(Str.replace(/,\s*"\.\/ConfigSnapshot":\s*"\.\/src\/ConfigSnapshot.ts"/, "")(updated)).toBe(
      original[`${config}/package.json`]
    )
  }
  yield* publicModule({ ...request, adopt: true })
  const repeated = yield* snapshot
  expect(repeated).toStrictEqual(after)
})

layer(NodeServices.layer)((it) => {
  for (const request of [create, adopt]) {
    it.effect(`previews, verifies and repeats ${request.path}`, () =>
      fixtures.pipe(Effect.flatMap((tree) => inTree(tree, example(request))))
    )
  }
  it.effect("restores the whole tree after verification fails, including a new folder and unrelated edits", () =>
    fixtures.pipe(
      Effect.flatMap((tree) =>
        inTree(
          tree,
          Effect.gen(function* () {
            const before = yield* snapshot
            const error = yield* Effect.flip(
              publicModule({
                ...create,
                path: "Nested/ConfigSnapshot.ts",
                verify: () => Effect.fail(RepoError.make({ path: "fixture", message: "injected failure" }))
              })
            )
            expect(error.message).toContain("injected failure")
            const after = yield* snapshot
            expect(after).toStrictEqual(before)
          })
        )
      )
    )
  )
  it.effect(
    "refuses traversal, internal files, unsupported kinds, collisions and missing adoptions before writing",
    () =>
      fixtures.pipe(
        Effect.flatMap((tree) =>
          inTree(
            tree,
            Effect.gen(function* () {
              const before = yield* snapshot
              for (const request of [
                { ...create, path: "../Outside.ts" },
                { ...adopt, path: "People/internal/Other.rules.ts", adopt: false },
                { ...adopt, path: "People/Other.screen.tsx", adopt: false },
                { ...adopt, adopt: false },
                { ...create, adopt: true }
              ])
                yield* Effect.flip(publicModule(request))
              const after = yield* snapshot
              expect(after).toStrictEqual(before)
            })
          )
        )
      )
  )
})

const narrow = {
  "package.json": json({ name: "root", workspaces: ["packages/access/*"] }),
  [`${access}/package.json`]: json({
    name: adopt.name,
    private: true,
    type: "module",
    beep: { family: "context", context: "access", layer: "domain" },
    exports: { "./package.json": "./package.json", "./internal/*": null, "./People/internal/*": null }
  }),
  [`${access}/src/People/Other.rules.ts`]: bytes,
  [`${access}/src/Second.rules.ts`]: bytes,
  [`${access}/src/People/internal/Hidden.rules.ts`]: bytes
}

const widen = { ...adopt, adopt: false }
const previewWidening = Effect.gen(function* () {
  const lines = yield* publicModule({ ...widen, dryRun: true })
  const message = A.join(lines, "\n")
  expect(message).toContain("Additional public files:\nsrc/People/Other.rules.ts\nsrc/Second.rules.ts\n")
  expect(message).not.toContain("Hidden.rules")
  const digest = /--accept-exposure ([a-f0-9]{64})/.exec(message)?.[1]
  expect(digest).toBeDefined()
  return O.fromUndefinedOr(digest)
})

layer(NodeServices.layer)((it) => {
  it.effect("binds consent to every additional path and its contents", () =>
    inTree(
      narrow,
      Effect.gen(function* () {
        const repo = yield* Repo
        const before = yield* snapshot
        const accept = yield* previewWidening
        yield* Effect.flip(publicModule(widen))
        const refused = yield* snapshot
        expect(refused).toStrictEqual(before)
        yield* repo.write(repo.join(repo.root, access, "src/Second.rules.ts"), "export const changed = true\n")
        const edited = yield* snapshot
        yield* Effect.flip(publicModule({ ...widen, accept }))
        const stale = yield* snapshot
        expect(stale).toStrictEqual(edited)
        const fresh = yield* previewWidening
        const verified = yield* publicModule({ ...widen, accept: fresh })
        expect(A.last(verified)).toStrictEqual(
          O.some(`Verified @inventory/access-domain/People/Invite.rules → ${access}/${invite}`)
        )
      })
    )
  )
})

layer(NodeServices.layer)((it) => {
  it.effect("refuses an exact export that already names the missing source", () =>
    inTree(
      {
        "package.json": json({ name: "root", workspaces: [config] }),
        [`${config}/package.json`]: json({
          name: create.name,
          type: "module",
          beep: { family: "foundation", kind: "capability" },
          exports: { "./ConfigSnapshot": "./src/ConfigSnapshot.ts" }
        })
      },
      Effect.gen(function* () {
        const before = yield* snapshot
        const failure = yield* Effect.flip(publicModule(create))
        expect(failure.message).toContain("Stale export")
        const after = yield* snapshot
        expect(after).toStrictEqual(before)
      })
    )
  )

  it.effect("requires an eligible consumer for a new UI kind even when the caller offers consent", () =>
    inTree(
      {
        "package.json": json({ name: "root", workspaces: ["packages/access/*", "packages/foundation/*/*"] }),
        "packages/access/web/package.json": json({
          name: "@inventory/access-web",
          type: "module",
          beep: { family: "context", context: "access", layer: "web", modules: ["People"] },
          exports: { "./package.json": "./package.json" }
        }),
        [`${config}/package.json`]: json({
          name: create.name,
          beep: { family: "foundation", kind: "capability" },
          dependencies: { "@inventory/access-web": "workspace:*" }
        }),
        [`${config}/src/Caller.ts`]: 'import * as Invite from "@inventory/access-web/People/Invite.rules"\n'
      },
      Effect.gen(function* () {
        const before = yield* snapshot
        const failure = yield* Effect.flip(
          publicModule({ ...widen, name: "@inventory/access-web", accept: O.some("stale") })
        )
        expect(failure.message).toContain("needs a concrete import")
        const after = yield* snapshot
        expect(after).toStrictEqual(before)
      })
    )
  )
})

/**
 * The concurrency of `ci.yml`, read from the file GitHub runs and parsed as YAML.
 * Every push to main keeps a group of its own, so no merge waits on or replaces another's run. A pull request's new
 * push cancels its run in progress. A merge group is keyed by its pull request, through the message of its head
 * commit ("Merge pull request #<n> from ..."), so the queue's rebuild of one pull request's group cancels only the run
 * of the group it replaced: two pull requests never share the key. Any other run keeps its per-ref group.
 *
 * @packageDocumentation
 */

import * as NodeServices from "@effect/platform-node/NodeServices"
import { expect, layer } from "@effect/vitest"
import * as A from "effect/Array"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as S from "effect/Schema"
import * as Digest from "effect/crypto/Digest"

import { parse } from "yaml"

import type { RepoError } from "../src/Cli.errors.ts"
import { Repo } from "../src/Repo.service.ts"
import { workflowsFolder } from "./support/rootSources.ts"

const here = Repo.layer().pipe(Layer.provide(Digest.layerWebCrypto), Layer.provide(NodeServices.layer))

class Concurrency extends S.Opaque<Concurrency, { readonly brand: unique symbol }>()(
  S.Struct({ group: S.String, "cancel-in-progress": S.String })
) {}

class Workflow extends S.Opaque<Workflow, { readonly brand: unique symbol }>()(
  S.Struct({ concurrency: Concurrency })
) {}

/** `ci.yml`, parsed; keys this test does not read are ignored. */
const ciWorkflow = Effect.fn("ciWorkflow")(function* (): Effect.fn.Return<Workflow, RepoError | S.SchemaError, Repo> {
  const repo = yield* Repo
  const source = yield* repo.text(repo.join(repo.root, workflowsFolder, "ci.yml"))
  const parsed: unknown = parse(source)
  return yield* S.decodeUnknownEffect(Workflow)(parsed)
})

/** The group's expression, one clause a line as the file folds it. */
const group = A.join(
  [
    "${{ github.event_name == 'push' && github.ref == 'refs/heads/main' &&",
    "format('ci-main-push-{0}', github.run_id) ||",
    "github.event_name == 'merge_group' && github.event.merge_group.head_commit.message &&",
    "format('ci-merge-group-{0}', toJSON(github.event.merge_group.head_commit.message)) ||",
    "format('ci-{0}', github.ref) }}"
  ],
  " "
)

layer(here)("the concurrency of ci.yml", (it) => {
  it.effect(
    "keys a push to main by its run, a merge group by its pull request's merge message, and any other run by its ref",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { concurrency } = yield* ciWorkflow()
      expect(concurrency.group).toBe(group)
    })
  )

  it.effect(
    "cancels a run in progress for a pull request's new push and for a merge group its pull request's newer one replaced",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, RepoError | S.SchemaError, Repo> {
      const { concurrency } = yield* ciWorkflow()
      expect(concurrency["cancel-in-progress"]).toBe(
        "${{ github.event_name == 'pull_request' || github.event_name == 'merge_group' }}"
      )
    })
  )
})

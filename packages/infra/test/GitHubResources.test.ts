/**
 * Inspect the app's GitHub resources without contacting either provider.
 *
 * @packageDocumentation
 */

import { expect, layer } from "@effect/vitest"
import { assertDefined } from "@effect/vitest/utils"
import * as A from "effect/Array"
import type * as Config from "effect/Config"
import * as Effect from "effect/Effect"
import * as R from "effect/Record"

import * as GitHub from "@alchemy.run/github"
import * as Alchemy from "alchemy"
import * as Output from "alchemy/Output"
import type { State } from "alchemy/State"

import { InfraStage } from "@beep/infra/InfraStage"
import { inventory } from "@beep/infra/Inventory"

import { refusalsAsConfig } from "../src/internal/deployment.ts"
import { declarationLayer } from "./declarationLayer.ts"

const declarations = inventory.pipe(InfraStage.provided, refusalsAsConfig, Effect.andThen(Alchemy.Stack))

const previewEnv = {
  PREVIEW_ACCESS: "reviewer@example.test",
  PREVIEW_TEST_ACCOUNT_PASSWORD: "synthetic-preview-password",
  SEED_OPERATOR_EMAIL: "operator@example.test"
}

const comments = (stack: Alchemy.Stack["Service"]) =>
  A.filter(R.values(stack.resources), (resource) => resource.Type === GitHub.Comment.Type)

layer(
  declarationLayer({
    stage: "pr-42",
    env: { ...previewEnv, GITHUB_TOKEN: "synthetic-github-token" }
  })
)("preview inventory", (it) => {
  it.effect(
    "keeps one comment on its pull request with the website address and no access list",
    Effect.fnUntraced(function* (): Effect.fn.Return<
      void,
      Config.ConfigError | Output.InvalidReferenceError | Output.MissingSourceError,
      Effect.Services<typeof declarations> | State
    > {
      const stack = yield* declarations
      expect(comments(stack)).toHaveLength(1)
      const comment = stack.resources.PreviewAddress
      assertDefined(comment)
      expect(comment.Type).toBe(GitHub.Comment.Type)
      expect(comment.Props).toMatchObject({
        owner: "beep-effect",
        repository: "inventory-import",
        issueNumber: 42,
        allowDelete: false
      })
      const url = "https://website-42.example.test"
      const body = yield* Output.evaluate(comment.Props.body, { Website: { url } })
      expect(body).toBe(
        `[Open the preview](${url}). Only email addresses listed in the preview environment can open it.`
      )
    })
  )
})

layer(declarationLayer({ stage: "pr-42", env: previewEnv }))("preview inventory without a GitHub token", (it) => {
  it.effect(
    "deploys without a comment",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(comments(stack)).toHaveLength(0)
    })
  )
})

layer(declarationLayer({ stage: "prod", env: { DEPLOY_WITHOUT_MODEL_KEY: "true" } }))("production inventory", (it) => {
  it.effect(
    "declares no GitHub comment under any name",
    Effect.fnUntraced(function* (): Effect.fn.Return<void, Config.ConfigError, Effect.Services<typeof declarations>> {
      const stack = yield* declarations
      expect(comments(stack)).toHaveLength(0)
    })
  )
})

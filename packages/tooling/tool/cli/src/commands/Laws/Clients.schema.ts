/**
 * The outside clients in use and the files that prove each has a caller and a test.
 * Grafana and 1Password events have no client in use.
 *
 * @packageDocumentation
 */

import type * as A from "effect/Array"
import * as O from "effect/Option"
import * as S from "effect/Schema"

import { LiteralKit } from "@beep/schema/LiteralKit"

import { RepoFile } from "../../Sync.schema.ts"
import { $I } from "../../internal/identity.ts"

const ClientName = LiteralKit(["Resend", "Discord", "GitHub", "Docker", "OnePassword", "CloudflareAnalytics"]).pipe(
  $I.annotate("ClientName", { description: "An outside client the application uses" })
)
type ClientName = typeof ClientName.Type

/**
 * An outside client and the evidence for its use
 *
 * @see {@link OutsideClient.Encoded} for the fields of one entry.
 * @category models
 */
export class OutsideClient extends S.Opaque<OutsideClient, { readonly brand: unique symbol }>()(
  S.Struct({
    name: ClientName.pipe(S.annotateKey({ description: "The client named in a refusal" })),
    package: S.NonEmptyString.pipe(S.annotateKey({ description: "The package root shared by its imports" })),
    importedBy: S.NonEmptyArray(RepoFile).pipe(
      S.annotateKey({ description: "Files where at least one caller must import the client" })
    ),
    test: RepoFile.pipe(S.annotateKey({ description: "The test that imports the client or one of its callers" })),
    declaredAs: S.Option(S.NonEmptyString).pipe(
      S.annotateKey({ description: "The external system that represents the client in the model, if any" })
    )
  }).pipe($I.annotate("OutsideClient", { description: "An outside client and the evidence for its use" }))
) {}

export declare namespace OutsideClient {
  /**
   * The client, its callers, its test and its place in the model.
   *
   * @see {@link OutsideClient} for the schema that requires at least one caller.
   * @category models
   */
  export interface Encoded {
    readonly name: ClientName
    readonly package: string
    readonly importedBy: A.NonEmptyReadonlyArray<RepoFile.Encoded>
    readonly test: RepoFile.Encoded
    readonly declaredAs: O.Option<string>
  }
}

/**
 * Each client names the files the law checks for direct imports.
 *
 * @category constants
 */
export const outsideClients: ReadonlyArray<OutsideClient> = [
  OutsideClient.make({
    name: "Resend",
    package: "@distilled.cloud/resend",
    importedBy: [
      "apps/inventory/src/server/SignInCodeDelivery.layer.ts",
      "apps/inventory/cli/src/commands/Auth/AuthTrialEmailCode.command.ts",
      "apps/inventory/cli/src/commands/Auth/AuthTrialInbox.command.ts"
    ],
    test: "apps/inventory/test/server/TrialMail.test.ts",
    declaredAs: O.none()
  }),
  OutsideClient.make({
    name: "Discord",
    package: "@distilled.cloud/discord",
    importedBy: ["packages/catalog/host/src/TeamChannel.adapter.ts"],
    test: "packages/catalog/host/test/TeamChannel.test.ts",
    declaredAs: O.some("TeamChannel")
  }),
  OutsideClient.make({
    name: "GitHub",
    package: "@alchemy.run/github",
    importedBy: ["packages/infra/src/GitHub.stack.ts", "packages/infra/src/AuthTrialWorkflow.stack.ts"],
    test: "packages/infra/test/StackDeclarations.test.ts",
    declaredAs: O.none()
  }),
  OutsideClient.make({
    name: "Docker",
    package: "@alchemy.run/docker",
    importedBy: ["apps/inventory/cli/src/commands/Telemetry/Telemetry.command.ts"],
    test: "apps/inventory/cli/test/Telemetry.test.ts",
    declaredAs: O.none()
  }),
  OutsideClient.make({
    name: "CloudflareAnalytics",
    package: "effect/graphql",
    importedBy: ["packages/drivers/cloudflare-analytics/src/CloudflareAnalytics.service.ts"],
    test: "packages/drivers/cloudflare-analytics/test/CloudflareAnalytics.test.ts",
    declaredAs: O.none()
  }),
  OutsideClient.make({
    name: "OnePassword",
    package: "@alchemy.run/1password",
    importedBy: ["packages/infra/src/OpReferences.stack.ts"],
    test: "packages/infra/test/OpReferences.test.ts",
    declaredAs: O.none()
  })
]

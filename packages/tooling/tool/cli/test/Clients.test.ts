import { describe, expect, it } from "@effect/vitest"
import * as A from "effect/Array"
import * as R from "effect/Record"

import { err, out } from "../src/Report.schema.ts"
import { clientFindings } from "../src/commands/Laws/Clients.rules.ts"
import { outsideClients } from "../src/commands/Laws/Clients.schema.ts"

const complete = R.fromEntries(
  A.flatMap(outsideClients, (client) => [
    [client.importedBy[0], `import * as Client from "${client.package}"`] as const,
    [client.test, `import type { Response } from "${client.package}/api"`] as const
  ])
)
const caller = "apps/inventory/cli/src/commands/Telemetry/Telemetry.command.ts"
const testFile = "apps/inventory/cli/test/Telemetry.test.ts"

describe("laws clients", () => {
  it("accepts one caller per client and test imports from package submodules", () => {
    expect(clientFindings(complete, [])).toEqual([out("clients:check OK  6 outside clients, each imported and tested")])
  })

  it.each(["@distilled.cloud/grafana", "@distilled.cloud/onepassword"])(
    "refuses %s until its caller and test are registered",
    (name) => {
      expect(clientFindings(complete, [name])).toEqual([
        err(`clients:check FAIL  ${name}: register a caller and a test in Clients.schema.ts`)
      ])
    }
  )

  it("keeps the deployment provider separate from 1Password Events", () => {
    expect(clientFindings(complete, ["@alchemy.run/1password", "@distilled.cloud/grafana-extra"])).toEqual([
      out("clients:check OK  6 outside clients, each imported and tested")
    ])
  })

  it.each([
    'import * as Effect from "effect/Effect"',
    'import type * as GraphQLProtocol from "effect/graphql/GraphQLProtocol"',
    'export * from "effect/graphql/GraphQLClient"'
  ])("refuses an analytics driver with no runtime GraphQL import (%s)", (source) => {
    const driver = "packages/drivers/cloudflare-analytics/src/CloudflareAnalytics.service.ts"
    expect(clientFindings({ ...complete, [driver]: source }, [])).toEqual([
      err(`clients:check FAIL  CloudflareAnalytics: no importer of effect/graphql in ${driver}`)
    ])
  })

  it("names the client when its only caller disappears", () => {
    expect(clientFindings(R.remove(complete, caller), [])).toEqual([
      err(`clients:check FAIL  Docker: no importer of @alchemy.run/docker in ${caller}`)
    ])
  })

  it("distinguishes a missing test from one without an import", () => {
    expect(clientFindings(R.remove(complete, testFile), [])).toEqual([
      err(`clients:check FAIL  Docker: missing test ${testFile}`)
    ])
  })

  it("accepts a test that imports a caller by its relative path", () => {
    const source = 'import { telemetryCommand } from "../src/commands/Telemetry/Telemetry.command.ts"'
    expect(clientFindings({ ...complete, [testFile]: source }, [])).toEqual([
      out("clients:check OK  6 outside clients, each imported and tested")
    ])
  })

  it("refuses a test that imports a listed caller which does not import the client", () => {
    const source = 'import { telemetryCommand } from "../src/commands/Telemetry/Telemetry.command.ts"'
    expect(
      clientFindings(
        {
          ...complete,
          [testFile]: source,
          [caller]: 'import * as Effect from "effect/Effect"'
        },
        []
      )
    ).toEqual([
      err(`clients:check FAIL  Docker: no importer of @alchemy.run/docker in ${caller}`),
      err(`clients:check FAIL  Docker: ${testFile} imports neither @alchemy.run/docker nor a file that does`)
    ])
  })

  it("ignores a comment and a different package sharing the prefix", () => {
    const source = '// import "@alchemy.run/docker"\nimport "@alchemy.run/docker-extra"'
    expect(clientFindings({ ...complete, [testFile]: source }, [])).toEqual([
      err(`clients:check FAIL  Docker: ${testFile} imports neither @alchemy.run/docker nor a file that does`)
    ])
  })
})

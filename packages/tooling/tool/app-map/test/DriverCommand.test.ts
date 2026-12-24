/**
 * The mapping driver's closed CDP method list and the arguments Chrome actually receives.
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import * as O from "effect/Option"

import { driverArguments } from "../src/DriverCommand.rules.ts"
import { DriverCommand } from "../src/DriverCommand.schema.ts"

const forwarded = (line: string) =>
  O.flatMap(DriverCommand.FromJson.decodeOption(line), (command) =>
    driverArguments({ command, pages: ["page-a"], children: ["child-a"], contexts: ["context-a"] })
  )

describe("recording driver commands", () => {
  it("limits root and child auto-attachment to documents even when the driver requests every target", () => {
    const onlyPages = O.some({
      autoAttach: true,
      flatten: true,
      waitForDebuggerOnStart: true,
      filter: [{ type: "page" }, { type: "iframe" }]
    })
    expect(forwarded('{"id":1,"method":"Target.setAutoAttach","params":{"autoAttach":true}}')).toEqual(onlyPages)
    expect(
      forwarded('{"id":2,"sessionId":"child-a","method":"Target.setAutoAttach","params":{"filter":[{}]}}')
    ).toEqual(onlyPages)
  })

  it("rejects malformed envelopes, unlisted methods and operations on unknown targets", () => {
    for (const line of [
      "no command",
      '{"method":"Browser.getVersion"}',
      '{"id":3,"method":"Network.loadNetworkResource"}',
      '{"id":4,"method":"Target.sendMessageToTarget"}',
      '{"id":5,"method":"Target.attachToTarget","params":{"targetId":"unknown"}}',
      '{"id":6,"method":"Target.detachFromTarget","params":{"sessionId":"unknown"}}',
      '{"id":7,"method":"Target.disposeBrowserContext","params":{"browserContextId":"unknown"}}',
      '{"id":8,"method":"Target.createTarget","params":{"url":"https://example.test/"}}'
    ])
      expect(forwarded(line)).toEqual(O.none())
  })

  it("forces downloads off in the requested disposable context", () => {
    expect(
      forwarded(
        '{"id":12,"method":"Browser.setDownloadBehavior","params":{"behavior":"allow","browserContextId":"context-a"}}'
      )
    ).toEqual(O.some({ behavior: "deny", browserContextId: "context-a" }))
  })

  it("permits a flattened page inspector and strips extra browser creation options", () => {
    expect(
      forwarded('{"id":9,"method":"Target.attachToTarget","params":{"targetId":"page-a","flatten":false}}')
    ).toEqual(O.some({ targetId: "page-a", flatten: true }))
    expect(forwarded('{"id":10,"method":"Target.createBrowserContext","params":{"disposeOnDetach":false}}')).toEqual(
      O.some({ disposeOnDetach: true })
    )
    expect(
      forwarded(
        '{"id":11,"method":"Target.createTarget","params":{"url":"about:blank","browserContextId":"context-a","newWindow":true}}'
      )
    ).toEqual(O.some({ url: "about:blank", browserContextId: "context-a" }))
  })
})

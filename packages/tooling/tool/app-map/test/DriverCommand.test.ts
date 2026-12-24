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

  it("admits the explorer clip sequence", () => {
    for (const method of ["Page.startScreencast", "Page.screencastFrameAck", "Page.stopScreencast"]) {
      expect(forwarded(`{"id":1,"method":"${method}"}`)).toEqual(O.some({}))
    }
  })

  it("limits navigation to the web and the blank document", () => {
    const navigate = (url: string) => forwarded(`{"id":1,"method":"Page.navigate","params":{"url":"${url}"}}`)
    for (const url of [
      "chrome://settings/",
      "devtools://devtools/",
      "view-source:https://example.test/",
      "file:///home/",
      "data:,text",
      "about:version",
      "javascript:void(0)"
    ]) {
      expect(navigate(url)).toEqual(O.none())
    }
    for (const url of ["http://example.test/", "https://example.test/", "about:blank"]) {
      expect(navigate(url)).toEqual(O.some({ url }))
    }
  })

  it("removes optional DevTools helpers and reload scripts", () => {
    expect(
      forwarded('{"id":1,"method":"Page.reload","params":{"scriptToEvaluateOnLoad":"unsafe","ignoreCache":true}}')
    ).toEqual(O.some({ ignoreCache: true }))
    expect(
      forwarded('{"id":2,"method":"Runtime.evaluate","params":{"includeCommandLineAPI":true,"expression":"1"}}')
    ).toEqual(O.some({ expression: "1" }))
  })

  it("allows drag data without local files", () => {
    expect(forwarded('{"id":1,"method":"Input.dispatchDragEvent","params":{"data":{"files":["/private"]}}}')).toEqual(
      O.none()
    )
    expect(forwarded('{"id":1,"method":"Input.dispatchDragEvent","params":{"data":{"files":[]}}}')).toEqual(
      O.some({ data: { files: [] } })
    )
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

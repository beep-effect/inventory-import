/**
 * The private runner has a first-party subscription and a closed set of file tools.
 *
 * @packageDocumentation
 */

import { describe, expect, it } from "@effect/vitest"
import { assertSuccess } from "@effect/vitest/utils"
import * as ConfigProvider from "effect/ConfigProvider"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Str from "effect/String"

import { sessionEnvironment, subscriptionSession } from "@beep/agent-record-model/AgentRouting"

const help =
  "--restricted --safe-mode --setting-sources --no-session-persistence --no-chrome --tools --strict-mcp-config --mcp-config --effort --model --add-dir --permission-mode"
const auth = '{"loggedIn":true,"authMethod":"claude.ai","apiProvider":"firstParty"}'

describe("private assessment", () => {
  it("refuses an unsafe adapter or a non-subscription before handing off evidence", () => {
    expect(subscriptionSession({ files: true, auth, help: Str.replace("--restricted", "")(help) })).toEqual(
      Result.fail("The installed adapter lacks required isolation controls.")
    )
    expect(subscriptionSession({ files: true, auth: Str.replace("firstParty", "proxy")(auth), help })).toEqual(
      Result.fail("A Claude Code subscription sign-in is required.")
    )
  })
  it("allows only file tools with no saved session, user settings, web, shell or MCP", () => {
    const result = subscriptionSession({ files: true, auth, help })
    assertSuccess(result, {
      model: "claude-fable-5-2",
      args: [
        "--print",
        "--model",
        "claude-fable-5-2",
        "--effort",
        "medium",
        "--restricted",
        "--safe-mode",
        "--setting-sources",
        "",
        "--no-session-persistence",
        "--no-chrome",
        "--tools",
        "Read,Glob,Grep,Edit,Write",
        "--strict-mcp-config",
        "--mcp-config",
        '{"mcpServers":{}}'
      ]
    })
  })
  it.effect("drops arbitrary parent secrets as well as publication credentials", () =>
    sessionEnvironment.pipe(
      Effect.provideService(
        ConfigProvider.ConfigProvider,
        ConfigProvider.fromUnknown({
          HOME: "/home/test",
          PATH: "/bin",
          AGENT_LOOP: "example",
          UNRELATED_SECRET: "example",
          ANTHROPIC_API_KEY: "example"
        })
      ),
      Effect.map((env) =>
        expect(env).toStrictEqual({
          HOME: "/home/test",
          PATH: "/bin",
          LANG: undefined,
          USER: undefined,
          NO_COLOR: "1",
          CLAUDE_CODE_SAFE_MODE: "1"
        })
      )
    )
  )
})

---
type: History
title: Trial 2, MCP servers under bunx
description: All four pinned MCP servers started under bunx and answered a tool call from Codex, Grok CLI and Claude Code, so each keeps its bunx form.
---

# Trial 2, MCP servers under bunx

Passed, December 5. All four pinned commands started under bunx, completed MCP initialization and returned a tool
list. Codex CLI 0.174.0, Grok CLI 1.0.97 and Claude Code 2.1.337 each called one tool on every server and got the
fixture's answer. Under the [brief's rule](../../../explorations/app-mapping-tools/BRIEF.md) each server keeps its
bunx form; none becomes a command.

| Command after `bunx` | Tools listed | Codex | Grok CLI | Claude Code |
| --- | ---: | --- | --- | --- |
| `@playwright/mcp@0.0.86` | 25 | `browser_tabs` listed one blank tab | Same tool and result | Same tool and result |
| `chrome-devtools-mcp@1.15.0` | 33 | `list_pages` listed one selected blank page | Same tool and result | Same tool and result |
| `dembrandt@0.44.0 mcp` | 21 | `list_jobs` returned an empty job list | Same tool and result | Same tool and result |
| `playwright@1.65.2 run-test-mcp-server` | 92 | `test_list` listed one test, “local compatibility fixture” | Same tool, test name and count | Same tool, test name and count |

## Fixture and reproduction notes

Use a disposable directory per harness. Configure the first two servers for an isolated, headless system Chromium.
Disable usage statistics and performance CrUX on the DevTools server. Leave the browser on its initial blank page.
Start the test server in the directory containing a single Playwright spec and ask it to list tests. The body of the
test never needs to run.

The first test-server call, `browser_get_config`, required a test page to be set up. Switching to `test_list`
exercises discovery without starting a test. A spec importing another physical copy of Playwright 1.65.2 produced a
diagnostic and listed zero tests. Importing the test API from the same installed copy as the bunx server produced one
test in one file on every harness. The bunx copy holds `playwright` and `playwright-core` but no `@playwright/test`;
the Claude Code run linked `node_modules/playwright` to that copy and gave `@playwright/test` a one-line shim that
re-exports `playwright/test`.

Grok needed trust on its disposable project before it would start project-scoped servers. Codex used per-tool
permission for the scoped, read-only calls in its noninteractive run.

Claude Code ran headless (`claude -p --strict-mcp-config --mcp-config <one server> --output-format stream-json
--allowedTools mcp__<server>__<tool>`), one run per server. In each run it loaded the deferred tool's schema with
`ToolSearch`, then made the one MCP call; each run took three turns and ended in success with an empty stderr. Its
first attempt had stopped at the account's usage limit. Servers 3 and 4 then ran on the tbk-worker machine. Servers
1 and 2 started there and listed 25 and 33 tools, but their browser could not launch: the guest has no system
Chromium, and Playwright's cached headless shell lacks `libatk-1.0.so.0`. That failure was the machine's, not the
servers'. Benjamin chose to run those two calls once on the workstation, where Google Chrome 158.0.8127.107 answered
both.

The SHA-256 of the local launcher receipt is `8f686fd7723819dce4cfba5cce9374b6a4c6bed32c85828e275edab36dc11b4c`. The
Codex and Grok harness receipt, which identifies the event files and their hashes, is
`420edcb5251e8f98d2650128339de9dee196a37a516e3702e1183f736e8ca525`. The Claude Code receipts are
`b4dc6d51093bfee0919b04b048a957427e4a94765f173fcf3ea00db5cf34b6c8` (tbk-worker, all four servers) and
`429d520031dbd9019340044520fd00a9921328a2a3946721a6ce441a23dce3ca` (workstation, servers 1 and 2); the raw event
files stay in each machine's external data folder.

## Four more servers, startup only

Another session on December 5 started four more servers under bunx. Each answered MCP initialization and listed its
tools. No harness called a tool on them, so none of the four has passed trial 2.

| Command | Tools listed |
| --- | ---: |
| `op run -- bunx firecrawl-mcp@3.42.0` | 34 |
| `bunx designlang@13.4.1 mcp` | 17 |
| `bunx agent-browser@0.45.0 mcp` | 33 |
| `bunx shadcn@4.24.1 mcp` | 7 |

The repository pins shadcn 4.23.0, which was not run. dembrandt 0.44.0 also starts as
`bunx -p dembrandt@0.44.0 dembrandt-mcp`, with the same 21 tools as above. With no MCP roots, chrome-devtools-mcp limits
its file tools to the operating system's temporary directory unless it is given `--allow-unrestricted-paths`. Its pin
keeps that limit.

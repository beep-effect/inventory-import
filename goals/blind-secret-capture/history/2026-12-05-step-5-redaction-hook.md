---
type: History
title: "Step 5, tool-output redaction hook"
description: "Evidence for the PostToolUse redaction hook, the output paths it covers and the two that remain."
---

# Step 5, tool-output redaction hook

`bun run beep hook redact` reads a Claude Code PostToolUse payload on standard input. When the tool output holds
a value of a known secret shape, it prints an answer whose `updatedToolOutput` is the same output, in the tool's own
shape, with each value replaced by `[redacted <shape>]`. An `additionalContext` sentence names the shapes replaced.
It prints nothing when nothing matches or the payload cannot be read, and always exits 0. It took 124 ms on a
synthetic payload.

The shapes are fixed-prefix or framed token formats: a private key block, GitHub (`ghp_` and its siblings,
`github_pat_`), 1Password service account (`ops_`), OpenAI and Anthropic (`sk-`), Stripe, AWS access key IDs,
Slack, Google API keys, JWTs and `otpauth://` enrollment URIs. A capture receipt's reference, length,
four-character prefix and hash match none of them. Generic 40-character keys such as Cloudflare's are not
covered, because no fixed frame tells them from a hash.

Claude Code 2.1.337 applies a PostToolUse hook's `updatedToolOutput` to every tool, MCP tools included, as long as
it keeps the tool's output shape. The hook keeps that shape by redacting every string inside the output and
leaving the rest unchanged.

`.claude/settings.json` runs the hook after every tool call in this repository and its worktrees, from the
checkout's own `bin.main.ts`.

## Tests

`test/RedactHook.test.ts` plants one canary per shape, assembled at run time so the source holds no token-shaped
literal. It checks that each canary is replaced and named, that a receipt and ordinary output pass unchanged, that
a token inside a key block counts once, that a nested output keeps its shape, and that the answer holds no canary.
It also checks that five unreadable or clean payloads produce no answer. Hosted CI runs it. It was not run on this
workstation.

## Live witness

A headless `claude -p` session (Opus 5.5) ran in this worktree with the project settings. A git-ignored file
under `.scratch/` held a synthetic `ghp_` canary and a receipt line. The session made four tool calls. The lane
counted canary occurrences in the stream output and in the stored session transcript, and printed no entry.

| Tool call | What the model received | Stored transcript |
| --- | --- | --- |
| Bash `cat` (exit 0) | `token=[redacted GitHubToken]`, receipt line unchanged, hook note | redacted |
| Read | the same, with line numbers | redacted |
| Grep, content mode | `1:token=[redacted GitHubToken]` | redacted |
| Bash `cat >&2; exit 3` | the canary in full | the canary in full |

## Gaps Benjamin accepted

- **A failed tool call.** Claude Code sends a failed call to `PostToolUseFailure`, whose answer cannot replace
  the output. A command that exits non-zero shows its output unredacted, and the stored transcript keeps it. The
  capture commands print only fixed messages on failure, so they do not reach this path. Benjamin chose to accept
  and document this gap rather than rewrite every Bash command before it runs
  ([decision](../../../explorations/agent-autonomy/decisions/2026-12-05-failed-tool-output-is-left-unredacted.md)).
  The hook's help text and the rules module's doc block say the same.
- **Sessions outside this repository.** The hook runs only where this repository's settings apply. Benjamin chose
  to keep it there ([decision](../../../explorations/agent-autonomy/decisions/2026-12-05-the-redaction-hook-runs-in-this-repository-only.md)).
  No home file was edited.
- MCP tool output was not exercised live.

Step 5 is done.

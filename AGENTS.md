# Agent instructions

Read `CLAUDE.md`. It is the index of standing context for any coding agent in this repo, and links the rest under `docs/`. Before writing or
changing any Effect Schema, read `docs/standards/schema-first.md`. Every Effect import follows
`docs/standards/effect-imports.md`: each module whole from its own path under its one name, never from `"effect"`;
`bun run check` fails on anything else.

Skills are in `.agents/skills/` (one folder each, with a `SKILL.md`). `.claude/skills/` and `.codex/skills/` hold
links to the same folders, so Claude Code, Codex and other agents that read the Agent Skills layout all find the same
set. `docs/agents.md` has a table of which skill is used when. `.agents/skills/README.md` says which skills are ours and
which are vendored from other people's work, with their licences.

The shadcn MCP server is set up in `.codex/config.toml` for Codex (read once the folder is trusted) and in `.mcp.json`
for Claude Code, and so is a headless Playwright browser for looking at the app; the `qa` agent starts one of its own
(`.claude/agents/qa.md`). `docs/kit.md` says how to look a component up and add it ("Finding and adding a
component") and how the browsers are set up ("The browser for QA").

A goal run (`/goal` in Claude Code or Codex) is complete only when `bun run beep goals done <slug>` printed
`goals/<slug>: complete` in that run: never mark a goal complete with your harness's goal tool, or say it is, before
then. `goals/README.md`, "Running a goal with `/goal`", has the condition to launch with and what a run does on the way.

<!-- BEGIN asking-benjamin (ruling R14, 2026-11-29). Projected by beep; edit the source in beep-effect
     goals/agent-pool-doctrine, not this copy. -->
## Asking Benjamin (every harness)

When work needs Benjamin (a decision, an open question, an approval, a sign-in), ask him with your harness's ask
tool in that same turn. Never end a turn with his decision left in prose ("Decision for you: ...", "let me know if
...", "want me to ...?").

| Harness | Ask tool |
| --- | --- |
| Claude Code | `AskUserQuestion` |
| Codex | `request_user_input` (Default mode needs `[features] default_mode_request_user_input = true`) |
| Grok CLI | `ask_user_question` |
| Cursor agent | `AskQuestion` |
| Junie | `ask_user` |
| Antigravity (`agy`) | `ask_question` |
| Gemini CLI | `ask_user` |
| OpenCode | `question` |
| T3 Code | the provider's own tool above; T3 shows it as a pending request |

- **Each question** has 2 to 4 options. Yours comes first, labelled "(Recommended)" (on Junie, first without the
  suffix, as its tool asks). Each description gives the reason and what happens. Ask at most four in a round, the
  most consequential first, and each question must stand on its own. Look in the files before asking anything they
  answer, and do first all the work the answer does not change.
- **For several decisions, or a plan to settle,** run the repo's `grill-with-docs` skill, or `grilling` where the
  repo has none. Write each answer down at once where the repo keeps its decisions.
- **When there is no ask tool** (headless runs: `codex exec`, `claude -p`, `grok -p`, `cursor-agent -p`, Junie
  batch, Workflow children, sub-agents), stop and put the question in your hand-back under a heading
  **Needs Benjamin**: the question, then 2 to 4 options, the recommended one first with its reason. The
  orchestrator asks him with its own tool, in its next round. Never choose for him and carry on.
- **A hand-back with nothing for him** says "Nothing needs Benjamin."

### Sign-ins and credentials

1. **First, the 1Password service account**: the `op` shim, plus Claude in Chrome for a sign-in in the browser.
   Fill a password or one-time code from the clipboard, never by typing it: run `op-clip "op://<vault>/<item>/<field>"`
   (it holds the value for one paste, and at most 45 s), then press Ctrl+V in the field. A secret value never
   appears in a tool argument, a transcript or a log.
2. **If the service account cannot do it** (the item is not in its vaults; a passkey, YubiKey or device approval is
   needed; the site refuses automation), write a script that uses `op-human` to
   `~/.local/share/agent-handoffs/<YYYY-MM-DD>-<task>.sh`. Make it mode 700 with `set -euo pipefail`, and never let it
   echo a secret. It writes `ok` or `failed: <reason>` to the file of the same name ending `.status`, and nothing
   secret. Ask Benjamin with your ask tool to run the one line `bash ~/.local/share/agent-handoffs/<name>.sh`, then
   watch the `.status` file and carry on when it appears.
<!-- END asking-benjamin -->

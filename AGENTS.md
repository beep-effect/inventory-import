# Agent instructions

**Start in a dedicated worktree.** For every new session, thread, goal or exploration, including packet-only
work, use a worktree assigned to that task before switching branches, editing files or staging changes. Reuse
the task’s existing worktree when continuing it. Otherwise create one under `.claude/worktrees/<lane>` from
a freshly fetched `origin/main` or the requested base. Leave the primary clone on its current branch with its
index and working files intact. Work in the primary clone only when the user explicitly asks for it.

Agents write the code here. Optimize for [time to certainty](README.md#time-to-certainty), the time between
an edit and evidence that the change works as intended and follows the repository's rules. Use the first
useful diagnostic to fix the mistake, then verify the behavior you changed.

When reviewing this repository, judge onboarding by how soon a new agent can make and verify a correct
change. Give credit to strict checks and boundaries that catch real mistakes. Flag slow checks, misleading
feedback and errors that slip through. A long list of conventions alone tells you little about onboarding.
[REVIEWING.md](REVIEWING.md) says what the repository claims, what would disprove it and what is weak today.

Read `CLAUDE.md`. It is the index of standing context for any coding agent in this repo, and links the rest under `docs/`. Before writing or
changing any Effect Schema, read `docs/standards/schema-first.md`. Every Effect import follows
`docs/standards/effect-imports.md`: each module whole from its own path under its one name, never from `"effect"`;
`bun run check` fails on anything else.

Skills are in `.agents/skills/` (one folder each, with a `SKILL.md`). `.claude/skills/` and `.codex/skills/` hold
links to the same folders, so Claude Code, Codex and other agents that read the Agent Skills layout all find the same
set. `docs/agents.md` has a table of which skill is used when. `.agents/skills/README.md` says which skills are ours and
which are vendored from other people's work, with their licences.

The kit's components are built on ui-sdk (`@ui-sdk/react` on `@ui-sdk/core`, pinned in the root's catalog). Its docs
and skill ship inside the installed packages: read `node_modules/@ui-sdk/react/docs/llms.txt` first, then only the
component pages a task needs (`node_modules/@ui-sdk/react/docs/components/<name>.md`), and for a component built from
behaviours `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and its `references/`. Never read `dist/*.js`; the
`.d.ts` files and the docs are the API. A headless Playwright browser for looking at the app is set up in
`.codex/config.toml` for Codex (read once the folder is trusted) and in `.mcp.json` for Claude Code; the `qa` agent
starts one of its own (`.claude/agents/qa.md`). `docs/kit.md` says how to find a component and how the browsers are set
up ("The browser for QA").

A goal run (`/goal` in Claude Code or Codex) is complete only when `bun run beep goals done <slug>` printed
`goals/<slug>: complete` in that run: never mark a goal complete with your harness's goal tool, or say it is, before
then. `goals/README.md`, "Running a goal with `/goal`", has the condition to launch with and what a run does on the way.

<!-- BEGIN asking-benjamin (rulings R14 and R15, 2026-12-04). Projected by beep; edit the source in beep-effect
     goals/agent-pool-doctrine, not this copy. -->
## Asking Benjamin (every harness)

When work needs Benjamin (a decision, an open question, an approval, a blocked sign-in), ask him with your harness's ask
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

**Do it yourself.** A secret, a token, a sign-in, a console setting, a deploy outside production, a push of a
feature branch, a dev server, cleaning up your own merged worktree, and merging your own green pull request
through the gate are yours to do. Do not plan a step for Benjamin that is one of these, and do not ask leave.

**Secrets.** The `op` shim's service account reads and writes the agent vaults. Create, edit and rotate items
yourself, with the value passed on stdin or generated by 1Password, never in an argument. A new secret goes
straight from where it is made into 1Password; you keep the `op://` reference, not the value.

**Sign-ins.** API or CLI first. In a browser, use the password and one-time code from 1Password. Run
`op-clip "op://<vault>/<item>/<field>"` and press Ctrl+V in the field. The value is available for one paste and at
most 45 seconds. If a sign-in cannot be completed that way (a passkey with no other method, a device approval, a
CAPTCHA), say exactly which screen stopped you and ask with the ask tool; write no script for him to run.

**Still his.** A product or architecture decision. A production release and a production data export. And the
hard stops, whatever a goal says: a payment method or paid plan; deleting or archiving a 1Password item or
vault; deleting a repository, a database or a resource that holds data; adding or removing a member of an
organization or account; DNS or registrar records of a live domain.
<!-- END asking-benjamin -->

# Agent instructions

**Use the thread's T3 worktree.** Leave the primary clone’s branch, index and files untouched unless Benjamin asks.
If the thread has no worktree, make no edits and call `t3_worktree_handoff` as the last action of the turn.
Start children that commit or open pull requests with `delegate_task` and `isolation: 'worktree'`. Review and
research children share the checkout.

Fold dependent work into the open parent pull request or wait for it to land and open against `main`. Never
stack pull requests. Merge only through `bun run beep pr merge <n> --wait --head <sha>`, never through a
systemd timer or a direct `gh pr merge`. See [publication](docs/publication.md).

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
`.d.ts` files and the docs are the API. For checks you run yourself, use
T3's watchable preview browser (`preview_*`) and its recording tools when a recording is wanted. The `qa` agent keeps its own isolated
headless Playwright browser. See [The browser for QA](docs/kit.md#the-browser-for-qa).

A goal run (`/goal` in Claude Code or Codex) is complete only when `bun run beep goals done <slug>` printed
`goals/<slug>: complete` in that run: never mark a goal complete with your harness's goal tool, or say it is, before
then. `goals/README.md`, "Running a goal with `/goal`", has the condition to launch with and what a run does on the way.

## Standing rules

Add each temporary rule here with the date Benjamin gave it (YYYY-MM-DD) and remove it when it expires.

- **2026-12-24: no deployments until further notice.** Make no deployment from this repository: no `alchemy deploy`
  to an account, no `bun run beep infra setup` without `--dry-run`, no GitHub stack apply, no hosted trial and no
  release. The app has no production, staging or preview. Work and check locally (`bun run dev`,
  `bun run beep infra dev`, tests). This pauses every earlier leave to deploy, in any page, goal or decision, and in
  the section below. Only Benjamin lifts it ([decision](decisions/2026-12-24-no-deployments-until-further-notice.md)).

<!-- BEGIN asking-benjamin (rulings R14, R15 and R18, 2026-12-24). Projected by machine-tools; edit dankstation-ops
     machine-tools/src/models/asking-benjamin.md, not this copy. -->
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
- **No answer after one hour.** If every option is easy to undo, take your recommended one, write down that you chose
  it, and tell him. Spending, deleting, production, access and anything hard to undo always wait for him. Never mix
  the two kinds in one round. An open ask tool does not time out, so in T3, just before you ask, schedule a one-time
  task 60 minutes ahead (`schedule_task`, `bindToCurrentThread: false`). Its prompt gives this thread's id and the
  question, and says: find that question with `t3_pending_request`; if it is still open, answer it with "No answer
  after one hour. A timed job sent this, not Benjamin. Take your recommended option."; then settle your own thread.
  Delete the task when he answers. Outside T3, keep waiting.
- **More than 50 helpers.** Ask before one job starts more than 50 helpers (sub-agents, Workflow children and
  delegated threads, at every level together). This question always waits for him.
- **A hand-back with nothing for him** ends with exactly one of these: "Finished. Nothing needs Benjamin." when nothing
  is left in this thread, or "Not finished: <what is running or left, and what starts it again>. Nothing needs
  Benjamin."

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

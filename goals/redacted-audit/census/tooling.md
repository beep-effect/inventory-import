---
type: Reference
title: "Sensitive values: tooling and the root"
description: "What the 2026-12-03 census read in tooling and the root: each sensitive value, where it is declared, who needs it clear and where it could leave as text. A reader's report, not yet a verdict."
about: goals/redacted-audit
---

# Sensitive values: tooling and the root

Read on 2026-12-03 at main `1fdb0268` by one reader of the census run; a claim marked as a leak was traced by
that reader, and [the critic](critic.md) re-read some. Nothing here is a verdict.

Scope as the reader stated it: packages/tooling (one package: packages/tooling/tool/cli, the beep CLI, 276 src .ts files, 26 command groups) plus root *.ts (alchemy.run.ts, traits.ts, vitest.shared.ts) and .github/workflows/*.yml read as text

Counts: token: 2 sites (TURBO TOKEN plain before wrap; GH_TOKEN never read by the CLI). secret: 2 (EnvLine values; job-level deploy secrets in workflows). api-key: covered by traits.ts (already Config.Redacted) and the outranking check (already Config.Redacted); none unprotected. password: 0 in code (preview password minted unread, referenced only; dump file holds hashes, see file-content). email: 0 held in tooling code; 2 indirect (PREVIEW_ACCESS/SIGN_UP lists in workflows, Cloudflare account names that may contain an email). file-content: 1 (database dump text). os-path: 3 groups (RepoError/Repo.root absolute paths, LookupFailed.reason, HOME/TMP/worktree paths). person-id: 2 (PR provenance session ids/titles, USER/gh login). typed-text: 2 (tool stderr in messages, hook payloads). url: 1 (TELEMETRY_COLLECTOR_URL var). other: 2 (Cause.pretty fallback sink, ToolRun env). Actual leaks today: 1 (session ids, and opted-in titles, published in public PR bodies by design).

## Already redacted

- packages/tooling/tool/cli/src/commands/Ci/Ci.schema.ts:36-39 RunnerLine.Secret.value: S.Redacted(S.String); Runner.service.ts:54-63 `written` unwraps with Redacted.value only for the GITHUB_ENV file, `shown` prints `NAME=<redacted>` on a workstation (asserted in test/Ci.test.ts:396)
- packages/tooling/tool/cli/src/commands/Ci/Ci.schema.ts:205-214 CacheSettings.token: S.Redacted(S.NonEmptyString), built by Ci.rules.ts:128 `Redacted.make(token)`, handed out as RunnerLine Secret TURBO_TOKEN (Ci.rules.ts:139)
- packages/tooling/tool/cli/src/commands/Infra/InfraSetup.task.ts:289 `Config.option(Config.Redacted(name))`: the outranking-variables check (CLOUDFLARE_API_TOKEN, OP_SERVICE_ACCOUNT_TOKEN, GH_TOKEN, OPENROUTER_API_KEY ... InfraSetup.rules.ts:91-115) reads only whether each is set, as Redacted, and never a value
- traits.ts:18 `OpenRouterClient.layerConfig({ apiKey: Config.Redacted("OPENROUTER_API_KEY") })`
- Design guards already present (not Redacted but relevant): Workstation.service.ts:8-12,66 (secret-producing tools get the terminal or `quiet` with stdout discarded; `Given` env is documented 'not secrets'); InfraSetup.task.ts:12-27 (no secret read, printed or put in argv; preview password minted by `op-human item create --generate-password` unread, only its op:// reference written); InfraSetupSteps.rules.ts:404,428,447 (Cloudflare token reaches cf/curl only inside `op-human run --env-file`, Bearer header via stdin, never argv); Laws/PrivatePaths.check.ts:2-34 refuses absolute home paths and ~/.claude in scratchpad files and names file:line, never the hit; a `laws keys` law covers key-shaped strings (not read)

## Sites

### 1. sharedCacheStep settings.token (TOKEN env -> Option<string> before Redacted.make)

- Kind: token
- Declared at: packages/tooling/tool/cli/src/commands/Ci/Ci.task.ts:99,206
- Held as: Config.String via `given()` -> O.Option<string> (plain), wrapped in Redacted only later at Ci.rules.ts:128; the `sharedCache` parameter type at Ci.rules.ts:121 is `token: O.Option<string>`
- Consumers: 3 (Ci.task.ts:206, Ci.rules.ts:121-128, test/Ci.test.ts)
- Needs the clear value: Written to GITHUB_ENV as TURBO_TOKEN for turbo (Runner.service.ts:55)
- Sinks: None found today: ConfigError mapped to RepoError at Ci.task.ts:210-213 carries cause.message (variable name, not value). Possible: the plain Option<string> window means any future log/annotate of `settings` prints it; GitHub masks it only because it originates from secrets.TURBO_CACHE_* (ci.yml:86); Runner never emits ::add-mask::
- Reader's suggestion: Read it as Config.Redacted("TOKEN") (Config.option + filter non-empty on the Redacted) so the clear string never exists as a plain Option; change sharedCache's parameter to O.Option<Redacted<string>>. Optionally emit `::add-mask::` in Runner.written for Secret lines when GITHUB_ENV is set
- Cost: small: two files, one test

### 2. Repo.root / Repo.cwd (absolute) and every RepoError.message built from a path

- Kind: os-path
- Declared at: packages/tooling/tool/cli/src/Repo.service.ts:120-123 (root, cwd), 115-116 `unreadable`, 203-238 exists/text/write/json errors, 251-254 Entry.path = path.join(dir,name); RepoError at Cli.errors.ts:110-117 (path: S.String, message: S.String)
- Held as: plain string; RepoError.path and .message are S.String
- Consumers: repo.root 322 uses in 84 files; RepoError.make 99 in 49 files; Formatter.format(cause) inside messages 25 in 16 files
- Needs the clear value: File-system calls, spawning tools with cwd, and the person's sentence that names the file. Most callers pass repo-relative paths (CreatePackage, Patches, Deps, ConfigSync messages are relative); but repo.entries/files/tree return absolute paths (Repo.service.ts:251) and many callers pass repo.join(repo.root, ...) so errors then name an absolute path
- Sinks: Ending.rules.ts:43-55 prints RepoError.message to stderr (Console.error) at the end of every run; Repo.service.ts:293 `${cwd} is not inside a repository` (absolute cwd); Formatter.format(PlatformError) embeds the absolute path the OS reported; in CI these logs are public (paths there are /home/runner/work/..., harmless); locally they hold /home/<user>/... in terminal and agent transcripts
- Reader's suggestion: Do not Redact paths (the person must read them). Instead give RepoError a repo-relative path type (e.g. a RepoPath brand produced by repo.relative) and say messages relative to the root; keep absolute only in the cwd-outside-repo case. This is a tension question for Benjamin, not a Redacted wrap
- Cost: large: 99 RepoError sites, 322 root uses; message wording changes ripple into tests

### 3. endingText fallback Cause.pretty for any non-RepoError failure

- Kind: other
- Declared at: packages/tooling/tool/cli/src/Ending.rules.ts:43-55; also Laws/Failures.check.ts (2 uses), Alchemy/AlchemyRepin.task.ts (1)
- Held as: Cause.pretty(cause) -> string printed with Console.error
- Consumers: 1 root sink (bin.main.ts:52 tapCause(sayEnding)) covering every command
- Needs the clear value: Defect diagnosis
- Sinks: Ending.rules.ts:55 Console.error: prints every field of any failed error not in AlreadySaid/RepoError, e.g. SetupStopped, DumpStopped, LookupFailed, ConfigError, PlatformError with absolute paths. Any future error class carrying a plain secret field would be printed whole; a Redacted field would print <redacted>
- Reader's suggestion: This is the sink that makes Redacted pay off in the CLI: any error field holding a token, env value, or person value must be S.Redacted so Cause.pretty prints <redacted>. Add a law/test: no S.TaggedError field named *token*/*secret*/*password*/*key* of plain S.String
- Cost: small (rule + test); medium if it becomes a law

### 4. DatabaseDump `dump` text (every person's email and password hash) and `file` path under $HOME

- Kind: file-content
- Declared at: packages/tooling/tool/cli/src/commands/Infra/DatabaseDump.task.ts:378-379 (folder/file), 455-461 (dump = readFileString), 240-254 home: S.Option(S.String)
- Held as: plain string (dump), plain string path (absolute, under HOME)
- Consumers: dump: 2 (row count, tooLongToRestore which returns table names and counts only); file: 7 messages; home: Infra.command.ts:182 Config.String("HOME")
- Needs the clear value: dump only for counting INSERT lines and statement lengths; file path told to the owner so he can rm it
- Sinks: dump content: none found (only counts and table names leave, DatabaseDump.task.ts:466-475). file path: printed via workstation.say/Console.log and DumpStopped.message (lines 385, 400, 461, 466, 474) to the owner's terminal: absolute /home/<user>/inventory-dumps/<stage>-<time>Z.sql
- Reader's suggestion: Hold the read dump as Redacted<string> (or stream-count without materializing a string) so a future log of it cannot print rows. Keep the path clear (owner needs it), optionally say it as ~/inventory-dumps/...
- Cost: small

### 5. EnvLine.Assignment.value (lines of op.env / op.env.local / root .env)

- Kind: secret
- Declared at: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts:271-281 (EnvLine), 319-334 envLineOf/envLinesOf
- Held as: S.String
- Consumers: 23 refs in 2 files (InfraSetup.schema.ts, InfraSetup.rules.ts: referenceGiven, withReference, namesIn); InfraSetup.task.ts:275-280 reads root .env text only for names
- Needs the clear value: Round-trip writing (envTextOf) when a reference is added; checking a value is an op:// reference
- Sinks: None found: messages say 'The line was not printed' (InfraSetup.task.ts:767). Possible: by contract these files hold op:// references, but a person who pastes a raw secret into op.env.local or the root .env has it held as plain S.String; root .env text (InfraSetup.task.ts:279) is a plain string in scope and would print whole if a decode/ConfigError ever reached Cause.pretty
- Reader's suggestion: Make Assignment.value S.Redacted(S.String) (encode via Redacted.value in envTextOf); compare reference shape on the Redacted. Hold the root .env text only long enough to extract names
- Cost: small: 2 files plus InfraSetup tests

### 6. Provenance sessionFacts threadId / sessionId / threadTitle / sessionName (PR body footer)

- Kind: person-id; traced leak
- Declared at: packages/tooling/tool/cli/src/commands/Pr/Provenance.schema.ts:501-512; sourced in Pr/Session.task.ts:163-254 and SessionSources.service.ts:192-280 (~/.claude/sessions/<pid>.json, ~/.claude/projects/*/<id>.jsonl tail, ~/.codex/state_5.sqlite, ~/.codex/session_index.jsonl)
- Held as: SessionKey brand / Title (plain strings)
- Consumers: sessionId|threadId 56 refs in 5 files; titles gate 15 refs in 5 files
- Needs the clear value: Published in the PR body footer (Provenance.rules.ts:286-289 keyOf, 129-144 visible list) by design; titles only when git config beep.provenance.titles is set (Provenance.rules.ts:313,360)
- Sinks: PR body on GitHub (public repository per deploy.yml comments 'this repository's logs are public'): session/thread ids always, session titles (text a person typed) when opted in. Pr.task.ts:384 prints notes to the terminal
- Reader's suggestion: Not a Redacted case (publishing is the feature). Question for Benjamin: whether session ids and titles belong in a public PR body; if titles stay opt-in, keep them as Redacted<Title> until the footer renderer, so nothing else prints them
- Cost: small for the Redacted holding; the publishing choice is his

### 7. LookupFailed.reason (session source lookup failures)

- Kind: os-path
- Declared at: packages/tooling/tool/cli/src/commands/Pr/Sources.schema.ts:41-49; built at SessionSources.service.ts:146-147 `reason: firstLine(cause.message)`
- Held as: S.String
- Consumers: 26 refs in 5 files
- Needs the clear value: Diagnostic note for the person
- Sinks: Session.task.ts:95 note `provenance: ...: ${lookup} failed (${reason})` printed to terminal via Pr.task.ts:384/Pr.command.ts:21; a PlatformError message's first line carries the absolute path under $HOME (/home/<user>/.claude/projects/<slug>/<session>.jsonl). The `lookup` names are deliberately tilde-form ("~/.claude/projects"). Not checked: whether notes also reach the PR body (they appear returned beside the footer, not inside it)
- Reader's suggestion: Map reasons to the tilde-form name (as `lookup` already is) or redact the path segment; no Redacted needed
- Cost: small

### 8. SetupOptions.user (USER / --user, stage test_<user>) and approver (gh login)

- Kind: other
- Declared at: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.schema.ts:124 (user), 132 and 546 (approver); read at Infra.command.ts:106 Config.String("USER") and InfraSetup.task.ts:879-893 `gh api user --jq .login`
- Held as: S.String / S.Option(S.String)
- Consumers: options.user 3 refs in 2 files; approver ~6
- Needs the clear value: Stage name test_<user> sent to Alchemy/Cloudflare; approver passed as PRODUCTION_APPROVER to the GitHub stack (InfraSetupSteps.rules.ts:223)
- Sinks: Printed in dry-run steps and stop messages (InfraSetup.task.ts:1027) to the owner's terminal; stage name becomes a Cloudflare resource name
- Reader's suggestion: Leave clear (it is an identifier the person chose and the platform needs); note only
- Cost: small

### 9. Cloudflare Account.name from `cf auth whoami` / zone answers

- Kind: other
- Declared at: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.task.ts:136-150 (WhoAmIAnswer, accounts: S.Array(Account)); used 326-536, InfraSetupProfile.task.ts:158,253
- Held as: S.String (account name), CloudflareId pattern (InfraSetup.schema.ts:394)
- Consumers: ~20 messages in 3 files
- Needs the clear value: Shown to the owner to choose an account; compared with --preview-account/--production-account
- Sinks: Terminal only (workstation.say/confirm/stop). Cloudflare's default account name is "<email>'s Account", so it can carry the owner's email
- Reader's suggestion: Leave clear (needed on screen); ensure it never reaches CI (setup is workstation-only, Infra.command.ts:139)
- Cost: small

### 10. Tool stderr/stdout quoted into messages (reasonOf, onePasswordFailed, gh failures, sqlite3, git)

- Kind: typed-text
- Declared at: packages/tooling/tool/cli/src/commands/Infra/InfraSetup.rules.ts:239-242 reasonOf; InfraSetup.task.ts:238-242 heard; Gh.task.ts:28-33; SessionSources.service.ts:247-251; AlchemyInstall.task.ts:89-90
- Held as: plain string from ToolAnswer.stderr/stdout (Repo.service.ts:363)
- Consumers: ~15 sites
- Needs the clear value: Telling the person in the tool's own words why it failed
- Sinks: SetupStopped.message / RepoError.message -> Console.error. reasonOf falls back to stdout when stderr is empty: for `op-human vault list|item list` and `cf auth whoami` stdout is names/ids/emails, not secret values; none of the `ask` calls reads a secret-bearing stdout by design (Workstation.service.ts:8-12)
- Reader's suggestion: Keep, but forbid the stdout fallback for calls under `op-human run` (asPreviews, tokenAccountIs at InfraSetupProfile.task.ts:223) where a child could echo a filled reference
- Cost: small

### 11. GH_TOKEN / github.token passed to `beep ci security`, `beep ci nightly-failed`, gh via CiGitHub

- Kind: token
- Declared at: .github/workflows/fallow.yml:87, proofs-nightly.yml:56,86,120,151,185,221; packages/tooling/tool/cli/src/commands/Ci/CiGitHub.service.ts:193
- Held as: inherited process env, never read by the CLI (gh reads it)
- Consumers: 7 workflow steps; 1 service
- Needs the clear value: gh authenticates with it
- Sinks: None found: the CLI never reads it into a value; GitHub masks it
- Reader's suggestion: None needed; if the CLI ever reads it, Config.Redacted
- Cost: small

### 12. Job-level deploy secrets: CLOUDFLARE_API_TOKEN, PREVIEW_TEST_ACCOUNT_PASSWORD, PREVIEW_ACCESS (emails), SIGN_UP (emails), OPENROUTER_API_KEY, TELEMETRY_COLLECTOR_AUTHORIZATION

- Kind: secret
- Declared at: .github/workflows/deploy.yml:55-63 (preview), 118-121 (cleanup), 164-176 (staging), 268-281 (production)
- Held as: secrets.* in job-level env:
- Consumers: Every step of each job, including `bun install --frozen-lockfile` (deploy.yml:79,192,295 region), `bun run beep check profile`, `beep ci main-head`, `beep ci release-head`, `beep infra plan-check`, and `bunx alchemy deploy --dry-run` whose output is cat'ed to the public log
- Needs the clear value: Alchemy deploy reads them to configure the stack
- Sinks: Possible: (1) GitHub masks a secret only as the whole string; PREVIEW_ACCESS and SIGN_UP are comma-separated email lists, so a single email printed by the plan (`cat $RUNNER_TEMP/plan.txt`, deploy.yml:91-93 and the staging/prod equivalents) would not be masked. Comments say the plan is printed without --detailed; not checked what Alchemy's plain plan prints for bindings. (2) Install-time lifecycle scripts of dependencies run with every secret in env
- Reader's suggestion: Move secrets from job env to the two alchemy deploy steps only; add `::add-mask::` per email of PREVIEW_ACCESS/SIGN_UP in a beep ci step before the plan is printed
- Cost: small: workflow text plus one ci command

### 13. TELEMETRY_COLLECTOR_URL

- Kind: url
- Declared at: .github/workflows/deploy.yml:175,280
- Held as: vars.* (GitHub variable, printed unmasked in public logs)
- Consumers: 2 jobs, read by the infra stack (outside this area)
- Needs the clear value: The collector address for the Worker
- Sinks: Public Actions log if any step echoes env; a collector URL can embed a key in its query. Not checked whether it does
- Reader's suggestion: Confirm the URL carries no credential; if it can, make it a secret and Config.redacted in the stack
- Cost: small

### 14. HOME / XDG_RUNTIME_DIR / TMPDIR derived paths in hooks and session lookups

- Kind: os-path
- Declared at: packages/tooling/tool/cli/src/commands/Hook/EditHook.task.ts:262-285 (schemaIdiomState under $XDG_RUNTIME_DIR|$TMPDIR|/tmp), Pr/PrHook.task.ts:77 HOME, Pr/PushHook.rules.ts:44-58 `~` expansion, SessionSources.service.ts:148 HOME, MergeCheck.service.ts:132 scratch worktree repo.root/.claude/worktrees/pr-merge-<n>
- Held as: plain strings
- Consumers: ~31 home refs in 5 files
- Needs the clear value: File-system access
- Sinks: MergeCheck.service.ts:189-193 Effect.ignore log Warn `The scratch worktree ${dir} was not removed` (absolute path to stderr); hook failures go to Effect.logDebug (Hook.command.ts:58, EditHook.task.ts:187,221,242, PrHook.task.ts:86, IdiomHook.task.ts:389) with the cause, below the default Info level so not printed unless debug logging is on
- Reader's suggestion: No Redacted; say worktree paths relative to the root
- Cost: small

### 15. ToolRun.env and Repo RunOptions.env / Workstation Given (env handed to child processes)

- Kind: other
- Declared at: packages/tooling/tool/cli/src/Tool.schema.ts:23-30 (env: S.Record(S.String,S.String)); Repo.service.ts:71-87,351; Workstation.service.ts:66
- Held as: S.Record(S.String, S.String)
- Consumers: Tools.data.ts (all env {} or ALCHEMY_TELEMETRY_DISABLED), PatchesRead.task.ts:242, DeprecatedApis.check.ts:325,343, Promises.check.ts:389, AlchemyInstall.task.ts:148 (proxy URLs, cache dir), InfraSetupSteps.rules.ts:210-223 (DEPLOY_WITHOUT_MODEL_KEY, HIDE_TEST_ACCOUNT_PASSWORD, PRODUCTION_APPROVER)
- Needs the clear value: Passed to the child process
- Sinks: None found: no value today is secret; ToolRun is a S.Class, so a future secret put there would print whole in Cause.pretty
- Reader's suggestion: Leave; or type the record value as a union Plain | Redacted if a secret is ever passed
- Cost: small

### 16. Bash hook payload (an agent's whole command line) and edit-hook payloads (file contents)

- Kind: typed-text
- Declared at: packages/tooling/tool/cli/src/commands/Hook/Hook.task.ts:30-36 hookPayload; Hook.command.ts:47-63; IdiomHook.task.ts:376
- Held as: plain string from stdin
- Consumers: ~6
- Needs the clear value: Parsed to decide a refusal
- Sinks: Refusal words (PrHook.rules.ts:158-186) quote only title/body-file/PR number, not the command; failures go to logDebug with the cause (not printed at default level). A command line may carry an inline token
- Reader's suggestion: No change needed; note that logDebug of a cause holding the payload would print it under debug
- Cost: small

## Tensions

- Paths are what the person must read: RepoError's own contract (Cli.errors.ts:104-117) is 'the sentence for the person, naming the path', so Redacted is the wrong tool for OS paths; the fix is repo-relative wording, which touches ~99 RepoError sites and their tests.
- The PR provenance footer exists to publish session ids (and optionally titles) in a public repository; redacting them defeats the feature, so whether to publish is a decision for Benjamin, not an audit fix.
- The infra setup command's recorded rule (InfraSetup.task.ts:12-27, Benjamin 2026-11-26) is that it never holds a secret at all; adding Redacted values there would mean it starts reading secrets it now hands to 1Password/op-human run. The right move is to keep not reading them, not to wrap them.
- GitHub Actions masking is whole-string only: the email-list secrets (PREVIEW_ACCESS, SIGN_UP) cannot be protected by Redacted in the CLI because the CLI never sees them; only ::add-mask:: per element or step-scoped env helps.
- S.Redacted in a schema's Encoded side: RunnerLine.Secret.Encoded and CacheSettings.Encoded declare `value/token: Redacted<string>` (Ci.schema.ts:63,222), i.e. these schemas never encode to a plain string; if the goal wants S.RedactedFromValue for wire forms, the Ci schemas are the existing precedent and would need to be reconciled with the SF schema rules (docs/standards/schema-first.md, not read).

## Not checked

- packages/tooling test/ files beyond grep for 'redacted' and '/home/' (fixtures use /home/someone, /home/ben: fake)
- Release, Mutants, Quality, Vendor, Docs, Decisions, Conflicts, Deps, Scratch, Laws (except ledger.ts LEDGER_BASE and PrivatePaths) command groups were only grepped for env reads, token names, tmp/home and author/email reads; no line-by-line read. Grep found no token or secret reads in them.
- The `laws keys` law (key-shaped strings) was not read.
- What Alchemy's plain plan output (`bunx alchemy deploy --dry-run`) prints for secret bindings such as PREVIEW_ACCESS/SIGN_UP, so whether an individual email can appear unmasked in the public log is unverified.
- Whether TELEMETRY_COLLECTOR_URL embeds a credential.
- Whether provenance notes (LookupFailed reasons with absolute paths) ever reach the PR body rather than only the terminal.
- Effect.fn span attributes: no OTLP/tracer is wired in the CLI (only names in EffectModuleNeeds.data.ts), so spans go nowhere today; not checked whether a test layer installs one.
- Root config: only alchemy.run.ts, traits.ts, vitest.shared.ts exist as root *.ts; turbo.json, package.json scripts, .mcp.json, .env* files were not read.
- packages/infra and apps (where the real secret values are consumed) are outside this area.
- Dropped from the list as low value: ledger.ts:1010 LEDGER_BASE (a commit sha), Ci.rules.ts:215 XDG_CACHE_HOME (runner temp), AlchemyInstall proxy env (127.0.0.1 addresses), CheckRunner .turbo log paths (repo-relative or runner paths).

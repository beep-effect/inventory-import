---
type: History
title: The account pool's build night
description: Where each step of the account pool plan stood on the evening of 2026-12-09, and what waits on whom.
---

# The account pool's build night

What each step of the [plan](../PLAN.md) has to say beyond its status word, as of the evening of 2026-12-09.

## Step 1, the fork

The switch rule is [beep-effect/t3code#8](https://github.com/beep-effect/t3code/pull/8). Four reviewers read the
first five commits; a sixth fixes their confirmed findings. `vp run check:changed origin/main` passed. The fork's CI
asks for runners the fork does not have, so its checks never report. It waits on the merge, and then on
`update-t3code-source`, which also merges upstream's `main`, builds and publishes the fleet archive.

## Step 2, beep-effect

The enroll command is [beep-effect/beep-effect#3763](https://github.com/beep-effect/beep-effect/pull/3763). It was
read by hand after the lanes, and a second enroll is now a no-op against what T3 Code writes back. It is not
mergeable yet: the Fallow lane finds 14 functions in the pool files too complex. The command runs from its branch
meanwhile.

## Step 3, this repository

The skill, `docs/account-pool.md` and the packet are in pull request 1537.

## Steps 5 and 9, Benjamin's sign-ins

Step 5 waits on Benjamin at a browser: one sign-in and one pasted code for each of the four Claude plans, through
`accounts pool token <plan>`. Step 9 waits on him after the machines are enrolled: two ChatGPT sign-ins on each
machine in T3 Code's Settings, Providers.

## Step 5a, the OpenAI API credits

Benjamin claimed the `gmail-2` plan's credits and its key is in 1Password. The `gmail` plan's credits can be
claimed once that plan is seven days old, about 2026-12-16; its entry is in the manifest, marked as not claimed.

## Step 5b, Grok Build on the OpenAI API

`grokx gmail-2` answered in a T3 Code thread. The wrapper and the instance are in the manifest of the enroll
command's branch; they reach `main` with step 2.

## Two things found on the way

- A thread on a credits instance started with approvals on, because Grok Build takes no always-approve default for
  an agent session. The wrappers now add `--always-approve` to an agent start, and the enroll command writes them.
- Each credits account has its own command, `grokc-<account>` or `grokx-<account>`, as each Claude plan has
  `claude-<plan>`.

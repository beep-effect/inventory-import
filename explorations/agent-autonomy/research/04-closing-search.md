---
type: Research
title: The closing search
description: Every tracked line that still names the retired 1Password helper in the three repositories after the rewrites, by class, and what is left outside them.
---

# The closing search

Run on 2026-12-04 over the default branch of each repository, after the rewrites of
[onepassword-write-route](../../../goals/onepassword-write-route/PLAN.md). A count is of matching lines.

## What is left, by class

| Class | Files | Lines |
| --- | ---: | ---: |
| Frozen log | 1 | 1 |
| Answered decision | 4 | 7 |
| Dated history, receipt or audit | 19 | 26 |
| This packet's description of the old route | 5 | 9 |
| Live when searched | 6 | 20 |

The first four classes keep their words ([decision](../decisions/2026-12-04-history-keeps-its-words.md)).

## The live lines

- **DankStation Ops, 10 lines in five files** (`procedures/prc-corpus-backup.md`, `scripts/README.md`,
  `scripts/gitlab-agent-token.sh`, `scripts/setup_corpus_credentials.py` and its test). The search read `main`
  before that repository's write-route merge request landed; the request rewrote all five and merged the same day.
  Not searched again after the merge.
- **This repository, 10 lines in `goals/infra/PLAN.md`** (348, 350, 442, 450, 457, 458, 473, 507, 508, 519). Three
  are dated proof lines. Seven describe the setup command as it was built. A plan's prose on `main` is not rewritten,
  so they stay, and a row added to that plan points to the command as it is now.
- **beep-effect, none.**

## Outside the three repositories

- Seven Claude memory files of other projects taught the old route and were rewritten, each with a dated backup
  beside it.
- Codex keeps one generated memory row that names the helper, in the table `stage1_outputs` of each of its two
  memory databases. They were counted read-only and are not removed: the databases are open while Codex runs.
- dankserver's three SecOps scripts wait for their own identity
  ([decision](../decisions/2026-12-04-secops-provisioning-gets-its-own-identity.md)).
- No session was restarted. A session started before the token changed may still hold the old one.

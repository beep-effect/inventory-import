---
type: Decision
title: Local checks before pull request publication
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - PR-equivalent checks
  - Always run every check
  - Target recent failures
  - Pre-push hook
  - Publication command only
  - Start in advisory mode
  - Lefthook for pre-push
  - Lefthook for all hooks
  - Use native Git hooks
  - Draft with evidence
  - Block every push
  - Ask me each time
  - Pin base per run
  - Recheck before push
  - Offline preflight
  - Include live preview
  - Leave deploys hosted
recommended: PR-equivalent checks
answer: PR-equivalent checks
superseded_by:
  - "explorations/check-selection/decisions/2026-12-05-local-runs-the-first-stage-only#run every locally reproducible check that hosted CI selects for that change"
---

Benjamin chose **PR-equivalent checks** (recommended) over **Always run every check** and **Target recent failures**. Before publishing or updating a PR, test the proposed merge with freshly fetched main and run every locally reproducible check that hosted CI selects for that change.

Benjamin chose **Pre-push hook** (recommended) over **Publication command only** and **Start in advisory mode**. A repository-managed Git hook verifies the exact commit and base on ordinary feature-branch pushes. A CLI command exposes the same check for advance verification and diagnosis.

Benjamin chose **Lefthook for pre-push** (recommended) over **Lefthook for all hooks** and **Use native Git hooks**. Pin Lefthook, install it through existing repository setup, and pass Git's push input to the repository CLI. Preserve and verify the existing documentation hooks in a fresh clone and a linked worktree.

Benjamin chose **Draft with evidence** (recommended) over **Block every push** and **Ask me each time**. Permit explicitly requested draft publication when the same failure reproduces on untouched main, with both failure receipts and a link to the shared repair. Require a green combined tree before marking the PR ready.

Benjamin chose **Pin base per run** (recommended) over **Recheck before push**. Record the tested head, fetched base, and prospective merge tree. If main advances during that run, publication may proceed on that receipt; the existing merge gate checks the latest main.

Benjamin chose **Offline preflight** (recommended) over **Include live preview** and **Leave deploys hosted**. Run relevant local builds and supported dry runs, identify checks only the hosting provider can verify, and teach the trait and skill how to triage those failures.

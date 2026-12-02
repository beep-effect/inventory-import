---
type: Decision
title: "Step 7, part 17 keeps infra setup's checks of the reference files"
date: 2026-12-02
state: answered
---

**Decision:** Census line 146 is `filesStop` in `packages/tooling/tool/cli/src/commands/Infra/InfraSetupSteps.rules.ts`,
the checks across fields of the two reference files. In order, they are: a stray line in `op.env`, the token's
references in `op.env`, both or neither of the token and the account id, staging without them, then PREVIEW_ACCESS
and SIGN_UP as references. Should these move into a References schema decoded from the `EnvFile` codec, with one
filter per check?

**Answer:** No, keep it. Benjamin delegated this decision to the orchestrator (night of 2026-12-02). The orchestrator
chose to keep it, and the agent recommended the same.

**Why:** The order of the checks is the rule: the first that fails stops the run, and each one is a sentence the
person reads and acts on. A schema would hold each check as `S.makeFilter` wrapping the same function and take the
first issue. That would only wrap the functions, and the order would be harder to see. The census's reasons are "a
codec would only wrap the function" and "a sentence the person reads".

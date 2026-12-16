---
type: Decision
title: "the invited sign-up emails are a Worker secret"
date: 2026-11-30
state: answered
governs:
  - packages/infra/src/Inventory.stack.ts
  - packages/infra/src/internal/deployment.ts#redactedTextOf
---

I chose; the agent recommended the same. The package quality loop's review of `@beep/infra` (#410, round 1) held a
finding: the app stack read `SIGN_UP`, the emails that may make an account, as text and handed it to the Worker as a
plain string. Alchemy's Worker provider binds a string as `plain_text` and a `Redacted` value as `secret_text`, so on
staging and production the invited addresses sat in the Worker's settings as plain text, readable by anyone with the
Cloudflare account. The repository stack already wrote the same value to GitHub as a secret. Checked before the dialog:
both environments set the secret, and the last deploys (production 5b25db8c, 2026-11-25; staging ca2e9825,
2026-11-30) bound it as a string. Asked through the orchestrator's dialog on 2026-11-30, as the one held finding found
live on a deployed stage.

- Question: the invited sign-up emails sit on the staging and production Workers as plain text; fix it now?
- Answer: "Fix now (Recommended)": the stack reads `SIGN_UP` as a `Redacted` value (`redactedTextOf` in
  `packages/infra/src/internal/Deployment.config.ts`), so the Worker binds it as `secret_text`. Only an empty value
  counts as absent, as before; every other byte is kept. The app reads the same string at run time, since Cloudflare
  hands a secret to the Worker as text.
- Rationale: an email list is personal data, and the GitHub side already treated it as a secret. Rejected: waiting for
  the goal's ranked list at its end (it stays plain text until then); leaving it (the account has one owner today).
- Lands with: its own pull request from `main`. Staging switches on its next deploy, production on its next release;
  nobody in the loop deploys it.
- Reverse: read it with `textOf` again; the next deploy binds it as `plain_text`.

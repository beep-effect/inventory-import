---
type: Decision
title: "The deploy tokens are revoked while deployments are paused"
date: 2026-12-24
state: answered
chose: benjamin
asked: dialog
options:
  - "Revoke them"
  - "Leave them"
recommended: "Revoke them"
answer: "Revoke them"
---

# The deploy tokens are revoked while deployments are paused

**Question.** The workflows are off, but the tokens they deployed with still worked. Should they?

**Answer.** I chose to revoke them. The agent recommended the same. The Cloudflare tokens for production, staging and
previews and the key to the staging sign-in database no longer work, and their copies in GitHub's environments are
deleted. Nothing was deleted from 1Password: the items hold values that no longer work. No other project's token was
touched.

A person signed in to Cloudflare on their own machine can still reach the accounts, so this backs the rule in
[no deployments until further notice](2026-12-24-no-deployments-until-further-notice.md) and does not replace it.

**Reversal.** Make new tokens when deployments resume.

---
type: Decision
title: "A Discord bot of the app's own posts the team channel's notices"
date: 2026-12-17
state: answered
chose: benjamin
asked: dialog
decides: goals/alchemy-domain-uptake#8
options:
  - "New inventory bot"
  - "Reuse the dev bot"
  - "Hold the binding"
recommended: "New inventory bot"
answer: "New inventory bot"
---

Asked as catalog-46 (the team channel's notice, decisions 52 and 53) reached the deploy binding of the bot's token.

**Question:** 1Password held no Discord bot made for this app, only a development bot's token and another project's
bot. Which bot posts an import's notice to each organization's channel?

**Answer:** I chose a new bot for the app; the agent recommended the same. The agent creates a Discord application
named for the app in the developer portal, keeps its token in 1Password, and binds it to production's model Worker. Its
only permission is to send messages, and its name tells an organization's members where a notice comes from. An
organization's admin invites it to their server before setting the channel.

Rejected: the development bot (production notices under its name, sharing its limits and permissions) and holding the
binding until later.

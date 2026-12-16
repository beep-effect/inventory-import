---
type: History
title: Isolated staging account authorization
description: The scope of the free staging account and credential provisioning approved during the audit.
---

# Isolated staging account

On 2026-12-04 Benjamin authorized creation of a free, standalone Cloudflare account named Inventory Import Staging, its dedicated credentials, and verification of the provider boundary. Automatic deployment stays blocked. The legacy stage and its D1 and Durable Object records stay in place. The [data continuity decision](../../../explorations/ideal-architecture/decisions/2026-12-04-preserve-staging-at-account-cutover.md) governs any future migration.

Cloudflare created the free standalone staging account. Account metadata distinguishes it from both production and preview. The preview administrator inspected both policies on the active preview token. Each policy is limited to the preview account. A separate staging test password was generated in the agent vault. The creator completed a fresh staging-only administrator sign-in. The account token verification endpoint reported the staging deploy token active. Its management record contained one allow policy limited to the staging account, with five deployment permissions. The ignored local configuration holds only 1Password references. The empty Alchemy profile selected the named credentials supplied to its child process, and a read-only verification returned the same active token. No deploy token was stored in the profile.

These controls isolate the destination. The legacy stage and its records still reside on the preview account. GitHub settings, traffic, D1 and Durable Objects were left in place during provisioning.

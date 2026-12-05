---
type: History
title: Isolated staging account authorization
description: The scope of the free staging account and credential provisioning approved during the audit.
---

# Isolated staging account

On 2026-12-04 Benjamin authorized creation of a free, standalone Cloudflare account named Inventory Import Staging, its dedicated credentials, and verification of the provider boundary. Automatic deployment stays blocked. The legacy stage and its D1 and Durable Object records stay in place. The [data continuity decision](../../../explorations/ideal-architecture/decisions/2026-12-04-preserve-staging-at-account-cutover.md) governs any future migration.

Cloudflare created the free standalone staging account. Account metadata distinguishes it from both production and preview. The preview administrator inspected both policies on the active preview token. Each policy is limited to the preview account. A separate staging test password was generated in the agent vault. The creator's previous OAuth grant could administer production only, so minting the staging deploy token requires a fresh administrator sign-in.

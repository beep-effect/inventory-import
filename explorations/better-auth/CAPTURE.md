---
type: Capture
title: "Better Auth request"
description: "Benjamin's request for the provider-first Better Auth exploration, preserved verbatim."
---

# Capture

## 2026-12-03

```markdown
# BetterAuth Plugins & features I want to enable.

Bellow are the various [better-auth](https://better-auth.com/llms.txt) (cloned locally in `/home/elpresidank/YeeBois/references/better-auth`) plugins & additions I want to make to our better-auth configuration. Many of these will require use to likely migrated current implementations of similar things or integrate more closely with.

- [Two Factor](https://better-auth.com/docs/plugins/2fa)
- [Username](https://better-auth.com/docs/plugins/username)
- [Phonenumber](https://better-auth.com/docs/plugins/phone-number)
- [Email OTP](https://better-auth.com/docs/plugins/email-otp)
- [Passkey](https://better-auth.com/docs/plugins/passkey)
- [SSO](https://better-auth.com/docs/plugins/sso)
  - [OIDC](https://better-auth.com/docs/plugins/sso/oidc)
  - [SAML](https://better-auth.com/docs/plugins/sso/saml)
  - [Domain Verification](https://better-auth.com/docs/plugins/sso/domain-verification)
  - [Users and organizations](https://better-auth.com/docs/plugins/sso/provisioning)
- [SCIM](https://better-auth.com/docs/plugins/scim)
- [Captcha](https://better-auth.com/docs/plugins/captcha)
- [Have I Been Pwned](https://better-auth.com/docs/plugins/have-i-been-pwned)
- [I18n](https://better-auth.com/docs/plugins/i18n)
- [Last Login Method](https://better-auth.com/docs/plugins/last-login-method)
- [Multi Session](https://better-auth.com/docs/plugins/multi-session)
- [One-Time Token](https://better-auth.com/docs/plugins/one-time-token)
- [Open API](https://better-auth.com/docs/plugins/open-api) (ideally we figure out how to add this with the existing http-api swagger)
- [JWT](https://better-auth.com/docs/plugins/jwt) not sure if this makes sense investigate & align with me using /grill-with-docs
- [One Tap](https://better-auth.com/docs/plugins/one-tap) & [oauth-provider](https://better-auth.com/docs/plugins/oauth-provider)
  - [Google](https://better-auth.com/docs/authentication/google)
  - [Microsoft](https://better-auth.com/docs/authentication/microsoft)
- [Admin](https://better-auth.com/docs/plugins/admin)
- [Agent Auth](https://better-auth.com/docs/plugins/agent-auth)
- [Api Key](https://better-auth.com/docs/plugins/api-key)
- [Organization with](https://better-auth.com/docs/plugins/organization)
  - [Teams](https://better-auth.com/docs/plugins/organization#teams)
  - [Team Permissions](https://better-auth.com/docs/plugins/organization#team-permissions)
  - [Dynamic Access Control](https://better-auth.com/docs/plugins/organization#enabling-dynamic-access-control)
- [MCP](https://better-auth.com/docs/plugins/mcp)
- [Device Authorization](https://better-auth.com/docs/plugins/device-authorization)
- [CIMD](https://better-auth.com/docs/plugins/cimd)
- [Test Utils](https://better-auth.com/docs/plugins/test-utils)
- [Stripe](https://better-auth.com/docs/plugins/stripe)
- [Dub](https://better-auth.com/docs/plugins/dub)

We want to setup cloud provider requirements first with [alchemy](alchemy.run/llms.txt) & [distilled](https://distilled.cloud/) source code for distilled & alchemy in:

- [alchemy](~/YeeBois/references/effect/alchemy)
- [distilled](~/YeeBois/references/effect/distilled)

Explore the examples & apis of those projects to find idiomatic solutions

I want you to open a new exploration packet first & run deep-research & /adhd to arrive at the best solutions & implementations.

Complete refactors or restructuring are completely warrented to ensure that our virtical slices align.

use /grill-with-docs to ask clarifying questions, align with me & lock in decisions
```

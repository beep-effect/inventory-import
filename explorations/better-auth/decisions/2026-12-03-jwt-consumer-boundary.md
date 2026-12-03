---
type: Decision
title: "Which callers get tokens signed by Inventory"
date: 2026-12-03
state: answered
chose: benjamin
asked: dialog
options:
  - "OAuth and MCP only"
  - "Also a named service"
  - "Defer issuing tokens"
recommended: "OAuth and MCP only"
answer: "OAuth and MCP only"
---

# Which callers get tokens signed by Inventory

**Question.** Should Inventory sign tokens only for approved OAuth clients accessing a defined API or MCP resource, also issue session-derived tokens to a named service, or wait for a concrete integration?

**Recommendation.** Keep the site and model Worker on the session and current-member lookup. When the first included client is agreed, introduce the JWT signing plugin under the OAuth/MCP provider profile, with a scoped resource and the issuer's key set. The standalone session-token endpoint and header would otherwise create a second grant for a browser session. Google, Microsoft and customer SSO do not require issuing that grant.

**Consequences.** An additional service needs a named audience, consent or other authority, lifetime, tenant resolution, revocation rules and tests of those rules. Deferring issuance defers Inventory's OAuth, MCP and provider-backed CLI journeys while leaving inbound identity providers available. The first client, permissions and consent experience are subsequent decisions.

**Reversal.** Add a newly named resource and its verification contract, or retire a client after withdrawing its grants. Plan issuer or key changes with outstanding tokens in view. [Issuer research and tested API contracts](../research/04-issuer-and-api-reference.md)

**Answer.** Benjamin chose OAuth and MCP only, as recommended. Use a single provider-mode issuer to sign scoped grants for named resources. Keep existing browser and model sessions. Selecting clients, resources and operations remains a product decision.

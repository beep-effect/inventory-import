---
type: Reference
title: "Schema and unions, census of apps/model"
description: The 3 places the census of 2026-11-30 found in apps/model, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `apps/model`

Read at `739d05b0`. Paths are from `apps/model/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T4 | C23 | `src/Bindings.rules.ts:58` | modelWorkerEnv | secureCookies is encoded to BETTER_AUTH_SECURE_COOKIES by hand (bound.secureCookies ? "true" : "false") while SignIn.layer.ts decodes the same setting with Config.Boolean(secureCookiesBinding).pipe(Config.withDefault(true)): the two halves of one setting are… | A SecureCookiesSetting codec S.Literals(["true", "false"]).pipe(S.decodeTo(S.Boolean, SchemaTransformation.transform({ decode: (s) => s === "true", encode: (b) => b ? "true" : "false" }))) used with… | S |  | kept | `modelWorkerEnv` is a pure function the stack calls while it declares the Worker, and a codec's encode there is `S.encodeSync`, which the type-check refuses (`schemaSync`); `S.encodeOption` would need a fallback the defaults law refuses. The one ternary writes Cloudflare's two words for the boolean. |
| 2 | T2 | C23 | `src/Model.route.ts:40` | servedBy | The request path is split on "/" by hand and segments 1 and 2 are decoded one by one into HostedModel ("usage" \| "catalog") and ApiSegment ("member" \| "server"), any further segment (/usage/member/m-1) allowed by design. | A ModelAddress codec beside HostedModel: S.String.pipe(S.decodeTo(S.Struct({ model: HostedModel, api: ApiSegment }), SchemaTransformation.transformOrFail(...))) that admits the trailing member-id seg… | S |  | moved | |
| 3 | T4 | C17 | `src/Session.layer.ts:83` | asSessionMember / asCatalogMember | verdict.member is copied field by field into Actor.make({ organizationId, memberId: member.id, role }) for usage and CatalogActor.Actor.make({ organizationId, memberId: member.id, name, role, agent: O.none() }) for the catalog (2 sites). | A static on each Actor class beside its schema (SF-8), e.g. Actor.ofMember(verdict.member) in @inventory/usage-domain and CatalogActor.Actor.ofMember(verdict.member) in @inventory/catalog-domain, typ… | L |  | kept | Not a rule on data: each context's `Actor` is built with its own `make` from the member the session verdict carries. A static `ofMember` on each `Actor` would put access's member shape into usage-domain and catalog-domain, which do not depend on access, and catalog-domain's lane (h) meets alchemy-domain-uptake. |

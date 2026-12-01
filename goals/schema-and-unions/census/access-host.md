---
type: Reference
title: "Schema and unions, census of packages/access/host"
description: The 5 places the census of 2026-11-30 found in packages/access/host, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
from: explorations/ideal-architecture
---

# Census of `packages/access/host`

Read at `739d05b0`. Paths are from `packages/access/host/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | U2 | C23 | `src/SessionIdentity.adapter.ts:109` | Sessions.layer.state | The settings pair testAccounts: boolean and testAccountPassword: Option<Redacted> encode three states (off, offered in one click with the repository password, stage's own password with no offer) and are combined by hand with && O.isNone. | A TestAccountsMode tagged union (off \| oneClick \| stagePassword{password}) decoded in Auth.config's authSettings from TEST_ACCOUNTS and TEST_ACCOUNT_PASSWORD, matched with .match in Sessions.state… | M |  | open |  |
| 2 | T4 | C17 | `src/SessionLookup.adapter.ts:33` | pageKeyOf / verdictOf | The page-member header value is built by hand as `${member.id}/${member.organizationId}` and compared as a raw string to the header (line 56) instead of decoding the header into a member key. | PageMemberKey = S.TemplateLiteralParser([MemberId, "/", OrganizationId]) (or S.String.pipe(S.decodeTo(PageMemberKey struct, SchemaGetter.split + transform))) owned by access-contract beside pageMembe… | L |  | open |  |
| 3 | T2 | C23 | `src/internal/authOptions.ts:140` | authRules.trustedOrigins | BETTER_AUTH_URL, already decoded as PublicUrl (a URL) in Auth.config, arrives here as an O.Option<string> baseURL and is re-parsed by hand with S.decodeResult(S.URLFromString) + Result.getOrThrowWith(InvalidAuthBaseUrl) to take its .origin. | Carry the decoded PublicUrl (URL) through AuthOptionsInput.baseURL as O.Option<PublicUrl> and derive origin from it; drop the second parse and the throwing InvalidAuthBaseUrl path | M |  | open |  |
| 4 | T4 | C17 | `src/internal/authOptions.ts:227` | authRules.databaseHooks.session.create.before | Stored member rows are read with adapter.findMany<{ readonly organizationId: string }> and the organizationId used undecoded (a type assertion as the row reader). | Decode the adapter result with S.decodeUnknownEffect(S.Array(S.Struct({ organizationId: OrganizationId }))) (or a small Opaque EarliestMembership row schema) before building activeOrganizationId | S |  | open |  |
| 5 | T4 |  | `src/internal/signedIn.ts:18` | signedIn | Hand mapping of Better Auth's AuthSession (userId, email, activeOrganizationId) into SignedInUser via UserId.make / AccountEmail.make / OrganizationId.make, re-branding raw session strings outside any decode. | A SignedInUserFromAuthSession codec: AuthSession-shaped S.Struct piped S.decodeTo(SignedInUser, SchemaTransformation.transform({ decode: ({ userId, email, activeOrganizationId }) => ..., encode })) d… | M |  | open |  |

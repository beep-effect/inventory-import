---
type: Reference
title: "Schema and unions, census of packages/drivers/better-auth"
description: The 5 places the census of 2026-11-30 found in packages/drivers/better-auth, each with its family, its cluster, what it does and the form proposed, and the state a lane gives it.
about: explorations/ideal-architecture
---

# Census of `packages/drivers/better-auth`

Read at `739d05b0`. Paths are from `packages/drivers/better-auth/`. The families, the clusters and the states are in
[SPEC.md](../SPEC.md). A lane changes only the last two columns of a line.

| # | Family | Cluster | Place | In | What it does today | Form proposed | Effort | Person sees it | State | Why kept |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | T4 |  | `src/BetterAuth.schema.ts:195` | authSessionOf | After decoding AuthSessionAnswer, a hand O.map rebuilds AuthSession.make({ userId: session.userId, email: user.email, activeOrganizationId, expiresAt }) from the nested { session, user } answer. | AuthSessionAnswer as S.OptionFromNullOr(AnswerStruct.pipe(S.decodeTo(AuthSession, SchemaTransformation.transform({ decode: ({ session, user }) => ({ ...session, email: user.email }), encode: ... })))… | S |  | moved |  |
| 2 | T1 | C23 | `src/BetterAuth.service.ts:188` | BetterAuth.layer (tracePrefix, routes) / endpointTemplate | Trailing slashes stripped by hand with Str.replace(/\/+$/, "") on the baseURL pathname (188) and on each SDK endpoint path (202), and Str.replace(/\/$/, "") on the request suffix (102), while AuthBasePathFromOptions (BetterAuth.schema.ts:336) already does the… | One shared RoutePath schema: S.String.pipe(S.decodeTo(S.String, { decode: SchemaGetter.transform(Str.replace(/\/+$/, "")), encode: SchemaGetter.passthrough() })) used by AuthBasePathFromOptions, the… | S |  | moved |  |
| 3 | T4 |  | `src/BetterAuth.service.ts:192` | BetterAuth.layer (routes) | Each value of auth.api is turned into a hand-written TraceRoute interface by a P.hasProperty wall over the unknown endpoint (path must be an AuthEndpoint, options.metadata.SERVER_ONLY === true drops it), method normalised to an array, path stripped of trailin… | An SdkEndpoint struct schema (path: AuthEndpoint, options: { method: S.Union([S.String, S.Array(S.String)]), metadata: S.optionalKey(S.Struct({ SERVER_ONLY: S.optionalKey(S.Boolean) })) }) piped into… | S |  | kept | each value of `auth.api` is a function with properties, and `S.Struct` decodes no function (it answers none), so the `P.hasProperty` walk stays; the path it reads is cut by `RoutePath` (line 2) |
| 4 | U2 | C16 | `src/BetterAuthClient.schema.ts:146` | BetterAuthRefused | status: Option<Int> where None means 'no answer came' and then code and sentence are always None (BetterAuthClient.service.ts:21 unanswered() builds exactly that), so two cases (Unanswered, Refused{status, code, sentence}) hide in one struct of Options. | RefusalKind = LiteralKit(["unanswered", "refused"]) with a kind-tagged reason closed by S.toTaggedUnion("kind") (or two TaggedErrors), consumers branching with .match | L |  | kept | `BetterAuthRefused` is read by access-web's sign-in screen, form, words and session atoms and by the app's session test (lane g's packages); splitting it into two cases changes the error each of them matches |
| 5 | T4 | C23 | `src/BetterAuthClient.service.ts:32` | asked | After decoding ClientAnswer, the error struct { status, code, message } is mapped by hand to BetterAuthRefused.make({ status: O.some(status), code, sentence: message }). | ClientAnswer.error decoded straight to Option<BetterAuthRefused> via S.decodeTo(BetterAuthRefused, SchemaTransformation.transform(...)), so asked only fails with the decoded value | S |  | moved |  |

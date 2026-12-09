---
type: Decision
title: "HTTP rules read form-encoded bodies and the query keys they list"
date: 2026-12-09
state: answered
chose: benjamin
asked: dialog
options:
  - "Extend the guard, then walk"
  - "Sign-in hosts pass all, until landing"
  - "Hold the walk"
recommended: "Extend the guard, then walk"
answer: "Extend the guard, then walk"
supersedes:
  - "explorations/app-mapping-tools/decisions/2026-12-05-a-sign-in-host-gets-reads-and-sign-in-calls-only#a form post to a sign-in host is held"
---

# HTTP rules read form-encoded bodies and the query keys they list

I chose; the agent recommended the same.

## Question

A widely used auth provider's browser client sends every POST form-encoded (`application/x-www-form-urlencoded`),
with its API version, client version and session id as keys of the URL's query. That covers the sign-in steps and,
after sign-in, a token refresh about once a minute. The guard passes an HTTP write only as JSON with no query, so it
refuses the person's sign-in and then every refresh. Nothing reaches the server, but no signed-in walk of such a
target can start. Should the guard be extended first, should a sign-in host pass any method until landing (the
behaviour before `SignIn` rules), or should the walk wait?

## Answer

The guard is extended, generically, and the walk waits for the change.

- An HTTP rule's write may carry a form-encoded body. The guard reads it into the same `body` arguments a JSON body
  gives, every value a string, and judges it by the rule's `fields` as before. A key repeated in the body is refused.
- An HTTP rule's write may carry a query. Each key becomes a `query.<key>` argument and passes only when the rule's
  `fields` list that path. A key the rule does not list refuses the request, as an unlisted body field does.
- Unchanged: a request with a method override (a header or a `_method` key) is refused, a GraphQL path keeps its own
  judge, a socket is refused, and a sign-in host still takes only reads and the target's `SignIn` rules before the
  landing check.

Passing every method on a sign-in host until landing was not taken: it would also pass writes the guard holds today,
and the token refresh after landing would still be refused.

This replaces one attack case of [a sign-in host gets reads and sign-in calls only](2026-12-05-a-sign-in-host-gets-reads-and-sign-in-calls-only.md):
a form post to a sign-in host is held. A form post now passes only under one of the target's `SignIn` rules, judged
field by field like JSON. An unlisted post, a listed write and every other method stay held.

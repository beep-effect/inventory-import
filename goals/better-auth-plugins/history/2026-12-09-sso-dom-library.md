---
type: History
title: "SSO brings the DOM library into the Worker compile"
description: "Step 13's follow-up: contain the DOM library samlify's typings pull in, and check the Worker compile has none."
---

# SSO brings the DOM library into the Worker compile

`@better-auth/sso`'s typings import samlify, whose XML dependencies (`@xmldom/xmldom`, `xpath`) declare
`lib="dom"`. Once the plugin composition imports the SSO plugin, the app's Worker and test compiles type-check DOM
globals that will not exist in the Worker at run time.

Step 13's pull request (#1423) only typed `AUTH_EMAIL` and a test's streamed request options so that both compile
again.

The follow-up: stub samlify's types or keep the SSO plugin's typings out of the Worker compile, then add a check
that the Worker compile has no DOM library.

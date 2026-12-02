---
type: History
title: "Parts built on the night of 2026-12-01"
description: The pull requests that built parts 9, 10, 12, 15, 18, 30 and 31, where a status's one link cannot hold them all, and what each showed.
from: goals/quality-shortlist-build
---

# Parts built on the night of 2026-12-01

Each part below merged through the gate. Parts 21 and 29 are one pull request each, and their status links it. The
word for parts 9, 10, 12, 15 and 18 is the orchestrator's, under Benjamin's delegation
([decision](../decisions/2026-12-01-the-orchestrator-gives-the-word-for-rows-9-10-12-15-18.md)).

## Part 9, `@beep/openrouter` (answer 12)

- [#576](https://github.com/kriegcloud/inventory-import/pull/576): a spent quota is refused at once, not tried again as
  busy. Not seen against the real API with a spent key.
- [#577](https://github.com/kriegcloud/inventory-import/pull/577): the model asked is never reported as its own fallback.
- [#580](https://github.com/kriegcloud/inventory-import/pull/580): AI turned off is said as off, never as a missing key.
  It was seen on screen on port 1345 with `AI_ENABLED=false` and no key. The assistant read "AI is turned off, so the
  rules answered." The words from before are quoted from main's code, not seen.
- [#581](https://github.com/kriegcloud/inventory-import/pull/581): a reply whose created time is no date is a bad answer,
  not a crash.

## Part 10, `@beep/openrouter` (answer 22)

- [#574](https://github.com/kriegcloud/inventory-import/pull/574): a blank API key decodes to no key, so AI is off. The
  app's host already read a blank key as none, so the screen reads the same before and after. The walk is in a comment
  on the pull request.
- [#575](https://github.com/kriegcloud/inventory-import/pull/575): an infinite attempt timeout or deadline is refused,
  naming the setting.

## Part 12, `@beep/better-auth` (answer 6)

- [#585](https://github.com/kriegcloud/inventory-import/pull/585): an abandoned organization switch aborts its request.
  Not seen on screen. What the screen shows while a switch is pending is part 37's (`@inventory/access-web`), and its
  walk covers it.

## Part 15, `@beep/d1` (answer 24)

- [#582](https://github.com/kriegcloud/inventory-import/pull/582): a batch answered for fewer statements than it sent
  dies, naming both counts.
- [#583](https://github.com/kriegcloud/inventory-import/pull/583): `D1Instant` reads only the text it writes. The audit's
  count for the local stores is in the pull request. **The deployed stages (preview, production) are not audited.**
  That audit is on the morning list, since it needs the Cloudflare account.

## Part 18, `@inventory/model-app` (answer 23)

- [#572](https://github.com/kriegcloud/inventory-import/pull/572): the confirm-plan sweep retries a step that D1 failed in
  SQL, and lets a real defect stop the run.
- [#573](https://github.com/kriegcloud/inventory-import/pull/573): a served event gets the Worker's configured logging,
  beside its OTLP logger.

## Part 30, `@inventory/access-host` and `@inventory/access-domain` (answer 16)

- [#587](https://github.com/kriegcloud/inventory-import/pull/587): a role change records only a real change to a current
  member. Three D1 tests fail on main: a change after a removal, two identical requests, and a change made in between.
  No screen: a race cannot be reached from one screen on purpose.
- [#589](https://github.com/kriegcloud/inventory-import/pull/589): an invited email decodes as the key that sign-up
  compares with. Seen on screen with `SIGN_UP` in upper case with spaces. The screen behaves the same on main, since
  the walk goes through the parser that already normalised.

## Part 31, `@inventory/access-domain` and `@inventory/access-host` (answer 24)

- [#590](https://github.com/kriegcloud/inventory-import/pull/590), [#592](https://github.com/kriegcloud/inventory-import/pull/592),
  [#593](https://github.com/kriegcloud/inventory-import/pull/593), [#594](https://github.com/kriegcloud/inventory-import/pull/594):
  the memory twin orders people, memberships, test accounts and recent Activity as D1 does.
- [#595](https://github.com/kriegcloud/inventory-import/pull/595): sign-in hooks fail as named defects, and a malformed
  membership signs in with no organization.
- [#597](https://github.com/kriegcloud/inventory-import/pull/597): a refused request's warning writes a forged `Origin`
  or `Sec-Fetch-Site` as unreadable.

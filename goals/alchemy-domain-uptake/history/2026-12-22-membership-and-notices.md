---
type: History
title: Membership, departure, notices and the local import
description: The checks on December 22 for membership, tenant isolation, the test mailer, suggestion scores and the local stack.
---

# Membership, departure, notices and the local import

I checked [the inventory](../INVENTORY.md) against main at `193956ab0a`. I ran the package tests and controls
one at a time on beep-worker. The controls changed temporary copies. I restored them before running the passing tests.
The last code revision checked on December 22 was `de9dabfbc5`. Nobody sent mail, deleted a real organization's data or deployed a stage.

## The local import and suggestion scores

- **tests-21 met on main.** The [local stack decision](../../../explorations/alchemy-domain/decisions/2026-12-03-the-whole-flow-test-runs-on-the-local-stack-only.md)
  places the [whole import](../../../apps/inventory/test/stack/Stack.slow.test.ts) on the local Workers.
  The sample had 200 rows. The write event, Result and pages of stored items agreed on 155 created and 45 left out.
  On `8bd348d8d3` removing the site's MODEL binding broke this case with an empty RPC response.
  With the binding restored, all nine stack tests passed on `0c70c642af`.
- **usage-10 met on main.** The [pass](../../../packages/catalog/domain/test/SuggestionDeadline.story.test.ts)
  keeps the guard's word, charges the allowance for each score, makes no scoring call when disabled,
  and keeps suggestions on failure or exhaustion. The [adapter](../../../packages/catalog/host/test/Decider.test.ts),
  [display test](../../../packages/catalog/web/test/Review/SuggestionScore.test.ts) and
  [allowance](../../../packages/usage/domain/test/Allowance.story.test.ts) passed.
  Discarding the column scores broke three cases covering distinct scores, a failed call and an exhausted day.

## Membership

- **access-22 partially built.** The [site](../../../packages/access/host/src/Access.http.ts) calls the handlers directly.
  The handler registry and port list are gone. [AccessApis](../../../packages/access/domain/test/AccessApis.api.test.ts)
  builds the complete model layer in memory. Omitting the audit store failed the package type check.
  The [founding decision](../../../explorations/alchemy-domain/decisions/2026-12-16-an-organizations-people-writes-move-to-the-model-at-its-founding.md)
  keeps a writer for organizations without a founding. [Site memory](https://github.com/beep-effect/inventory-import/blob/69b1129c4babad9a7a9128faec9a6bec82070c11/packages/access/domain/src/Access.memory.ts)
  still exercises that path, teams and session lookup. Deleting all of its stores would lose that coverage.
- **access-23 refusal checks built.** [Membership stories](../../../packages/access/domain/test/Members.story.test.ts)
  cover demoting or removing the sole admin, another organization's member and now removing the same member twice.
  [People](../../../packages/access/web/test/People/People.test.ts) checks both sentences. Changing the missing-person
  sentence broke that test. The [HTTP inputs](../../../packages/access/contract/src/People/People.payload.ts)
  and refusals remain in use. The [seed decision](../../../explorations/alchemy-domain/decisions/2026-12-15-the-seed-adds-people-as-each-organizations-first-admin.md)
  sends additions through the same endpoint as the People page.
- **access-24 open.** [Two seed runs](../../../apps/inventory/test/server/SeedPeople.slow.test.ts) preserved six
  memberships for five accounts, including Dana as a viewer in the second organization. The
  [account seed](../../../apps/inventory/seeds/accounts.sql) still writes memberships. Omitting Dana's first link
  made Prairie's founding fail with HTTP 400. [Stored founding](../../../apps/inventory/src/server/Model.route.ts)
  needs a linked active admin. The [seed command](../../../apps/inventory/cli/src/commands/Seeds/SeedPeople.task.ts)
  leaves absent people out on replay. A fresh seed needs to distinguish an absent fixture from a removal and
  preserve the member IDs used by existing records.

## Departure

- **ops-01 partially built.** The [departure decision](../../../explorations/alchemy-domain/decisions/2026-12-15-an-organization-that-leaves-takes-everything-of-its-own.md)
  includes operator activity and preserves accounts shared with another organization.
  The [Access](../../../packages/access/domain/test/Departure.story.test.ts),
  [Catalog](../../../packages/catalog/domain/test/Departure.story.test.ts) and
  [Knowledge](../../../packages/knowledge/domain/test/Departure.story.test.ts) stories select known keys in
  isolated models. Each story deletes the chosen organization's instances and reads the other organization's data.
  Disabling deletion for Organization, Row or WorkItem broke the corresponding story.
  The [three Access](../../../packages/access/domain/test/Departure.prove.test.ts),
  [five Catalog](../../../packages/catalog/domain/test/Departure.prove.test.ts) and
  [one Knowledge](../../../packages/knowledge/domain/test/Departure.prove.test.ts) proofs cover individual deletes.
  A delete proof checks the initial state. The existing [Usage story](../../../packages/usage/domain/test/Allowance.story.test.ts)
  also checks rebuilt views. All seven [Usage verification tests](../../../packages/usage/domain/test/Usage.verify.test.ts)
  passed, including the check for the registered ForgetAllowance rewrite. The new rewrites have no serving registration.
- **ops-02 open.** The [decision on readable rows](../../../explorations/alchemy-domain/decisions/2026-12-03-a-group-s-rows-are-not-sealed.md)
  removed the sealed-field requirement. The operator command, slug check, event and coordinated cleanup remain.
  The API tests still limit the admin surface to founding. They cannot demonstrate refusal of a working departure command.

A complete run needs a way to find historical instances and to stop competing writes and pending reactions.
For example, the [member projection](../../../packages/access/host/src/MemberRowStore.adapter.ts) clears the account
link on removal. Today's roster alone cannot enumerate every old claim. The run still needs to rebuild projections,
remove the organization's D1 and PostgreSQL rows and check all surviving rows for a second organization.
The operator's execution on a real stage stays with Benjamin.

## Test mailer

**access-25 and catalog-45 built for tests.** [Joining](../../../packages/access/domain/test/MailOnAdd.story.test.ts)
addresses the new account once. [Confirming and taking back](../../../packages/catalog/domain/test/MailOnConfirm.story.test.ts)
address the acting member in the import's organization with the counts on each event. Replaying the same trigger
keeps its key. The [restricted sender](https://github.com/beep-effect/inventory-import/blob/0c3df6cb64a1e18c8bc4b9afba1f645697cc238a/apps/inventory/test/server/Mailer.test.ts) uses the distilled Resend
client with a synthetic HTTP transport. It sends each event key as the idempotency header, accepts a duplicate
and does no work without a sender or for a disallowed address. Substituting the admin for the new member, dropping
the event sequence and removing the header each broke the corresponding test.

The policies run only in test models. [Reset by code](../../../apps/inventory/test/server/TrialMail.test.ts)
continues separately. The event counts can differ from the final result after item writes. Production wording,
sender, timing and recipients for corrections still need confirmation before these notices can be enabled.

### December 23 follow-up

Benjamin [chose the original confirmer](../../../decisions/2026-12-23-the-confirmer-receives-the-import-correction.md)
for both notices. The [view](../../../packages/catalog/domain/src/Import/ImportNoticeRecipient.view.ts) keeps the
confirmer with the completion that supplies the final counts. The revised story has Ana confirm and Bo take the
import back. The write creates 145 of 146 planned items and replaces two of three. The walk keeps one of those
145 items. Both calls go to Ana and each retry keeps its own key. These are the new expectations for CI.
December 22's results cover the earlier behavior only.

For departure, [the per-organization list](../../../explorations/alchemy-domain/decisions/2026-12-23-keep-a-list-per-organization.md)
still needs to include historical keys and prevent writes during deletion. No real deletion was attempted.

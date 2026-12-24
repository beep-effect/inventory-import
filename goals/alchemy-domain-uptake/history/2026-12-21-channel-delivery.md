---
type: History
title: One channel call per delivery
description: A refused notice exposed an extra policy retry. Local tests check the fix, the event key and the organization setting.
---

# One channel call per delivery

On the branch based on `efd802da3e`, the new case in
[TellTheChannel.story.test.ts](../../../packages/catalog/domain/test/TellTheChannel.story.test.ts)
answered the first post with `TeamChannelUnavailable`. The story ended with another unanswered
`TeamChannel.post` for the same event. The policy had its own retry schedule on top of the
Discord client's transport retries.

I removed that schedule. The story now sees the policy failure with both `ImportStaged` and
`ImportConfirmed` still recorded. The host can redeliver the event. A failed channel or member
lookup also reaches the host without a local policy retry.

Ten tests passed in five files.

- The channel and policy retry stories checked the two notice texts and event keys, the refused
  delivery and the item writer and take-back retries.
- [TeamChannel.test.ts](../../../packages/catalog/host/test/TeamChannel.test.ts) checked disabled
  delivery, a missing channel, a failed lookup and the same nonce on two deliveries. Its HTTP
  client was scripted. The test does not establish how long Discord retains a nonce.
- The app's `TeamChannelApi.slow.test.ts` and `TeamChannelSetting.slow.test.ts` checked admin
  changes, invalid IDs and organization isolation on the migrated test database.

The Catalog domain type check and lint on the two changed TypeScript files passed.

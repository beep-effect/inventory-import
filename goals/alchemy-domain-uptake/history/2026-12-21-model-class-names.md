---
type: History
title: Check the names the model Worker claims
description: Five models decline legacy data. The staging plan declares the approved Durable Object classes without a former name.
---

# Check the names the model Worker claims

On December 21, starting from `a04ec2c364`, I checked two places where a model
could take over a class that belonged to an earlier Worker.

The [model test](../../../apps/model/test/Models.test.ts) records each call to
the platform while the Worker builds its models and serves their APIs. Access,
Catalog, Knowledge, Usage and Usernames all passed `legacyData: false`.
The earlier recording covered Usage alone.

I temporarily set `legacyData: true` in [Access](../../../apps/model/src/Access.host.ts).
The test reported `Access legacyData=true` in place of `Access legacyData=false`.
I restored the original bytes and all 11 tests in the file passed.

The [stack test](../../../packages/infra/test/AddedStorage.test.ts) checks the
Durable Object bindings before it removes duplicate class names. No binding
had a `renamedFrom` property. The classes were `Access.Domain`, `Catalog.Domain`,
`Knowledge.Domain`, `Usage.Domain` and `Usernames.Domain`. The test still compares
the list against the classes staging held and the additions in the deploy workflow.

The first stack run reached its 30-second timeout. It passed on a second run
with the same limit. Both packages passed type checking. I evaluated the staging
plan in memory and made no deployment.

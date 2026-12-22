---
type: History
title: Two ways to call the founding command
description: The generated CLI reaches the admin middleware in memory. The operator's HTTP command checks for a bearer before sending.
---

# Two ways to call the founding command

The [model test](../../../apps/model/test/AccessApi.test.ts) builds an admin command
from [AccessAdminApi](../../../packages/access/domain/src/AccessAdmin.api.ts) with
`toCli`. Its only exposed call is `FoundOrganization`. The test reads the help
output, checks the registered subcommands and calls the command over
`Domain.protocolInProcess` twice, once without a credential and once with a
synthetic bearer. The Worker's admin middleware calls the test session lookup.
The lookup checks the authorization header in each case and finds no operator.

The two assertions cover different parts of the refusal. The command fails with
`CallRejected` for `FoundOrganization`. The library prints the rejection inside
that error to stderr as JSON. The test decodes it as `NotAnOperator` and checks
that stdout gains no receipt. This is a test of the generated command on the memory
host. Hosted CI supplies the result.

The [operator command](../../../apps/inventory/cli/src/commands/Admin/Admin.command.ts)
uses the site's HTTP route. Without a token it stops before sending a request.
The [entry point](../../../apps/inventory/cli/src/bin.main.ts) prints the failure
message. The [route test](../../../apps/inventory/test/server/ModelRoute.test.ts)
expects HTTP 404 for an anonymous request or a member bearer, with no founding.
The [CLI test](../../../apps/inventory/cli/test/Admin.test.ts) checks the help,
the missing-token message and both request shapes. The shipped command still
uses those HTTP responses.

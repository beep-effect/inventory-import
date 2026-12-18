# @beep/cloudflare-analytics

Read daily Worker and D1 counts from Cloudflare for the operator CLI.

## Use

```ts
import { CloudflareAnalytics } from "@beep/cloudflare-analytics/CloudflareAnalytics"

const totals = CloudflareAnalytics.use((analytics) => analytics.dayOfRequests({ day: "2026-12-17" }))
```

`CloudflareAnalytics.layer` reads `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_ANALYTICS_TOKEN` and needs an HTTP client.
Give `scriptName` to restrict requests and errors to one Worker, and `databaseId` to include rows written across the
whole D1 database on that UTC day. The operator reaches it through the app's CLI, `analytics day`.

## Boundaries

The account totals belong only in the operator CLI. Never expose them to organization administrators.

## Verify

Run `bun run check` here to type-check the source and tests.

## Related docs

- [Package conventions](../../../docs/standards/new-packages.md)

# @beep/cloudflare-analytics

Read daily Worker and D1 counts from Cloudflare for the operator CLI.

## Use

Run `bun run beep app analytics day --day 2026-12-17` from the repository root with `CLOUDFLARE_ACCOUNT_ID` and
`CLOUDFLARE_ANALYTICS_TOKEN` configured. Add `--worker <script>` to restrict requests and errors to one Worker.
Add `--database <id>` to include rows written across the entire D1 database on that UTC day.

## Boundaries

Use `CloudflareAnalytics.layer` from `@beep/cloudflare-analytics/CloudflareAnalytics` with an HTTP client.
The account totals belong only in the operator CLI. Never expose them to organization administrators.

## Verify

Run `bun run check` here to type-check the source and tests.

## Related docs

- [Package conventions](../../../docs/standards/new-packages.md)

# @beep/firecrawl

Scrape web pages through Firecrawl with bounded responses, typed errors, and live and test layers

## Use

```ts
import { Firecrawl } from "@beep/firecrawl/Firecrawl"
import { FirecrawlScrapeRequest } from "@beep/firecrawl/FirecrawlModels"
```

`Firecrawl.layer` reads the key as redacted config from `FIRECRAWL_API_KEY` (and the origin from `FIRECRAWL_API_URL`);
`Firecrawl.makeLayerWithKey` takes a key effect read on the first scrape; `Firecrawl.makeTestLayer` answers with a
handler. A scrape returns the page as markdown and raw HTML with the answer's exact bytes, or a `FirecrawlError`.

## Boundaries

One scrape per call; crawling, storage and PDF text belong to the caller. The key is never logged or put on a span.
Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the source and tests. Run `bun run test` for the local test suite; it runs
against an HTTP client double and never calls Firecrawl.

## Related docs

- [Entry point](./src/Firecrawl.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)

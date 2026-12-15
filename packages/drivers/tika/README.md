# @beep/tika

Detect file types and extract text and metadata through Apache Tika, a server or the tika-app jar

## Use

```ts
import * as TikaServer from "@beep/tika/TikaServer"
```

## Boundaries

The scaffold engine in `@beep/tika/Tika` needs no runtime. The server engine needs a running Tika Server (its URL
from `BEEP_TIKA_BASE_URL`), and the tika-app engine a Java executable and the tika-app jar. Without a runtime they
fail with typed operation errors. The live test runs only when `BEEP_TEST_TIKA_URL` names a server; the tika-app
tests write a bash stand-in for `java` at run time.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/TikaServer.rules.ts)
- [Package conventions](../../../docs/standards/new-packages.md)

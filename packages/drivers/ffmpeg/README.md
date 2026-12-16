# @beep/ffmpeg

Extract frames and clips, probe videos and render contact sheets with FFmpeg.

## Use

```ts
import * as FFmpeg from "@beep/ffmpeg/FFmpeg"
```

## Boundaries

Needs the ffmpeg and ffprobe binaries on the host. Keep imports out of `src/internal`.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/FFmpeg.service.ts)
- [Package conventions](../../../docs/standards/new-packages.md)

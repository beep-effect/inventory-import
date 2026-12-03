---
type: Decision
title: "A path is said from the repository root or with ~, never held as Redacted, and the private-paths law reads every committed file"
date: 2026-12-03
state: answered
---

Asked by dialog on 2026-12-03, for the goal [`redacted-audit`](../../../goals/redacted-audit/SPEC.md). I chose; the
agent recommended the same.

- Question: how an OS path is said. Absolute paths, with the home folder and the user's name, reach output in about
  99 `RepoError` sites of the beep CLI, about 16 `CommandFailed` sites of the app's CLI and the ontology's Java
  refusals, and one is committed in `goals/defaults-at-boundaries/VERDICTS.md` in a public repository. The
  private-paths law reads only the scratchpad.
- Answer: "Root-relative or ~, law widened (Recommended)". One helper says a path from the repository root, or with
  `~` outside it, in every failure and output line, so a message still names the file to act on. The private-paths
  law reads every committed file.
- Rejected: widening the law only (terminals, CI logs and transcripts keep the home folder); holding a path as
  `Redacted` (it prints `<redacted>` exactly where the person must act, against the CLI's rule that a failure names
  what failed).
- Left as it is: an absolute path inside Effect's own `PlatformError` cause, seen at Debug or in a pretty-printed
  cause. The path already in git history is not rewritten.
- Reverse: the helper's callers return to the joined path and the law to the scratchpad.

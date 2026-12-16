---
name: "let-typed-failures-carry-exit-codes"
subject: "How an Effect command maps its outcome to a process exit code."
requirement: "Use runMain’s default teardown for expected failures. When a failure needs a specific exit code, carry it on the typed failure with Runtime.errorExitCode. Choose custom teardown only when the exit code depends on the whole Exit."
applicability: "First-party Effect programs, including CLI commands and executable test fixtures."
purpose: "Keep each expected status with the failure that explains it and preserve the runtime’s handling of other outcomes."
---

An invalid argument with a documented status of 2 can carry that status on its usage error. A custom teardown that
looks only for that error tag duplicates a mapping the runtime already knows how to read.

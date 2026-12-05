---
type: Decision
title: "The app-map slow tests' route handlers are promise entry points"
date: 2026-12-05
state: answered
chose: benjamin
asked: dialog
options:
  - "All five files"
  - "Restructure the tests"
recommended: "All five files"
answer: "All five files"
---

# The app-map slow tests' route handlers are promise entry points

## Question

The Playwright route handlers (`context.route("**/*", …)`) in five app-map slow tests (Har, RecordedStreams,
RecordedWrite, SessionHandoff, Streaming) return a Promise that Playwright awaits. The promises law allows that only
in a file listed in `promiseEntryPoints`. List the five files, or move the handlers behind one shared support file?

## Answer

List all five, each saying Playwright calls its route handler and awaits it, like the test fetch stand-ins already
listed.

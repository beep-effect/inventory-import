---
type: Standard
title: Leaving is safe
description: A hard refresh, a closed tab or a mis-click never makes the person repeat work, and they resume where they stopped.
tags: [ui, import, review]
status: stable
reach: kit
---

- **A hard refresh does not lose work.** The step is in the URL (`?step=`) and each decision is saved when it is
  made, not on Confirm. The decisions and their undo history are the server's: after a refresh the Review step reads
  the decisions from the import's review and the history from the person's recorded steps (`MySteps`), so the
  history is the same in another tab or on another device. A decision the server has not answered yet waits in the
  tab's review queue and is sent again after the refresh. `useSavedProgress(scope, catalogRuntime())` from `@inventory/review/SavedProgress/SavedProgress.hook` (it takes the app's one runtime too) keeps only
  what the server does not: the step, the chosen file until the server has it and the fix groups unticked, for the
  acting member and organization ([the kit](../kit.md), "Saved progress"). A record kept before the decisions left
  the browser (version 1) is read with its decisions left out and the rest kept, so the step, the file and the
  unticked groups survive the change. `progress.clear()` on Import. Check: on Import, the sample file, three decisions in Review, Ctrl+Shift+R, the three
  are there and Undo takes back the last.
- **Coming back resumes**: reopening the app offers to continue ("2 of 7 decided") or to start again. In the starter
  the Upload step lists the open imports, each with Continue and Remove, and a file that stopped before the server
  had it offers Continue; the "2 of 7 decided" count is not built. Check: close the tab and reopen the URL.
- **Saved progress is a draft**: nothing reaches the imported records before Confirm. Check: after the refresh test,
  the record count has not changed.
- **Nothing is lost to a mistake either**: a mis-click is undone, not repeated ([undo](undo.md)), and a refused save
  keeps what the person typed. Check: make a save fail (stop the dev server); the typed value is still there.
- **Signing out clears the person's work from this browser.** It removes their chosen files, saved progress and queued
  decisions, waiting rows, notices and take-back dismissals, and Items assistant conversations. If a file or decision
  is still held on this side, “Sign out and discard unsaved work?” gives the exact counts and offers “Stay signed in.”
  After signing in again, imports already on the server still offer Continue.

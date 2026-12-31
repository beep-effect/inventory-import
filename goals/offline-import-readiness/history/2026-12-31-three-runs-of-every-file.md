---
type: History
title: Three runs of every file the plan names
description: The table of readings of step 7 filled in on one commit, with all three numbers of each reading, and a fault of the command that made some edits beside a copied inventory look longer.
---

# Three runs of every file the plan names

Read on 2026-12-31 for [step 7](../PLAN.md#step-7-the-full-readings), on `main` at `87523d20e13e26bca19336396e644de56049ef05`. It fills in [the plan's table](../PLAN.md#what-is-measured). The [single readings before it](2026-12-31-the-page-measured.md) were of several commits, and most were of files with more than the 3,000 rows an import takes now.

- **Every file was read, saved, reviewed, edited and reopened in all three runs.** Nothing was refused.
- **The longest wait for one answer was 2.8 seconds**, of the 30 the plan measures against. A tab gives up after three minutes now.
- **The longest file of 3,000 rows is on screen 4.2 to 4.4 seconds after it was chosen.** One edit takes 1.4. Beside 20,000 copied items choosing takes 8.4 to 8.6.
- **The three runs agree closely, except for the nine edits beside copied items.** [The command timed some of those wrongly](#a-fault-in-timing-an-edit): they can be about two seconds too long. The error only lengthens a time. All ten files will be read again with the repaired command.

## Conditions

- Chromium 161.0.8219.4, headless, with a new profile for each run. Linux 7.0.0-56-generic x64, a virtual machine with 10 processors and 50.5 GB of memory. Any other browser, system or machine is not measured.
- One command at a time, from 17:51 to 18:27 UTC. Every record names the commit and says that no tracked file was changed.
- Before each command `machine-load` said "room", with 35 to 40 GiB of spare memory, 10 to 12 idle processors and no shortage in the last 5 minutes. It counted no agent run before nine of them, and one before the last. The load of one minute before a run was 1.4 to 3.2, and no program waited for memory in any run.
- While a command ran, the results of the one before were read with a small script that takes about a second.

```sh
bun run beep app offline-measure sample --runs 3
bun run beep app offline-measure sample --items 1000 --runs 3
bun run beep app offline-measure sample --items 20000 --runs 3
bun run beep app offline-measure file --rows 3000 --runs 3
bun run beep app offline-measure file --rows 3000 --full --runs 3
bun run beep app offline-measure file --rows 3000 --full --upgrade --runs 3
bun run beep app offline-measure file --rows 3000 --workbook --runs 3
bun run beep app offline-measure file --rows 3000 --full --workbook --runs 3
bun run beep app offline-measure file --rows 3000 --items 1000 --runs 3
bun run beep app offline-measure file --rows 3000 --items 20000 --runs 3
```

| File | Bytes |
| --- | --- |
| The sample, 25 rows of 15 columns | 8,778 |
| CSV, 3,000 rows of 8 columns | 188,541 |
| CSV, 3,000 long rows of 9 columns | 10,433,553 |
| Workbook, 3,000 rows of 8 columns | 116,291 |
| Workbook, 3,000 long rows of 9 columns | 3,128,392 |

Every cell below holds the first, second and third run, in that order.

## Choosing a file

Seconds.

| File | Choose, until the table rests | Of that, reading the file | Longest wait while saving it | First review and its drawing |
| --- | --- | --- | --- | --- |
| The sample, 25 rows | 0.90, 0.91, 0.84 | 0.29, 0.30, 0.26 | 0.20, 0.20, 0.20 | 0.07, 0.08, 0.09 |
| The sample beside 1,000 items | 1.55, 1.54, 1.78 | 0.51, 0.55, 0.56 | 0.54, 0.49, 0.69 | 0.07, 0.07, 0.08 |
| The sample beside 20,000 items | 4.57, 4.93, 4.58 | 1.98, 2.25, 1.96 | 2.01, 2.05, 2.03 | 0.10, 0.09, 0.08 |
| CSV, 3,000 rows | 2.78, 3.05, 2.79 | 0.74, 0.64, 0.66 | 0.43, 0.43, 0.42 | 0.58, 0.70, 0.59 |
| CSV, 3,000 rows beside 1,000 items | 4.08, 4.44, 3.98 | 0.91, 1.15, 0.97 | 1.14, 1.21, 1.06 | 0.88, 0.83, 0.82 |
| CSV, 3,000 rows beside 20,000 items | 8.61, 8.52, 8.36 | 2.31, 2.29, 2.51 | 2.76, 2.68, 2.49 | 1.30, 1.26, 1.25 |
| CSV, 3,000 long rows | 4.36, 4.35, 4.18 | 0.99, 0.89, 1.01 | 1.12, 1.15, 1.07 | 0.71, 0.70, 0.69 |
| CSV, 3,000 long rows, saved by the version before | 4.30, 4.05, 4.66 | 1.06, 0.95, 1.22 | 1.11, 1.05, 1.22 | 0.73, 0.70, 0.72 |
| Workbook, 3,000 rows | 3.08, 3.12, 3.28 | 1.01, 1.05, 1.06 | 0.41, 0.43, 0.50 | 0.64, 0.59, 0.63 |
| Workbook, 3,000 long rows | 4.30, 4.29, 4.37 | 1.57, 1.65, 1.61 | 0.65, 0.65, 0.68 | 0.66, 0.66, 0.72 |

Beside copied items every row was already compared when the table came to rest, so that comparison is inside the first column.

## Editing and reopening

Seconds.

| File | First edit | Nine more edits | Reopen |
| --- | --- | --- | --- |
| The sample, 25 rows | 0.43, 0.38, 0.35 | 2.33, 2.26, 2.27 | 2.72, 2.09, 2.05 |
| The sample beside 1,000 items | 0.33, 0.37, 0.35 | 2.37, 2.27, 2.52 | 2.45, 2.58, 2.20 |
| The sample beside 20,000 items | 0.35, 0.34, 0.35 | 2.49, 2.43, 2.30 | 2.34, 2.28, 2.38 |
| CSV, 3,000 rows | 0.93, 0.99, 0.94 | 8.53, 8.61, 9.86 | 2.84, 3.25, 3.05 |
| CSV, 3,000 rows beside 1,000 items | 1.17, 1.46, 1.17 | 11.22, 13.79, 13.90 (can be 2 s too long) | 2.86, 3.20, 3.29 |
| CSV, 3,000 rows beside 20,000 items | 1.72, 1.77, 1.77 | 18.24, 18.72, 16.10 (can be 2 s too long) | 3.21, 3.03, 3.11 |
| CSV, 3,000 long rows | 1.39, 1.42, 1.42 | 11.30, 12.13, 12.18 | 3.25, 3.44, 3.28 |
| CSV, 3,000 long rows, saved by the version before | 1.41, 1.37, 1.41 | 11.30, 12.10, 12.11 | 3.55, 3.29, 3.23 |
| Workbook, 3,000 rows | 1.04, 0.96, 0.99 | 8.63, 9.18, 8.84 | 2.86, 3.21, 2.97 |
| Workbook, 3,000 long rows | 1.39, 1.14, 1.23 | 9.94, 10.62, 10.58 | 3.03, 3.25, 3.30 |

**After an upgrade** from the version before, the longest CSV opened in 3.34, 3.43, 3.32 seconds. The ordinary reopening after it took 3.55, 3.29, 3.23.

Beside copied items the reopened page rests before its rows are compared. It says "Inventory check pending" until then, and how long that takes was not read.

## From one tab to another

Seconds. The edit in the second tab passes to the worker of the first, which saves it and tells both.

| File | Second tab opens | Edit in the second tab | Its wait for the answer | Edit seen in the first tab | Longest wait of the run |
| --- | --- | --- | --- | --- | --- |
| The sample, 25 rows | 0.60, 0.60, 0.57 | 0.35, 0.36, 0.40 | 0.17, 0.19, 0.20 | 0.49, 0.51, 0.53 | 0.32, 0.26, 0.24 |
| The sample beside 1,000 items | 0.54, 0.58, 0.54 | 0.36, 0.35, 0.36 | 0.16, 0.16, 0.17 | 0.49, 0.49, 0.50 | 0.54, 0.49, 0.69 |
| The sample beside 20,000 items | 0.55, 0.56, 0.53 | 0.38, 0.37, 0.36 | 0.17, 0.18, 0.17 | 0.51, 0.49, 0.48 | 2.01, 2.05, 2.03 |
| CSV, 3,000 rows | 1.26, 1.34, 1.30 | 1.01, 1.06, 1.10 | 0.32, 0.32, 0.34 | 1.85, 1.76, 1.92 | 0.46, 0.43, 0.48 |
| CSV, 3,000 rows beside 1,000 items | 2.35, 1.97, 2.03 | 2.11, 2.16, 2.04 | 0.34, 0.36, 1.05 | 3.16, 3.11, 2.98 | 1.14, 1.21, 1.06 |
| CSV, 3,000 rows beside 20,000 items | 2.53, 2.66, 2.50 | 3.09, 3.37, 3.27 | 1.57, 1.82, 1.62 | 4.81, 4.78, 4.67 | 2.76, 2.68, 2.49 |
| CSV, 3,000 long rows | 1.55, 1.88, 1.56 | 1.44, 1.45, 1.34 | 0.55, 0.54, 0.50 | 2.38, 2.34, 2.22 | 1.12, 1.15, 1.07 |
| CSV, 3,000 long rows, saved by the version before | 1.58, 1.80, 1.61 | 1.37, 1.47, 1.42 | 0.48, 0.54, 0.53 | 2.22, 2.40, 2.27 | 1.15, 1.08, 1.22 |
| Workbook, 3,000 rows | 1.24, 1.27, 1.30 | 1.02, 1.11, 1.18 | 0.30, 0.31, 0.34 | 1.88, 1.81, 1.94 | 0.47, 0.50, 0.50 |
| Workbook, 3,000 long rows | 1.48, 1.49, 1.53 | 1.19, 1.20, 1.24 | 0.40, 0.40, 0.39 | 1.97, 2.15, 2.07 | 0.79, 0.71, 0.72 |

## Memory

Megabytes at the highest moment of the largest process of the page, its worker included.

| File | Choose | First edit | Reopen | Highest of the run |
| --- | --- | --- | --- | --- |
| The sample, 25 rows | 726; 728; 760 | 705; 685; 684 | 586; 568; 578 | 746; 750; 760 |
| The sample beside 1,000 items | 778; 780; 784 | 744; 726; 741 | 550; 587; 549 | 787; 780; 786 |
| The sample beside 20,000 items | 1,066; 1,072; 1,102 | 1,002; 1,008; 1,006 | 587; 586; 587 | 1,066; 1,072; 1,102 |
| CSV, 3,000 rows | 753; 763; 758 | 794; 803; 795 | 583; 585; 585 | 904; 926; 903 |
| CSV, 3,000 rows beside 1,000 items | 809; 810; 816 | 834; 811; 841 | 577; 586; 584 | 968; 993; 974 |
| CSV, 3,000 rows beside 20,000 items | 1,043; 1,044; 1,043 | 1,073; 1,074; 1,104 | 666; 621; 621 | 1,108; 1,111; 1,105 |
| CSV, 3,000 long rows | 941; 1,036; 960 | 976; 1,066; 988 | 692; 692; 691 | 1,241; 1,234; 1,280 |
| CSV, 3,000 long rows, saved by the version before | 943; 947; 960 | 994; 991; 988 | 691; 690; 691 | 1,346; 1,215; 1,212 |
| Workbook, 3,000 rows | 749; 757; 751 | 782; 787; 789 | 582; 624; 600 | 900; 916; 878 |
| Workbook, 3,000 long rows | 920; 882; 892 | 946; 907; 921 | 633; 632; 627 | 1,128; 1,101; 1,115 |

## Stored on the device

Megabytes, by the browser's own estimate. The app's files are in it.

| File | After the first save | After ten edits |
| --- | --- | --- |
| The sample, 25 rows | 67; 67; 67 | 69; 69; 69 |
| The sample beside 1,000 items | 62; 63; 63 | 63; 63; 63 |
| The sample beside 20,000 items | 73; 73; 73 | 73; 73; 73 |
| CSV, 3,000 rows | 68; 68; 68 | 69; 69; 69 |
| CSV, 3,000 rows beside 1,000 items | 66; 63; 67 | 67; 63; 67 |
| CSV, 3,000 rows beside 20,000 items | 70; 70; 70 | 70; 70; 70 |
| CSV, 3,000 long rows | 113; 111; 112 | 109; 109; 110 |
| CSV, 3,000 long rows, saved by the version before | 112; 112; 111 | 113; 113; 113 |
| Workbook, 3,000 rows | 68; 69; 68 | 69; 69; 69 |
| Workbook, 3,000 long rows | 88; 88; 89 | 86; 86; 86 |

## A fault in timing an edit

**This section first said that an edit costs about two seconds more after the page has checked its copy. That was wrong.** It was concluded from three runs, and later runs contradict it: in one, the slow edit came three edits after the check. The page is not slower there. The measuring command stopped its clock too late.

**The fault.** The command took an edit as finished once the status line no longer said "Saving on this device…" and differed from what it said before the edit. It looked every 50 milliseconds. For a shared draft that line counts the choices the import has not answered. When an answer arrives just after a save, the count returns to its old value between two looks. The command then waited for the next answer.

**The evidence**, from runs of 3,000 rows beside 1,000 items with temporary changes to the command. They are not among the readings.

- One slow edit was logged with every change of the line. It said "9 choices" before the edit, "10 choices" after 1.29 seconds with the cells open again, "9 choices" after 1.32 and "8 choices" after 3.40. Only then did the command stop.
- In the processor profiles of two other slow edits the page was idle for 2.5 and 2.7 seconds, against 0.3 in an ordinary edit.
- The line was logged for that one slow edit only. The others fit the same cause, but nobody saw their lines.

**What it touches.** The cells "Nine more edits" of the two files of 3,000 rows beside copied items, and the longest drawing among those edits: 0.89, 3.01, 2.85 seconds with 1,000 items and 3.46, 3.61, 1.44 with 20,000. Those can be about two seconds too long. No other row shows such a jump. A time too long cannot pass a file wrongly, so the limits do not depend on it.

**The repair.** An edit now ends when the page has worked since the key was pressed, rests again, and the edited cell is open with the new value as its saved text. What was only typed does not count. Choosing a file and opening the page keep the old rule, because the line cannot return to its old text there.

Three runs of 3,000 rows beside 1,000 items with a first form of the repair took 11.24, 11.57 and 11.88 seconds for the nine edits, with 0.89, 1.03 and 1.05 for the longest drawing. One run with its final form took 11.29, with 0.91. No edit stood out. These are not readings either.

After each check of its copy, [every 10 seconds](../../../apps/inventory/src/web/Offline/Comparing.data.ts), the page draws once more even when nothing changed. In two profiles that took about 30 milliseconds in the review. It stays as it is.

The one wait of 1.05 seconds in the second tab, where the two other runs waited 0.34 and 0.36, was not looked into.

## What was not read

- Files between 25 and 3,000 rows, and 3,000 rows of 200 filled columns. [One run of 180 filled columns](2026-12-31-the-limits-of-a-draft.md#every-cell-filled) needed 1.8 GB, more than any file here.
- WebKit, which is not installed on this machine.

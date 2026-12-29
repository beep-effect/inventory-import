# @beep/agent-record

Capture coding-agent activity locally and prepare redacted records for ingestion.

## Use

With the workspace binaries on PATH, run `agent-record --help` to inspect the available options.

## Boundaries

Keep raw evidence local and use enrollment settings to choose the destination.

Each segment is redacted, compressed with zstd and then named by the hash of what is stored. A plain segment from
before compression still opens as it is. Update the checkout that rebuilds, erases and runs the weekly loop before any
checkout that captures: an older reader takes a compressed segment for damaged text.

`agents capture` takes your own Claude Code threads, from every repository. It reads the places and goes by the list that
`agents owners` does (below), so run that first: a thread of a client, a private one and one to sort are not captured,
and stay on the machine. The enrollment's repositories choose what is taken of T3 Code, Codex and Grok Build, and give their names.

- A thread is taken once nothing was added to it for twelve hours, and an active one once a day. One that did not change since it
  was captured is not taken again. One run takes about two GiB, the thread that changed longest ago first, and says how
  many threads wait for the next.
- Every file of a session is listed before the session is judged. What was added or written since is judged by a later
  run, and a transcript that was replaced since is not captured in this one.
- Where a session stands in several places, one copy of each file is captured and the others are not. When that copy is
  cleared away, the capture goes on from another one, from where it stopped.
- A session whose repository has no GitHub remote waits, and the command names its folder. Give the repository its
  `owner/name` under `repositories` in the list. A session stays under the repository it was first captured under, also
  when its folder is gone.
- A session that was held back, or that could not be read, is tried again once a day while it does not change. It comes
  after every other thread and takes only the room they leave.
- What was taken is noted in `captured.json`, and what was read of each transcript in `readings/`, both in the capture
  folder. Both only save work: where `captured.json` is damaged, every thread is looked at again. A changed list, a
  changed list of private models, or an update of this package or of a workspace package it needs reads everything again.
  A checkout whose changes to one of these are not committed keeps no readings, so each of its runs reads everything.
- The command prints how many threads it left and why, and each folder that could not be listed. Until such a folder is
  read again nothing is captured. The same holds while the machine's file index gives no answer, because nobody knows then
  where else a session stands. None of this is sent.
- What was read of the transcripts is saved every five minutes too, so a first run that is cut short is not lost.
- A transcript whose lines were changed after they were captured is not captured further. The command names it and tries
  it again once a day. What was captured before stays in the store as it was. If the change was a mistake, put the
  earlier transcript back, and the next daily run goes on. If it was meant, nothing is to be done, and the new version
  stays on this machine alone.
- What a failed run left in `capturing/` is removed by a run more than a day later.

**What is learnt about owners stays.** A client's clone can be deleted, and Claude Code clears old transcripts away. So
each run writes to `learnt.json`, in the capture folder, which remotes each repository had, what each session showed
about its owner, where links led, which of its paths belonged to nobody, and the repository a session is captured under.
It holds paths, addresses without their passwords and tokens, and the ids of sessions, and none of their text.

**What a run remembers may add a client's sign or a doubt. It never makes a place yours, and it never takes away a doubt
from something that no run judged while it stood.** So a sign of a client or of doubt is not lost because a folder or a
transcript is gone, and only what stands today, or your list, says that a place is yours. A link that once led into your
code does not. The remotes of a clone that is gone say that it was yours only for a session that a run judged while the
clone stood. For any other session the folder is gone.

**What a run judged of a session stays until a new line of your list says that the place is yours.** Where a session
used a client's folder, one of nobody's, or one that could not be read or was gone, it stays held for that place, also
when a repository of yours stands there later, the folder can be read again or the code of this package changed. A line
that is taken out, moved or renamed lets nothing in, and neither does one that names another owner. There are two ways,
and the same two end the doubt that a private copy of a session raised:

| What the runs know of the place | The new line of yours that lets the session in |
| --- | --- |
| Only that it was gone: no other owner, nothing unread, and no repository there that any run remembers, unless every remote it had is yours | Any line of yours that holds the place, also one of a folder around it |
| Anything else | It names the folder of the repository or a place in it. Outside every repository it names that very folder, or the one that could not be read |

- Your line has to go at least as deep as any other owner's line that held the place. Where a session used several
  places, every one of them has to be yours. A line that names a folder another repository was cloned from says nothing
  of that clone.
- **A remote lets nothing in that is held**, neither by its whole name nor as an account (`x/*`). It serves the sessions
  that come after it. For one that is held, name the folder: `agents owners` prints it. A repository that a run
  remembers without a remote is something known too, so a line around it is not enough. Neither is it where such a
  repository lies further out, up to and including the first that still stands.
- A plain folder where your own clone stood before belongs to the repository around it, as any plain folder does. If
  that one is a client's or private, so is what ran in the folder.
- A line that lists a place as private adds that sign and ends no doubt about whose files stood there. A client's line
  that names the place ends the doubt for that client.
- A verdict that a place was private holds in the same way, for a file that was opened there as for a line that ran.
- The place is where a link led when the session was judged, and not the link. A verdict covers the folders inside the
  place too, but not one that stands today in a repository of its own, or that a line of the list goes deeper for.
- It holds for the lines of the thread, so a fork and a copy of the session have it too.
- A verdict is about places only. A session that is a client's only because it asked a server listed for them is judged
  by today's list, so it is yours once you take that server out.
- The session is held again once your new line is taken out.
- So put a remote of a new project in the list, or its folder, before its first session: one that ran there while it was
  nobody's stays held until a line names its folder.
- `agents owners` counts the sessions that are held only because an earlier run found nobody's folder where they ran,
  and those that an earlier list gave to another owner though no line does today. It names each folder as a line has to
  write it. If a client was only a typing mistake, name that folder under yourself. `agents capture` prints the counts
  alone.
- Do not run `agents capture --learn-anew` to let a session in. It forgets the signs of every client at once. It is
  there for a `learnt.json` that is missing or damaged.

How the file is kept, and what it says:

- `learnt.json` cannot be worked out again. Each save keeps the version before it beside it, as `learnt.previous.json`.
  If the file is damaged or cannot be read, the run stops, names it and captures nothing. Put a good copy back. Where
  there is none, move the damaged file away and run `agents capture --learn-anew` once.
- **Where threads were captured before and `learnt.json` is missing, the run stops and captures nothing too.** It tells
  so by `ledger.json`, `captured.json` or a run in `outbox/` or `sent/`. Put the file back, or run `agents capture
  --learn-anew` once. A `learnt.previous.json` that is left alone stops it as well. What it said of folders and sessions
  that are gone is then lost. A machine that captured before there was a `learnt.json` needs that flag for its first run
  after the update. The timer never gives it.
- One run captures at a time on a machine. A second one says so, captures nothing and can be run again. A run keeps a
  numbered mark in `learnt.running/` in the capture folder and renews its time every minute. The next run makes the mark
  with the next number, so two that begin at once never both go on. One that was killed leaves its mark behind, and it
  stops counting ten minutes after its time. A run that slept through those ten minutes, as when a laptop is closed, can
  find that another one began. It then stops, leaves the other's mark alone and from then on writes no notes, nothing of
  what it learnt and no run into `outbox/`. Only what it read of each transcript can still be saved, and a later run uses
  that only for a file that did not change since. One limit stays: a machine that falls asleep for ten minutes in the
  instant between that check and the write it allows.
- Where `git` cannot be started, or is stopped while it answers, the run stops and captures nothing. Otherwise each
  repository it asked about would stay in doubt. One that `git` itself cannot read is in doubt.
- A session captured before stays under its repository. Where `learnt.json` does not say which one that was, the
  manifests of the runs on this machine do. Where they do not either, the session waits and the command counts it. It
  goes on once the lost `manifest.json` is back in its run's folder. Without that file it stays on this machine.
- A thread is to sort when it ran in a folder that is gone and of which nothing was learnt, unless the list names that
  folder. So is one that opened a file there, when the folder around the file is gone too. `agents owners` counts these
  threads by the nearest folder that still stands. If all below such a folder is yours, name it in the list.
- Where a run read that a session used a path while that path stood, outside every repository and with no owner, it
  raises no doubt for that session once it is gone. That covers scratch folders under `/tmp`. A file that was missing
  already does not count, though the folder around it stood, because something can have stood there before. It counts
  for no other session, nor for a path the same session uses later. It ends when the path is later seen in a repository,
  or with an owner. A folder that could not be looked into is never remembered this way.
- A folder that could not be looked into stays in doubt after it is deleted, also inside a folder you listed. Name that
  folder itself in the list to end it. A shut folder raises this doubt only inside your home, because a path that a text
  seemed to name can lead anywhere on the machine. A disk that gives no answer raises it anywhere.
- A transcript that begins in the middle of a thread, by a first line that follows on one the file does not hold, goes
  to sort. What came before can have used a client's folder.
- Every session that a private model ran in, or that was left out because of one, is kept as a hash of its id with the
  hashes of its transcripts' names and their sizes. Four more things may stand beside that:
  - Which client or doubt it showed, and for which of your other threads that counts.
  - A hash of each place that raised a doubt, with how deep a line has to go to end it, a hash of each line of yours
    that held the place then and one of each that has ended the doubt since. While such a line stands, the doubt stays
    ended, also after the transcript is gone.
  - A hash of the words it gave a tool to start a thread with, and when. A thread that opens with those words goes to
    sort, since that session may have started it.
  - The hashes of the sessions it goes on in. They hold what was said in it, so they stay left out after its transcript
    is deleted. They are judged again only when each of its transcripts is back, no smaller, and shows no private model.
    That holds too when you take a prefix out of `private-models.json`: a session whose private source is gone by then
    stays out for good.
- Such an entry holds no path and no word of the session, and does not say whose model it was. Its id can still stand in
  the file in clear: an ordinary session that names it, as one that it started, is kept with the names it holds.
- **Those hashes hide nothing from somebody who can guess.** They are SHA-256 without a salt, and the time beside the
  words is exact. Paths are short and regular, and so are many first messages, so whoever has `learnt.json` can try
  likely ones. The file is for your account alone (mode 600) and is never sent.
- `agents owners` reads `learnt.json` and never writes it. `--data` names the capture folder when it is not the usual
  one.

What it does not find:

- A client's clone was deleted, and a clone of yours was made at the same path, all before the first run. Nothing on the
  machine tells that a client's stood there. `agents owners` counts the sessions that ended before the repository at
  their path was made, and names those folders. The count holds nothing back.
- A client's clone was deleted before any run read of it, inside a folder that you listed as yours, and the list knows
  that client by a remote alone. A session that opened a file in it counts as yours. List a client's folders too, also
  those that are gone.
- A session ran in a stranger's clone or in a plain folder. Before the next run a clone or a linked worktree of yours
  replaced it at the same path. The session counts as yours, because no run saw what stood there before.
- A copy of your session went on in a private model and used a folder that nothing in the list spoke of at that time. A
  later list gives that folder or its remote to a client. By then the copy is deleted, or another folder or a clone with
  another remote stands at that path, or the folder is gone from inside one that is listed as yours. Which folders a
  private session used is not kept unless one raised a doubt or was a client's, so your own session stays yours. What
  the private session did in that folder is never captured.
- Your line named a folder exactly at the first run that read of it, and git could not read the repository there. The
  line counts as your word, so nothing is held. If you later take the line out and a clone of yours stands there by then,
  the session stays yours, whatever the folder was before. In a folder that is shut the same holds for a session that ran
  there. One that only opened a file there goes to sort inside your home, in spite of the line.
- A thread was copied from the middle on, and the copy says nowhere that something came before. No agent that is
  captured today writes such a copy, as far as this package's code and test files show.
- A client who is added to the list later is found in a session that is gone by the repositories it ran in or opened a
  file of. Their name in its text is not, because no text is kept, and nor is what a private session showed.
- A session used a path while it was nobody's. The folder was then replaced by a client's and deleted, all between two
  runs, and the same session used the same path again. It raises no doubt, because a run remembers the path and not each
  use of it. This holds for the folder it runs in too, and also where a clone of yours stood there first.
- A transcript was copied, and the copy was later replaced by a larger one that lacks the lines it shared with its source.
  Its link to the source's thread is lost, and with it a client that only the source showed.
- A path that stands nowhere raises no doubt where only its file is gone and the folder around it stands, or where it lay
  in a folder that was deleted inside a repository that still stands. Agents delete and rename such files and folders in
  ordinary work, and also open paths that never were, so counting them would send most threads to sort. For the same
  reason a file that was opened raises none where nothing at all of the way to it stands, down to the root of the disk.

`agents schedule` installs a timer that captures and sends every hour. After an update of the checkout, run it again with
`--apply` where the timer was installed by an older version, which ran once a day.

`agents capture` leaves out every Claude Code session that one private launcher ran, with its sub-agents, and so does
`agents owners`. It knows them by the model that Claude Code itself writes on a line, never by a name in what a tool
answered. A line that was cut off counts too, where it still shows such a key and name. How the names of its models begin
stands in `private-models.json`, in the folder of the enrollment for the one command and of the list of owners for the
other, as `{"prefixes":["example/"]}`. Case does not matter, nor do spaces around a beginning, and a blank one is refused.
The code does not say it, because
this repository is public. Without that file neither command runs, and the timer then sends nothing either.
`agents enroll` and `agents schedule` say so when it is missing. An update of the checkout does not, so write the file
before you update a machine that captures. A machine with no private launcher needs
`{"prefixes":[]}`. One such line in any transcript of a session leaves the whole session out. Its sub-agents' transcripts
count, and so do its copies in any place that was read. What was captured before an ordinary session went on under that
launcher stays.

A session that holds what was said under that launcher is left out too, however far back that was: its lines name the
private one, the private one's transcript says that it goes on in it, or it begins at a compaction whose mark stands in
that transcript. An ordinary session that begins at the same mark is left out with it. Where a file that decides this
cannot be read, the session waits, unless it begins with a message of its own and only another session's transcript beside
it is unreadable. Words that a person or an agent carried into another session by hand cannot be recognised.

Claude Code clears a transcript away after some weeks. A session that holds the words of one whose transcript is not on
this machine is held back, because nobody can tell which model ran in that one. It holds them when its lines name that
session, or when they say that it goes on from one and give no id. A session further along such a chain is held back as
well. The report counts these apart from the private ones, and `agents owners` does the same. Nothing is deleted: when the
missing transcript is back, the next run decides again. A session that only began after `/clear`, or that another one
started, holds no words of it and is kept. One that begins with a summary, names no session and whose mark no transcript
holds shows no source at all, so it is to sort.

`--t3-database` does not leave that launcher's threads out yet. Do not send what it captures to a store before it does.

Words are typed before the model that will answer them is named. So capture holds back a session that names no model yet,
and in every transcript whatever follows the last answer, until the next one. The closing lines of a finished session
and the last words that nobody answered are therefore never captured. While a session's last message has no answer, its
other new files wait too, such as what its tools found. The report always says how many sessions of that launcher were
left out, also when there are none. If you use the launcher and it says 0, look at the list. It counts the sessions held
back whole as well, but not held-back last lines and files. `agents owners` does not look into a session that names no model
yet either, and counts it. Where one transcript of a session cannot be read, the session waits and the report says so.

The briefing rebuild stages enrolled Witness partitions and digest-verified redacted segments under
`~/.local/share/agent-record`. After the Worker confirms publication, a single rename switches the
`tables` link to the complete generation. The weekly reader resolves that link once for a replay cut.
A missing segment in that generation stays missing, even if a capture queue holds the same digest.

A rebuild from the Worker, a briefing build and an erase keep what they download in
`~/.cache/agent-record/evidence/<Worker host>`, so the next one fetches only what is new. Each fetches every
`manifest.json` again: an erase rewrites one under the same name, and the Worker's listing does not say so. A kept
segment is used only when its bytes still match its name, and receipts only when they still read as receipts. Otherwise
they are fetched again.

What the Worker no longer lists, such as an erased session, leaves this folder at the machine's next rebuild, briefing
build or erase, and stays on its disk until then. Each run works in a `.run-*` folder of its own there and removes it at
the end. A run that finds an object gone from the Worker since it started, as when an erase works at the same time,
removes the copy and stops: run it again. If a run is killed, its `.run-*` folder keeps its copies, an erased
session's too, until the first run more than a day later removes it. After an erase, delete such a folder by hand if no
run is working: the erase names each one it finds. Deleting the whole folder while nothing runs is safe: the next run
fetches everything.

Claude Code and T3 Code begin some sessions with lines copied from another one. A rebuild counts such a line once, in the
session it was copied from. Where that session is not in the evidence, the first copy counts instead. The summary of a
rebuild says how many copied lines it left out and how many it counted for want of their source. The branch, folder,
model and date of a session come from the lines written in it, where it has any.

A line is known as a copy only where the line itself names the other session. Two kinds of copy count again: lines
without such a name in a file that only says as a whole that it was made from another session, and lines of a session
that one of its own sub-agents' files repeats.

`agents build-briefings` also gathers what was said in every Claude Code session of the store, as one table in
`~/.cache/agent-record/messages/<Worker host>`: each message with its author, its time, its session and its thread.
The table stays on this machine and is never published. `agents search <words>` finds the messages that hold all the
words given, in any case or accent, the newest first. `--by`, `--session` and `--since` narrow it, and `--whole` shows
each message whole. The author comes with the reason it was given. Words a person typed at a prompt, a suggestion they
only accepted and words that merely look like theirs have different reasons.

In T3 Code the transcript cannot show everything. Words that an agent gives to `claude -p` there, and a suggestion that
the person took over, read as `UnmarkedInT3`, as the person's own unmarked messages do.

What a search does not find:

- Codex, Grok and T3 Code's own table. Only Claude Code's transcripts are gathered.
- What a tool answered.
- A word with a letter that is more than another with an accent: `lodz` does not find `Łódź`, nor `file` a `ﬁle` whose
  first two letters are joined into one.
- Lines that could not be read. The search says how many there are.
- Anything captured since the last `agents build-briefings`. The search says when the table was gathered.

An erase on this machine removes the table before it begins, and gathers it again without what was erased once it is
done. If the erase stops on the way, or the Worker does not take it, there is no table until the same erase runs to its
end or `agents build-briefings` runs. Another machine's table keeps the erased words until that machine gathers again,
which also removes what a killed build had gathered there. Until then its search leaves out every session on its own
copy of the list of erased sessions, which `agents refused`, a send, a rebuild and a restore from the Worker refresh. A
capture only reads it. Erasing by fingerprint puts nothing on that list.

Lines that another session copied from an erased one come back at a later rebuild on a machine without the list. The
erase itself and each rebuild with the list leave them out of every table, and the rebuild and the search say how
many. Their bytes stay stored in the other session until it is erased too. A summary that repeats the erased words, or a
copied line that does not itself name its source, cannot be found this way. That holds even where the file says that it
was made from the erased session.

The [weekly service](./systemd/agent-loop.service) requires Bubblewrap at `/usr/bin/bwrap`. On the
rebuild host, keep the rebuild environment in `~/.config/agent-record/outcomes.env`. The service sees only the
enrollment in that configuration directory, an empty private cache and a read-only local record. Keep the loop
credential in the separate mode-0600 `loop.env` read by systemd. The [timer](./systemd/agent-loop.timer) still runs weekly.

Before running rework queries, the weekly command counts distinct sessions linked by Git facts to
merges with a single attributable session. If those sessions cannot span fourteen whole days or number
fewer than five, and their keys cover all stored candidates, it stops without a private review.
This count is an upper bound. The final gate still requires five confirmed cases of the same pattern.

The weekly command budgets eight minutes from the start of link discovery for rework reads, with at
most thirty seconds per merge. It counts skipped or timed-out reads as unjudged. Explicit
`replay-candidates` runs retain the full evaluation.

`agents owners` counts whose each Claude Code thread is, and prints no thread's name. It reads the projects folder of
every configuration folder in the home (`~/.claude`, `~/.claude-*` and the one `CLAUDE_CONFIG_DIR` names) and of every
account that T3 Code runs under (`~/.t3/userdata/claude-usage/*`). List any other, such as an older copy, by its absolute
path under `otherProjects`. With `--projects` it reads the folders given and no others.

A session in several places counts once, and a sign of a client in any of its copies counts. Its size is the longest
copy's where they have one path under their projects folders. Transcripts in the folders of two projects are added,
because a session can go on in another one.

A thread that another one started is kept where its starter is, and the parts of one thread are kept together. Most
transcripts name the other session. Two kinds do not:

- One that begins at a compaction goes with the session that holds the same mark of it, in any folder.
- One that T3 Code started goes with the session that gave a tool its first message, when only one did so from ten
  minutes before to five seconds after the thread opened with it. No other thread may have begun with the same words in
  that time, unless T3 Code names the sender of this one and would have marked the other had an agent sent it. Where it
  left this one without a mark, a person may have sent the same one, so the words must also be 40 characters or more. The
  report says how many follow their starter, for how many none was found and for how many it is uncertain.
  It also says for how many of those that follow one another thread gave a tool the same words earlier, at any time, how
  often that thread is kept in another store, and how many threads would be to sort if those matches were doubted.

T3 Code's own name for the sender finds no starter. After a person clears a thread of T3 Code, the name stands for a new
session that no line joins to the one before it, and the two can be different owners' work. So a name only casts doubt:
where one would stand for two sessions, or two for one, the threads concerned are to sort.

These are to sort, because the transcripts alone cannot settle them, unless they or a session they are joined to ran in a
client's folder or opened a client's file:

- a thread in T3 Code that opens with a command such as `/check`, or that is older than T3 Code's marks on the messages
  that agents send, when nobody is found who sent its first message;
- one that a person seems to have begun, with the exact words that another thread gave a tool at the time;
- one whose starter ran in another harness or on another machine, or that waited more than ten minutes to begin. If another
  session gave a tool the same words in those ten minutes, it goes with that session, which can be wrong;
- one whose first message its starter gave to several threads within ten minutes;
- one that begins with what T3 Code handed over from another session, and a side chat;
- one that T3 Code moved to another folder, where no line names the session it goes on from.

T3 Code keeps its own list of which thread started which. This command does not read it yet.

This command reads no sign that a script started a session with `claude -p`, so such a session counts as begun by a
person. One that a person began with `/clear` names the session before it and holds nothing of it, so it is judged
alone: that session's client does not count for it.

After the counts it prints each place it read, with how many sessions have a file there, and each it did not:

- a folder that could not be listed, a listed one that is gone, a link in one that leads nowhere, and one that is not the
  folder right around the projects' own. What it holds may show a client in any session, so until it is read, repaired
  or taken off the list, every thread without a client's file is to sort;
- where Codex, T3 Code and other harnesses keep threads, because it reads Claude Code's alone;
- any other folder in which the machine's file index (`plocate`) knows a transcript of Claude Code or Codex. For Claude
  Code's it says how many sessions have their own transcript in no place that was read. A session that was read and has
  one more there is to sort, unless what was read shows a client's file;
- an archive (such as `.tar.zst`, `.tgz` or `.zip`) with `claude` and `projects` in its name.

The index is as old as its last update and leaves out caches, temporary folders and other disks, so a place there is
missed. So is a folder that holds sub-agents' files alone, or an archive with another name. The report says when the index
knew no session or gave no answer.

These lines name folders, and a folder can name a client, so the report stays on the machine as the list does. The list,
`~/.config/agent-record/owners.json`, names clients, so it stays on the machine and out of every repository. Each entry
is an owner with their `folders`, `remotes`, `servers` and `names`:

- A folder is absolute, and `*` at its end stands for any name that begins so. The longest one that holds a path wins.
  List a deleted worktree and a repository with no remote here, and the folder a harness keeps a client's transcripts in.
- A remote is `host/owner/name` in lower case, or `host/owner/*`. For a repository cloned with an SSH alias the host is the
  alias, so list that too. One that differs from a client's in its host alone keeps the thread private.
- A server is written as it names itself or as its tools' names do: `claude.ai Mail` and `claude_ai_Mail` are one.
- A server listed for an owner answers from their files alone. `sharedServers` read mail or files of anyone, and so may a
  connector known by a number.

One client's file, or one line that ran in their folder, makes the thread theirs. Files of two clients keep it private.
With neither, one line that ran in a folder listed private keeps the whole thread private, and so does one file that a
tool opened there. `agents owners` counts the sessions that are private by such a file alone. Folders on no list count by
most: the thread is yours when more of its lines ran in your folders than in those, and a tie is not enough. Every line
counts once, however often the thread's transcripts hold it. In your folders, only the lines of the session that holds the
most lines count for you. In other folders, every line counts against you unless it is known to be a copy of one that ran
in the same folder. A line that is held twice with different folders can count in both. So a thread can wait though most
of it was yours: when two forks of it both went on in your folders, when a transcript of it is gone or was replaced, or
when its lines carry no identifier.

A tool's file is judged as a line's folder is: by the longest listed folder that holds it, by the remote of its
repository, and by every place a link leads through. A linked worktree or a submodule counts as the repository that
keeps it, also when that one no longer knows the worktree, and a repository inside a client's as theirs. A remote that
is a folder on this machine is followed. A listed folder that is the repository's own or lies inside it decides alone. A
folder deleted from inside a repository that is still there counts as that repository's, and so does a folder inside one
that may not be read; list it when it was another's.

With no client's file, a thread is kept private until it is sorted for any of these:

- The session that started it is not known. This is also so where its transcripts begin with different messages and one of
  them has no time, because nobody can say which came first.
- One half of it is missing: a copy or a continuation of a session that holds no message, or a file that begins where a longer
  conversation was compacted or that a sub-agent wrote, when the session it belongs to is gone or holds no message.
- It asked a shared server, or a connector known by a number.
- A tool was given what may be a client's folder, in a way that cannot be resolved: a wildcard or a variable
  beside some letters of its name, a bare name, or a name used after a change to a folder that is not known.
  A client's file named in a request to another agent counts here too, because nothing shows that it was opened.
- A person typed a listed name or a path to a client's file, judged as a tool's file is.
- It opened a file at a place that you listed private and where a client's sign stands behind your line: a remote of the
  clone or of the folder it was cloned from, one that a run remembers, or a client's line further out. Your private line
  does not end this doubt. A session that ran there is private and not to sort. Your own clone inside such a place is
  not private itself, so a session that ran in it is in doubt like one that opened a file there.
- A file, a line or a repository could not be read. The line below the table counts them.

A folder of yours or a shared tool inside a client's folder is held back as well when a wildcard may lead to it.

Private folders and private models have five limits of their own:

- A wildcard, a variable or a bare name that may lead to a private folder does nothing. Only a file that was plainly
  opened there counts.
- A path that a person only typed raises no doubt about a client's sign behind a private line.
- A copy that went on in a private model and used a private folder does not make its source private. The source holds
  nothing of what the copy read there.
- A copy that went on in a private model and names no session is not joined to the one it was made from, though both
  begin with the same line. So a client's file that only the copy opened shows nothing about yours.
- A copy that went on in a private model names its source, but that source was deleted before any run read it. Then the
  copy is joined only to sessions that name the source too. A client's file that only the copy opened shows nothing about
  a fork that does not name it.

What this misses: a file seen only in what a tool answered is no sign, because a search names many files that nobody
opened. So a search through a folder around a client's shows nothing, nor does a part of a path with no letter in it:
`*`, `?` or a variable whose value is not in the command, as in `~/clients/$c/a.md`. Nor does a word like `s?` with one
letter and no folder, a package's name such as `@acme/site` or a file typed like one (`@acme/site/a.md`), or a pattern such as `ac*` searched for from further out than the folder right around the client's. A name that a person gave only as
the answer to an agent's question is not read either. A link inside a client's folder that leads out of it does not make the place it leads to theirs,
because others may use that place too: list it if it is theirs. Where the links of two clients lead to one folder, the
command stops and names it.

## Erase

To erase a session, give `agents erase` its identifier with `--session`. To erase a secret that the redactor missed, pipe
it to `agents fingerprint`, which prints the erase command and never the secret. For one kept in 1Password, pipe from
`op read --no-newline "op://<vault>/<item>/<field>"`.

`--session` may be repeated, and `--harness`, `--person`, `--machine` and `--reason` then apply to each. If one of the
sessions cannot be found or has several senders, none is erased. Each one takes a rebuild of its own.

With no pipe it asks for the secret without showing it, and takes one line: pipe in a secret that holds a line break or a
tab. It takes no secret as an argument and none under 8 bytes. When it prints two commands, run both: a transcript writes
a quote, a backslash or a line break inside the secret with a backslash before it. A secret escaped twice, as when one
tool's JSON holds another's, is not found.

Change the secret before you erase it. Do not run these commands in an agent session that is itself captured: the
checksum they carry makes a short secret quicker to guess, and the session would keep it.

Run `agents send` on each capturing machine before you erase a secret. The erase covers only what is stored by then, and a
run sent later can bring the secret back.

The erase looks for the secret in every stored object, and across the ranges of one file as one text. It removes each
range that holds a part of it. Where a run was cut short and tried again, one place in a file has two readings, and both
are searched even if the redactor changed in between. If the two disagree, only the one that spells the secret out is
removed, and the other can keep a part of it. A secret written again later is captured again, unless the redactor knows it
by then.

An erased session's transcript stays on its own machine and can still grow. The erase puts the session on the
[list of erased sessions](#keep-an-erased-session-out), which keeps its next lines out. On a machine where no list is set
up, no session erase starts. A secret can be erased there.

An erase, of a session or a secret, covers the shared store itself. Each capturing machine also keeps its own copy of what
it sent in `sent/<run>` under its data folder. An erased session leaves that copy at the machine's next `agents send`, if
the machine has the list. Nothing removes a secret from it, nor a session on a machine with no list, and `agents rebuild
--data` over that folder reads them again. The machine that builds the briefings keeps a copy of the evidence under
`tables` in its data folder until `agents build-briefings` runs again.

Another session can begin with lines copied from the erased one. They come back at a later rebuild on a machine without
the list. The erase itself, and each rebuild on a machine with the list, leaves them
out of every table and says how many. The copied words stay in the other session's stored transcript until that session is
erased too. A summary that repeats the words, or a copied line that does not itself name the session it came from,
cannot be found.

When it finishes, it names each file with a hole that it passed: a place where no earlier range is stored for that machine
and file, often because an earlier erase removed it. A part of the secret at the edge of a hole cannot be found. If the
last range of a file was removed, nothing shows that it is gone.

These stop it before anything is removed from the store:

- For a secret, a stored segment has no manifest. A run may still be on its way: run `agents send` on that machine, then
  try again. A session erase goes on without that run and names the machine, unless no stored manifest names the
  session: that run may hold it, so the erase stops. Among several sessions, one that is already on the list stops
  nothing.
- New evidence arrived each of the three times that the erase was planned. Wait until no machine is sending, then run
  it again.
- The Worker refuses the plan although no evidence arrived. Run the same command again.
- For a session, the list of erased sessions cannot be read back from 1Password. Run the same command again. The erase
  of a secret goes on by the copy of the list on this machine and says so.
- Two captured ranges of one file overlap from different places. A run that was cut short and then tried again is no such
  case, but two captures at once can be, and so can a run that an older version cut short while the file was growing. A
  rebuild counts the lines they share twice. Erase the session that the message points to instead.
- A range is missing or ambiguous, or an object cannot be opened. The message gives its key.

The erase puts its sessions on the list right before it starts. A stop at that point leaves them there: their next lines
are left out and their copies under `sent/` go at each machine's next `agents send`, while the store still holds them.
The message names the sessions that this run put on the list. It does not name those of an earlier run that was killed.
Run the same command again to remove them all.

If it stops after that, run the same command again to finish. It names the session that it was at work on. When only the
last answer of the Worker was lost, the erase is complete, and the command finds nothing more to erase.

Before it starts, the erase waits a little over two minutes, so that each machine that is sending sees that it has to
wait: one can take a minute to read the list and goes by it for another. It waits as long again when evidence is still
arriving. `AGENT_RECORD_ERASE_PAUSE` sets another time, such as `5 minutes`.

### Keep an erased session out

Each store has one private list of its erased sessions, in one field of a 1Password item that holds nothing else. Start
the field with `"entries": []`. The erase adds each session before it removes anything, and does not start when it cannot
read back what it wrote. The field holds JSON:

```json
{
  "writtenAt": "2031-01-01T00:00:00.000Z",
  "holds": [],
  "entries": [
    {
      "harness": "ClaudeCode",
      "sender": { "person": "example", "machine": "laptop" },
      "sessionId": "the-session-id",
      "refusedAt": "2031-01-01T00:00:00.000Z"
    }
  ]
}
```

To add a session by hand, write an entry of that form. `sessionId` is the harness's own id, with no path and no file
ending. A list with any other is not taken. Leave `holds` to the erase, and do not edit the field while one runs:
1Password keeps only the last of two changes.

Run `agents refused --worker <origin> --reference op://<vault>/<item>/<field>` once on every machine that captures or
rebuilds. It keeps a copy that only you can read, and prints how many sessions this machine now refuses, never which. A
capture finds the copy by the `worker` in the machine's enrollment, which `agents enroll` writes. Update the checkout
that rebuilds before any that captures. From then on:

- A capture keeps nothing of a session on its machine's copy. For Claude Code that includes the session's sub-agents. A
  Codex sub-agent is a thread of its own, so erase and list each one by its own id. Capture and `agents send` go by the
  harness and session id alone, whichever sender the entry names.
- `agents send` reads the list again first. It removes the session from the copies of what this machine sent before, also
  when nothing is queued, and says how many segments that were. A copy that it cannot read is named in a warning, and so
  is one that lost its segments while its receipts or manifest could not be rewritten. Neither stops the sending. Segment
  files that no manifest names go too, since nothing tells whose they are. The copies of all stores lie in one `sent/`
  folder, and each sending clears it by the list of the store that it sends to.
- `agents send` then looks at the queue and takes the session out of each run whose sending has not begun. The copies go
  first, so that a Worker that does not answer cannot put them off.
- A run whose sending was tried goes first, as it was, since a part of it may already be stored. That holds even if the
  Worker answered with a failure on its first file, as it does while an erase runs. Only when the Worker refused the
  machine's token there is nothing of the run stored, and the session is still taken out. The oldest queued run also goes
  as it was at the first sending after this update, because nothing tells whether it was begun. If such a run holds a
  listed session, `agents send` warns how many of its segments went with it. Erase that session again then. The
  next sending clears that run's copy.
- A queued run can hold pieces of a file that could not be read to its end, with no manifest that names them. A capture
  does not leave such a run any more. `agents send` passes over an older one with a warning, and sends the runs after
  it. The older run stays on the machine, also when it holds words of a session erased since.
- A rebuild from the Worker leaves out what is still stored of the session from the sender its entry names, and says so.
  Erase it again to remove that. `agents rebuild --data` does not use the list, and reads the session from `sent/`
  until the next `agents send` has cleared it.

If `agents send` cannot read the list, it sends nothing and the runs stay in the outbox. An `op` that gives no answer
within a minute counts as one that cannot be read. A rebuild then uses the machine's copy and warns. The timer
finds `op` only if the PATH of your systemd user manager has its folder.

An entry in `holds` keeps each machine with the list from beginning another run, and a rebuild from publishing. A machine
sees the hold within two minutes, and finishes a run that is under way. The hold ends when the erase finishes, or after
two hours if it was cut short. On a machine where no list is set up, nothing is left out, and `agents send` says so.

When an erase says that a run is only partly stored, run `agents send` on the machine it names, then erase again.

A session taken off the field stays refused on each machine that has read it. The same goes for a list read from a wrong
`--reference`: its sessions stay in this store's copy, and the next erase on that machine writes them to the field. To
undo that, delete the copy, which is the file with the store's
host in its name under `~/.config/agent-record/refused/`, and run `agents refused` again with the right reference. Do so
before the next capture and the next `agents send`. A capture leaves those sessions out for as long as the copy names
them. A send also takes them out of the queued runs and of the copies under `sent/`, and nothing brings those back.

## Restore a session

`agents restore <session> --to <folder>` writes one stored Claude Code session back as files: its transcript, its
sub-agents' and whatever else was captured of it. The folder must not exist yet. It is made for you alone, and it holds the
transcript in plain text, so remove it when you are done. Each file lies at `<person>/<machine>/<its path there>`, by the
person and machine that captured it. Nothing is written over: should two stored files belong at one place, the restore
stops at the second.

It reads the store with the credential in `AGENT_RECORD_REBUILD`, and says so and stops while an erase is at work. It
fetches all the evidence that this machine has not kept from an earlier rebuild, not only the session's, so the first run on a
machine takes long. Give `--data <folder>` to read a capture folder of this machine instead.

An erased session is not given back. For the Worker's store that takes its [list of erased
sessions](#keep-an-erased-session-out) as it is now: the restore reads it from 1Password before the fetch and again
after it. When it cannot be read, or none is set up on this machine, the restore stops and writes nothing. This
machine's older copy is not enough, since a session erased after the copy was made would come back. A capture folder
does not say which store it is sent to, so `--data` refuses a session that any list on this machine names. On a machine
with no list, `--data` knows of no erase. Lines that another session copied from an erased one come back with that other
session.

A file that this machine captured is compared with its original, after the original's secrets are replaced in the same
way. The enrollment gives this machine's name: `~/.config/agent-record/enrollment.json`, or another file with
`--enrollment`. A file that another machine captured is not compared, since a file at the same path here is another one.
Nor is one whose original is gone or cannot be read. The first line counts the files that are the same, those that were not
compared and those that are different or not whole. Every file with something to say gets a line of its own, with counts and
no text. When a file is different or not whole the command fails, so that a script notices.

Something in the store that cannot be read gets a line too. The command also fails when that may hold more of the session: a
run whose manifest is missing or damaged, which a run that is being sent at that moment looks like as well, or a sub-agent's
file beside the session of which nothing opens. A stored range that no manifest names, and receipts that cannot be read, are
said and are no fault. What a capture of another harness could not read is not said.

A range can differ though nothing is wrong: the comparison knows the secrets that this machine holds today, and one
changed since the capture is no longer among them. The rules that find secrets also change, so a range captured under older
rules can differ from one replaced today. A file that is rewritten, and so stored whole, no longer says what was stored
once it was written again. One that differs and was written to after its capture counts as not compared, and its line says
why. Only Claude Code sessions can be restored.

## Count the keys still in the store

`agents stored-keys` reads every object of the Worker's store once. It prints how many secrets the redactor of today
still finds in them, by kind, and how many lines of transcripts are not whole. It prints numbers only: no name, key,
hash or text of the store, and none in a refusal either.

It asks the Worker only to list and to read, with the credential in `AGENT_RECORD_REBUILD`. Each object is counted in
memory and then dropped, so no copy stays on this machine, packed or not.

- A session with a model from `private-models.json` in any of its stored files is left out of the counts, and the number
  of such sessions is printed. On a machine without that list the command stops before it reads the store. To notice the
  model it has to read the session's lines in memory, as a capture does.
- A segment that no readable manifest names is not read, since nothing says whose session it is. An object that does not
  come, or does not open, is counted as one that could not be read.
- A range that was captured twice is stored twice, and its secrets count twice.
- `HighEntropy` is text that only looks random. `MachineSecret` knows the secrets in this command's own environment and
  not those of the machine that captured.

## Verify

Run `bun run check` here to type-check the workspace. Run `bun run test` for the local test suite.

## Related docs

- [Entry point](./src/bin.main.ts)
- [Command reference](../../../../docs/commands.md)

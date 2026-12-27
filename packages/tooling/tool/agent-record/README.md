# @beep/agent-record

Capture coding-agent activity locally and prepare redacted records for ingestion.

## Use

With the workspace binaries on PATH, run `agent-record --help` to inspect the available options.

## Boundaries

Keep raw evidence local and use enrollment settings to choose the destination.

Each segment is redacted, compressed with zstd and then named by the hash of what is stored. A plain segment from
before compression still opens as it is. Update the checkout that rebuilds, erases and runs the weekly loop before any
checkout that captures: an older reader takes a compressed segment for damaged text.

`agents capture` leaves out every Claude Code session that one private launcher ran, with its sub-agents, and so does
`agents owners`. It knows them by the model that Claude Code itself writes on a line, never by a name in what a tool
answered. A line that was cut off counts too, where it still shows such a key and name. How the names of its models begin
stands in `private-models.json`, in the folder of the enrollment for the one command and of the list of owners for the
other, as `{"prefixes":["example/"]}`. Case does not matter, nor do spaces around a beginning, and a blank one is refused.
The code does not say it, because
this repository is public. Without that file neither command runs, and the daily timer then sends nothing either.
`agents enroll` and `agents schedule` say so when it is missing. An update of the checkout does not, so write the file
before you update a machine that captures. A machine with no private launcher needs
`{"prefixes":[]}`. One such line in any transcript of a session leaves the whole session out. Its sub-agents' transcripts count,
and so do its copies in another project's folder beside it. A copy under another account's home is seen by
`agents owners` only. What was captured before an ordinary session went on under that launcher stays.

A session that holds what was said under that launcher is left out too, however far back that was: its lines name the
private one, the private one's transcript says that it goes on in it, or it begins at a compaction whose mark stands in
that transcript. `agents capture` looks for the last two in the same project folder alone. An ordinary session that begins
at the same mark is left out with it. Where a file that decides this cannot be read, the session waits, unless it begins
with a message of its own and only another session's transcript beside it is unreadable. Words that a person or an agent
carried into another session by hand cannot be recognised.

Claude Code clears a transcript away after some weeks. A session that holds the words of one whose transcript is not on
this machine is held back, because nobody can tell which model ran in that one. It holds them when its lines name that
session, or when they say that it goes on from one and give no id. A session further along such a chain is held back as
well. The report counts these apart from the private ones, and `agents owners` does the same. Nothing is deleted: when the
missing transcript is back, the next run decides again. A session that only began after `/clear`, or that another one
started, holds no words of it and is kept. One that begins with a summary, names no session and whose mark no transcript
holds shows no source at all, so `agents capture` keeps it.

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
A tool's file is judged as a line's folder is: by the longest listed folder that holds it, by the remote of its
repository, and by every place a link leads through. A linked worktree or a submodule counts as the repository that keeps it, also when that
one no longer knows the worktree, and a repository inside a client's as theirs. A remote that is a folder on this machine is followed. A listed folder that is the
repository's own or lies inside it decides alone. A folder deleted from inside a repository that is still there counts as
that repository's, and so does a folder inside one that may not be read; list it when it was another's.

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
- A file, a line or a repository could not be read. The line below the table counts them.

A folder of yours or a shared tool inside a client's folder is held back as well when a wildcard may lead to it.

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
within a minute counts as one that cannot be read. A rebuild then uses the machine's copy and warns. The daily timer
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

# stream

OBS scenes, live overlays, and session templates for the Wazoo stream, live on YouTube
as [Wazoo Ethan (@WazooEthan)](https://www.youtube.com/@WazooEthan).

Owner: [@EthanThatOneKid](https://github.com/EthanThatOneKid). Set up, check, test, and
build with
`npm ci && npm run format:check && npm run lint && npm run check && npm test && npm run e2e && npm run build`.

The overlays show what's on the bench, a countdown, and a task checklist. A tiny CLI
updates them from the terminal you're already in, so keeping the stream readable never
means alt-tabbing through OBS.

## Quick start

Requires Node 22.18+ (TypeScript runs natively; there is no build step for the code, and
no runtime dependencies).

```sh
npm install
npm run build        # writes dist/wazoo-stream.scenes.json for this machine
```

Then in OBS:

1. **Settings > Video**: set Base and Output resolution to `1920x1080`. The layouts are
   drawn for 16:9, which is what YouTube expects.
2. **Scene Collection > Import**, and choose `dist/wazoo-stream.scenes.json`.
3. In the **Webcam** source pick your camera; in **Display** pick your main screen and
   in **Game Screen** your game screen.
4. **Settings > Stream**: choose YouTube, **Connect Account**, and pick the **Wazoo
   Ethan** channel. Open chat from the **Docks** menu so it stays off stream.
5. **Settings > Output** (Advanced mode): record in Hybrid MP4 or MKV with audio tracks
   1 and 2. Track 2 has no music, which makes editing clips easier.
6. Make sure the **Mic/Aux** meter moves and is not muted.

Both screen captures crop the Windows taskbar off the bottom with a **Hide Taskbar**
filter. The taskbar is 48 px at 100% display scaling, 72 at 150%, and 96 at 200%, so set
each screen's crop to match its scaling when you build:

```sh
npm run build -- --display-crop 72 --game-crop 96
```

`0` turns the crop off. To change it without re-importing, edit the filter in OBS under
the source's **Filters**.

The collection embeds absolute paths to `overlays/`, so re-run `npm run build` and
re-import if you move the repo. `dist/` is gitignored for that reason.

## Scenes

| Scene             | Use it for                                                     |
| ----------------- | -------------------------------------------------------------- |
| **Starting Soon** | Countdown and today's tasks while you set up.                  |
| **Main**          | Screen, goal strip, camera, and chat.                          |
| **Focus**         | Screen-first, with a slim goal and timer bar along the bottom. |
| **Focus + Cam**   | Focus, with a small camera in the bottom-right corner.         |
| **Main + Game**   | Main, with the game screen camera-sized under the chat.        |
| **Game + Main**   | The reverse: the game large, your main screen under the chat.  |
| **Game Focus**    | The game screen, a small webcam, and the goal and timer bar.   |
| **Break**         | Big countdown plus a rotating "stand up, drink water" nudge.   |

An **Alerts** layer sits on top of all eight scenes and shows subscriber, member, gifted
membership, and Super Chat cards (see [`docs/alerts.md`](docs/alerts.md)). It plays what
you queue with `npm run session -- alert ...`, or what `npm run youtube` reads from your
channel.

A **Music** source plays on Starting Soon and Break only, on audio track 1. We use a
free StreamBeats album (see [`docs/music.md`](docs/music.md)).
`npm run session -- music "Artist - Title"` shows a label on screen.

The mic chain is noise suppression, a +6 dB gain, a compressor, and a limiter. Desktop
audio starts below the mic. Check levels with a short recording: speech should mostly
reach the yellow part of the OBS meter.

The game scenes capture a whole second monitor through the **Game Screen** source, so
everything on that monitor shows. Run games there, and keep private windows off it.

Chat shows on **Starting Soon**, **Main**, **Main + Game**, **Game + Main**, and
**Break**, never on the focus scenes. Rehearse it with `npm run session -- chat test`.
Live messages appear only when the bridge runs with `npm run youtube -- --show-chat`.

## Running a session

```sh
npm run session -- goal "Ship the OBS kit"
npm run session -- task add "Write the HUD"
npm run session -- timer 45 "Block 1"
npm run session -- task start       # time each task, LiveSplit style
npm run session -- task done 1      # records its time and moves on
npm run session -- task pause
npm run session -- alert follow Ada
npm run session -- break           # 5 minutes, then switch to Break
npm run session -- status
```

To skip typing the goal and tasks live, write a session plan ahead of time and load it.
Plans are JSON files in [`sessions/`](sessions/), checked against
[`session.schema.json`](sessions/session.schema.json), so editors autocomplete them. A
plan sets the goal, the tasks (the `"segments"` list, LiveSplit's word), and optionally
the title and a countdown. Loading resets the session first.

```sh
npm run session -- load sessions/public-test.json
```

A real stream also gets an agenda next to its plan, with the same name. The first one is
[`2027-01-05-first-stream.md`](sessions/2027-01-05-first-stream.md).

The dashboard's **Session state** section does the same: pick the file, check the
summary, then **Confirm load plan**.

To swap only the tasks, keeping the goal, title, and timer, load a file holding a JSON
list such as `["5-1", "5-2", "5-Castle"]`, or any plan file (only its `"segments"` are
used): run `npm run session -- task load <file>`, or use the file picker in the
dashboard's **Tasks** section.

Each task is its name as text, or an object such as `{ "name": "5-1" }`. Both work in
plans and task files. Files use `"segments"`, not `"tasks"`; an older plan with a
`"tasks"` key is refused until the key is renamed.

### Runs, PBs, and golds

Tasks loaded from a file are timed like a LiveSplit run. An attempt starts at the first
`task start` and finishes when the last task is checked off, or ends early on `reset`.
Loading another plan or task list during an attempt counts as a reset. Checking off a
task while an earlier one is open skips the earlier one, and the time goes to the task
you checked. `task undo <n>` on the last split undoes it. Paused time never counts.

When an attempt ends, nothing is written yet. The dashboard shows a **Save this
attempt?** prompt at the top with the new golds (best segments) and whether it's a new
PB; `npm run session -- status` shows the same. Save it there, or run `splits save` to
keep it or `splits discard` to drop it. A waiting attempt survives restarts, and the
next attempt can't start until it is saved or discarded. A reset attempt still saves its
golds; only a finished, faster one replaces the PB.

Times go in `splits/<id>.splits.json`, described by
[`splits.schema.json`](splits/splits.schema.json). The id is the plan's `"id"` if it
sets one, otherwise the plan's file name, so `public-test.json` uses
`splits/public-test.splits.json`. The folder is gitignored: run times are personal.
Tasks typed with `task add` have no splits file, so they are timed but not saved as
attempts. Segments match tasks by position. If the names stop matching, the attempt
can't be saved and there is no comparison; to change the route, rename or delete the
splits file.

With a splits file, the HUD and the dashboard's task list show each finished split's
difference from the PB split, green when ahead and red when behind, and a star on a
gold. The running split shows a difference only once you're behind PB pace. The sum of
best (the sum of golds) shows next to the total.

Run `npm run session -- help` for everything. A shell alias like
`alias session='npm --prefix ~/path/to/stream run --silent session --'` makes it
`session goal "..."`. The overlays pick up changes within about two seconds.

## Dashboard

`npm run dashboard` serves buttons for the timer, break, goal, tasks, title, music
label, alert test, and reset at `http://127.0.0.1:4757/`. In OBS, choose **Docks >
Custom Browser Docks**, give it a name, paste that URL, and apply. It runs the same
commands as `npm run session` and works only while that terminal stays open. It listens
on this machine alone and has no password, so any local program can use it. If port 4757
is busy, run `npm run dashboard -- --port 5000`.

[`dashboard/layout.json`](dashboard/layout.json) lists which sections show, top to
bottom: `plan`, `timer`, `goal`, `title`, `segments` (the **Tasks** section), `music`,
`chat`, `alerts`, and `status`. Leave one out to hide it. To change the layout on your
machine only, copy the file to `dashboard/layout.local.json` (gitignored) and edit that.
Reload the dock to see the change. An unknown name shows a warning at the top of the
page.

## Docs

- [`docs/persona.md`](docs/persona.md): who Ethan from Wazoo is, what the stream is, and
  what's on the bench.
- [`docs/session-plan.md`](docs/session-plan.md): fill-in template for the two minutes
  before you go live.
- [`docs/when-stuck.md`](docs/when-stuck.md): what to say when you have nothing to say.
- [`docs/go-live-checklist.md`](docs/go-live-checklist.md): before, during, and after.
- [`docs/channel-panels.md`](docs/channel-panels.md): description, links, schedule, and
  rules.
- [`docs/alerts.md`](docs/alerts.md): YouTube event cards, the live bridge, and how to
  rehearse them.
- [`docs/simulcasting.md`](docs/simulcasting.md): Twitch as a possible second target
  later.
- [`docs/music.md`](docs/music.md): background music for waiting and breaks, with the
  license notes.
- [`docs/chat-commands.md`](docs/chat-commands.md): Nightbot commands in YouTube chat.
- [`docs/test-stream.md`](docs/test-stream.md): how to test privately.

## Development

```sh
npm run format:check  # prettier
npm run lint          # oxlint
npm run check         # tsc: type-checks src/ and the overlay scripts
npm test               # node:test
npm run e2e            # Playwright: the dashboard and overlays in a real browser
```

The browser tests start their own dashboard with temporary state, so they never touch
your session. Locally they use the installed Microsoft Edge (`PW_CHANNEL=chrome` picks
Chrome instead); CI downloads Chromium. They do not test the dock inside OBS.

Overlay pages are plain JavaScript checked by `tsc` through `// @ts-check` and the
shared `State` type, because OBS browser sources load `file://` pages and can't run
`.ts` or ES modules. They read `overlays/state.js`, which the CLI writes; that file and
`state.json` are gitignored.

## License

MIT.

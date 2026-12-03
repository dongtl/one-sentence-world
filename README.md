# One Sentence World

English · [简体中文](README.zh-CN.md)

A browser puzzle game where one true sentence survives a reset. Carry a fact into the next room and let AI agents turn it into a new puzzle, with device drawings and a verified solution.

![v0.9 gameplay with live progress, exact rules, and an experiment-friendly device inspector](docs/images/playtest-v090-en.png)

*Actual v0.9.0 gameplay. The pictured prism room is honestly labeled procedural recovery; AI writes full rule programs when its design passes the same independent checks.*

**Explore → keep one true fact → reset → enter a puzzle shaped by that fact.**

## Swarm rebuilding: play in the browser (v0.10)

The next mode lets you **command agents to rebuild the current world**. The first mission is a greenhouse with 3 material and 3 power. Repairing both necessary facilities costs 4 material: a truthful one-fact reset is essential. Saving water can preserve backup power; saving a repaired facility can preserve the pump at victory. These are different resource strategies.

Start with `npm start` (Windows PowerShell: `npm.cmd start`) and open **[Swarm rebuilding](http://127.0.0.1:4173/swarm)**. The header links both ways between it and classic exploration at `/`. They use separate saves. No frontend build or dependencies to install. Chinese/English and independent music/effects/local narration/mute work in both modes.

![Swarm rebuilding: a real model proposal in the playable greenhouse](docs/images/swarm-v010-en.png)

*Actual browser UI replaying the retained, independently reviewed model run. This screenshot makes no new model calls. The greenhouse is one bounded mission; it is not yet an endless construction game.*

1. Choose **Make it bloom**, **Bloom with backup power**, or **Bloom with the pump intact**. Optionally add a directive. Changing the dropdown alone does not change an existing proposal: ask the swarm to plan again to submit the new preference.
2. Press **Ask the swarm to plan**. Members delegate, share versioned artifacts, simulate and review. The page shows actual events, calls and elapsed time. Waiting spends no game rounds. A cancelled or failed job leaves committed construction intact; there is no scripted model-success fallback.
3. **Review proposal** shows actual engine-simulated rounds, costs, the future retained fact and final tradeoff. **Approve this version**, then **Build the next round**. Approval never executes all rounds automatically.
4. At the reset boundary, choose a fact **already true now**. Compare all values before/after, then confirm. Only that atom survives; other resources/facilities return to baseline and the round counter returns to zero. A different fact clears the approved remaining route.
5. Continue the approved rounds to a real bloom. The result checks your selected preference. After eight unsuccessful construction rounds, preserve a fact and retry or rechallenge the baseline. A won mission offers rechallenge, with no automatic next mission or paid request.

Click a labeled facility to see its exact rules. **Build manually** uses the same real costs and preconditions, accepts up to two compatible operations with costs totaled, and cancels an unexecuted proposal when construction succeeds. Without a configured model, the primary button offers manual practice and the source is explicitly labeled. Text cannot invent resources or arbitrary new physics. On phones the scene becomes a readable facility list and the primary action remains at the bottom.

![Exactly one current fact survives: full before-and-after preview](docs/images/swarm-memory-v010-en.png)

*Same retained real-model run, replayed in the shipped UI. The preview is not a world mutation.*

~~~sh
# Offline, explicitly SCRIPTED protocol fixture; no API calls or keys
npm run demo:swarm -- --lang en

# Real agents: configure the game's .env as described below, then opt in
npm run verify:swarm:model -- --en
~~~

In Windows PowerShell, use `npm.cmd` in place of `npm`. The real check sends two directives to your configured model: prioritize backup power, then preserve the repaired pump. Each directive allows at most **5 members, 2 concurrent requests, 12 model turns and 90 seconds**. API usage is billed by your provider. `demo:swarm -- --model --priority backup-power --lang en` runs only one live case. Without `--model`, the demo never loads model credentials.

Members have separate conversations, dynamically delegate work, explicitly share artifact versions, simulate proposals, and obtain another member's independent review. There is no agent shell, arbitrary file access or generated-code execution. JSON action envelopes are executed by the harness; this adapter does not claim native function calling. Official DeepSeek Flash uses low-effort thinking for this new core; `OSW_SWARM_THINKING=disabled` opts into the measured fast mode. Classic model settings are unchanged. Private reasoning is discarded, not displayed or exported.

The CLI's clearly named **demo-player** automates human approval/construction/reset only for its demonstration. In the browser **you** perform them. Agents only propose and simulate. **Collaboration & construction** opens public tool events and player commits; export contains the mode's checkpoint and public records, not private conversations or a raw-directive field. Typed directives are transient. Tool failures and rejected experiments remain visible. Private runs, profiles and logs under `work/` are ignored from Git.

**Autosave:** every committed command and public planning update saves to `one-sentence-world/swarm/1`; one previous valid checkpoint is retained. Reload/restart using the **same browser and address/port** resumes the world and approved remaining rounds, including a pending reset. Unfinished model calls are marked interrupted and must be started again. Damaged bytes are preserved until explicit backup recovery or a new game; export the raw damaged save first if needed. Full/blocked storage warns and continues in memory. Clearing browser data, changing origin/device or private browsing may lose the local save. Export is currently for backup/diagnostics, with no in-game import UI. Classic progress uses another key.

Continue the same save in one tab. If another page changes it, this page stops writing and offers separate local/shared exports before reloading the latest checkpoint. Full in-memory records remain downloadable even beyond the autosave size cap; the log shows the latest 256 entries. Manual preferences save and determine the result; editing a pending proposal's preference is a draft until replanning or manual construction. A temporary service connection failure offers **Retry connection**, separate from “no model configured” and from the last run's recorded source.

Use the computer instructions below on Windows or macOS. For same-Wi-Fi phones, use the computer's LAN address and append `/swarm`, e.g. `http://192.168.1.20:4173/swarm`; `127.0.0.1` on a phone means the phone itself. No desktop/mobile app is required. Model configuration stays in the **server's** `.env`, never in phone settings or frontend JavaScript. Restart the service after configuring it. For hosting, the same Node service serves the page and `/api/swarm`; this mode is not a static-only deployment. The bounded shared job gate is not user authentication or per-user billing isolation.

`npm run verify:swarm:browser` runs isolated offline fixture/manual UI checks with no model usage. `npm run verify:swarm:browser -- --model` opts into **exactly two** bounded live page/HTTP playthroughs. It reads the game's `.env` or `OSW_MODEL_ENV_FILE`; never put API keys on the command line. See [v0.10 browser design and evidence](docs/releases/0.10.0.md), [native pen.dev source](design/swarm-rebuild.pen), and [core design](docs/releases/swarm-core.md). Two observed successful runs do not establish reliability, subjective fun or commercial readiness.

## Direct the AI, then test its world

At a completed room, open **Direct the AI designer** in the memory panel:

1. Choose **AI chooses**, **Resource tradeoffs**, **Reversible routes**, or **Timed challenge**. The chosen mechanic is checked against reachable gameplay, including procedural recovery.
2. Optionally give the next world up to 160 characters of inspiration, then select one true fact to carry. Inspiration is a creative brief; it does not create arbitrary new rules or guarantee a literal implementation.
3. Confirm the fact and challenge together. The visible generation panel shows the current task and elapsed time. **Cancel and stay here** preserves the current room and save.
4. Inspect the new room's actual source. A model room uses AI-written rules and, when needed, new device drawings. Procedural recovery fulfils the mechanic but does not use the inspiration.

**Experiment without losing your work.** The map shows progress, modes, and active clocks with meaningful state names. Select a device for its current effects, resource caps, unmet requirements, and first-matching operation; expand **Exact rules** for all branches. Moving still costs turns, so a forecast made before approaching is based on the current values. **Undo last command** reverses one command, including an entire click-to-walk path; up to 40 commands survive reload. It cannot cross a fact reset, room transition, restart or checkpoint return. **A little hint** gradually reveals the current obstacle, a useful device, and one concrete step. It uses the actual current state and never moves the player.

The new **Prism return room** adds a distinct recovery grammar: charge on A, capture a beam on B, then return to A with the right resource balance. This is a measured return-path puzzle, rather than a collector/processor room with a different name. The remaining finite grammars can still repeat recognizable patterns. This is an actively developed prototype; it is not a claim of commercial readiness or reliable model delivery. See [0.9.0 playtest findings](docs/releases/0.9.0.md).

The direct inspiration input is not written to save/diagnostic fields. AI-created game text can reuse its words and is saved with the room.

<details>
<summary>See the reset preview and a real AI generation record</summary>

**One sentence changes the reset.** Filling the tank drains the battery. Keep “The water tank is full” and reset: the water stays, while the battery returns to full charge. The preview compares what each choice preserves and restores.

![Reset preview comparing water and battery choices, with before-and-after values](docs/images/memory-reset-en.png)

**Agents design the room and draw its devices; the harness verifies the result.** This historical v0.7.0 screenshot replays an accepted DeepSeek Flash run. The bridge puzzle uses the carried water fact. v0.8.0 replaces this template-based design path in the shipped browser with free puzzle programs and additional gameplay checks, described below.

![An accepted AI-generated bridge puzzle with its actual agent collaboration and harness validation record](docs/images/agent-generation-en.png)

</details>

## Music, sound, and narration

Click **Enable audio** above the room to start listening. **Music**, **Effects**, and **Voice** have independent on/off buttons. Expand **Volume and mute** for three volume sliders and **Mute all**. Settings survive reloads in the same browser; a newly opened page stays silent until enabled again. Backgrounding the page pauses audio. These settings are separate from your game save.

The ambient score and interaction sounds are synthesized by original project code, including room variations and a short motif when a fact survives a reset. No music tracks, recordings, samples, voice models, paid TTS, or external audio downloads are required.

Narration reads a few key moments in the selected UI language using an available **local device voice**. Voice availability and tone vary by browser and operating system. If no matching local voice exists, the written cue remains and the page explains the limitation; remote voices are not selected. System voices retain their platform's terms and are not bundled or relicensed by this repository. See [audio sources and behavior](NOTICE.md#audio--声音).

## Supported devices and requirements

This is a browser game. The machine running the server needs Node.js 22 or later. Players opening its website do not need Node.js or a model API key. The runtime has no npm dependencies, so `npm install` is not required.

| Device | How to play |
| --- | --- |
| Windows computer | Run the server locally and open it in a browser, or visit a hosted instance |
| macOS computer | Run the same source locally and open it in a browser, or visit a hosted instance |
| iPhone / iPad | Open a computer's LAN server or a hosted instance in a browser |
| Android phone / tablet | Open a computer's LAN server or a hosted instance in a browser |

Development and automated verification currently run on Windows. macOS, iOS, and Android are compatibility targets awaiting real-device acceptance testing. Responsive layouts, tap-to-move, and on-screen direction buttons are implemented.

## Start on a computer

Download and extract the source, then open the project folder containing `package.json` and `server.mjs` in a terminal. Replace the example paths below with your actual extraction folder. Open the game through the server; double-clicking `index.html` does not start the complete game.

### Windows: PowerShell

~~~powershell
Set-Location -LiteralPath 'C:\path\to\one-sentence-world'
node --version
npm.cmd start
~~~

`node --version` should show `v22` or later. The Windows example uses `npm.cmd` to avoid PowerShell execution-policy restrictions on `npm.ps1`.

### macOS: Terminal

~~~sh
cd "/path/to/one-sentence-world"
node --version
npm start
~~~

### Open, stop, and restart

Open [the local game](http://127.0.0.1:4173/) once the server starts. Keep the terminal running while playing. Press `Ctrl+C` in that terminal to stop the server. After restarting the computer, return to the project folder, start the server again, and reopen the original URL to continue saved progress.

From v0.8.0, `npm start` automatically reads the optional project `.env`; existing process environment variables take precedence. Restart the old process after changing model settings, `HOST`, or `PORT`. This explicit form also works:

~~~sh
node --env-file=.env server.mjs
~~~

The default URL is `http://127.0.0.1:4173/`. If you change `PORT`, use the matching port in your browser. Saves are associated with the address, as described below.

## Play on a phone

### Option 1: Connect to a computer on the same Wi-Fi

1. Connect the phone and the computer running the game to a LAN that permits communication between devices. A wired computer and a phone on the same router's Wi-Fi also work when the router permits this traffic.
2. Prepare `.env` in the project folder. If it does not exist, use the first-time copy instructions in “Configure AI generation” below. Model settings may remain empty for a mobile trial.
3. Change the existing `HOST` and `PORT` entries in `.env` to the following values. Edit existing entries rather than adding duplicates:

~~~env
HOST=0.0.0.0
PORT=4173
~~~

4. Stop the old server, then run this command from the project folder:

~~~sh
node --env-file=.env server.mjs
~~~

5. Find the LAN IPv4 address of the computer's active network adapter. On Windows, run `ipconfig` and look for the Wi-Fi or Ethernet adapter you are using. On macOS, check the IP address of the active connection in the system network settings. Use the computer's address on that LAN, such as `192.168.1.20`.
6. Open `http://192.168.1.20:4173/` in the phone's browser, replacing the example IP with the computer's actual address. If Windows Firewall asks to allow Node.js networking, allow it on the private network used for the LAN.

`0.0.0.0` is a server listening address. Enter the computer's actual IP on the phone, even if the startup log shows `0.0.0.0`. On a phone, `127.0.0.1` and `localhost` refer to the phone itself and cannot reach the computer.

Keep the computer awake, connected, and running the server throughout the trial. This method cannot connect when the phone uses only cellular data, the Wi-Fi isolates guest devices, or LAN routing rules block device communication. The computer can continue using its original `http://127.0.0.1:4173/` URL.

### Option 2: Visit a hosted website

After deploying the service to a server and providing an accessible URL, computers and phones can open it in a browser. The hosting server keeps the game service running; players do not need to deploy the project on their own devices. The source and ZIP archive do not automatically provide a public website. Hosting requires a separate deployment. Model configuration stays on the server.

## Controls and the first puzzle

Use the language selector in the header to switch between English and Chinese at any time. The choice is saved in this browser. Switching updates the interface and room text while preserving the current game state.

| Action | Computer | Phone / tablet |
| --- | --- | --- |
| Move to a floor tile | Click the tile to follow an available path | Tap the tile to follow an available path |
| Move one tile | WASD or arrow keys | On-screen direction buttons below the map |
| Wait one turn | Press `.` or click “Wait one turn” | Tap “Wait one turn” below the map |
| Inspect a device | Click it to read its name, purpose, and requirements | Tap it to read its name, purpose, and requirements |
| Walk to or operate a device | Use the text button in its details; E also operates a nearby device | Use the text button in its details |
| Follow the next objective | Read the current objective and use its action button | Read the current objective and use its action button |
| Remember a fact and reset | Use the memory panel and confirmation dialog | Use the same panel, the phone keyboard, and confirmation dialog |

Try the first greenhouse puzzle in this order:

1. Follow the objective to find the pump and fill the tank. Pumping drains the battery.
2. Write “The water tank is full”. Preview that only the water level is kept and that the reset restores the battery's starting charge.
3. Use the restored charge and retained water to complete the lighting and growing objective, then walk to the exit.
4. Choose a true fact at the exit: the tank level, battery charge, or flowering seedling. Each becomes input to the puzzle director, which designs a new resource, routing, order, conversion or timing challenge. “Choose another memory” returns from the second room to the same greenhouse ending.

Timed devices count game turns. Clicking a distant tile can move several tiles in one action, consuming a turn for each step. Chinese and English facts work locally, including “The battery has 2 units of charge”. The sentence must match the current state.

In the greenhouse, the reset dialog lets you compare keeping water versus battery. Previewing does not change progress; the reset happens only after confirmation. The objective card then shows the water and battery values before and after the latest reset, saved with the run. The second room explains the inherited memory, and “Choose another memory” lets you compare the other branch.

## Facts become the next puzzle

Before completing the greenhouse, you can retain water or power. Victory unlocks a third fact: **“This seedling is blooming.”** The same seedling, its identity and its appearance enter the next room. Its position may change. Its flowering state must affect a real operation in the verified solution.

After the authored greenhouse, the shipped browser requests free puzzle programs. A model designs actual conditions and effects without a reference checker/latch room. A compiler supplies identifiers, bilingual bindings, a compact layout and device drawing assignments. Every delivered room must require at least three interactions (four at later target tiers), contain useful choices with different consequences, use the inherited fact and produce a new carryable binary state. It **replaces** the previous fact; memories do not accumulate into an inventory of powers. Existing saved rooms remain playable; their next transition adopts the new generator.

The director selects underrepresented combinations of resource allocation, conversion, routing, ordering and timing. An independent 16,000-state engine analysis checks actual necessary interactions and consequential choices. It rejects incomplete evidence, recent equivalent mechanics, repeated strategies and dominant profiles. Twenty compact history entries survive reloads. Cosmetic differences and a model's own difficulty claim do not establish variety or quality.

![An actual v0.8.0 model-designed resource conversion and routing puzzle, replayed in the browser with its model label](docs/images/puzzle-v080-en.png)

*An accepted DeepSeek Flash program with resource conversion and routing, including a newly drawn device. In the final continuous 20-room online sample, 4 rooms came from the model and 16 from procedural fallback. The configured model's delivery remains limited. See [the bounded acceptance results](docs/releases/0.8.0.md).*

<details>
<summary>Actual engine evidence for this model room · Spoilers</summary>

![The collapsed-by-default design panel opened to show the real challenge, four necessary interactions, choice evidence and source](docs/images/evidence-v080-en.png)

</details>

Click a suggested fact to see its source object and canonical sentence. Reset previews show the actual state changes. Cancel changes nothing. A next-room transition is committed only after local validation and replay; a failed generation preserves the current room and greenhouse checkpoint. “What did this fact change? · Spoilers” is collapsed and explains actual counterfactual evidence when opened.

Supported facts are existing water/power values 0–3 and declared device states 0/1, including a true zero state. Canonical Chinese and English sentences work locally. Other phrasing may be parsed by the configured model, but must still resolve to one declared fact matching the current state. Arbitrary new rules, relationships, executable code and multiple simultaneous facts are unsupported.

The offline fallback has a bounded set of layouts and procedural drawing variants. It supports continued play, with recent-room checks, without promising infinitely unique puzzles. The project does not train a model or maintain a global asset collection. Model and offline sources are shown separately; a ready model indicator alone does not prove a room came from the model.

| Bound | Current value |
| --- | --- |
| Fact definitions per room | 2 resources plus at most 2 device facts |
| Active inherited facts | 1 |
| Room size / devices / fields | 5–13 columns, 4–11 rows / 14 devices / 9 fields |
| Custom drawing recipes | 3 per room, including carried art; latest 12 in the run cache |
| Drawing layers | Up to 10 per idle/active state |
| Search / recent-room checks | 16,000 states / 20 compact mechanic entries and 6 legacy signatures |
| Model generation | Up to 4 program submissions, 2 drawing attempts, 52-second total budget; 2 concurrent generation requests |
| Protocol input / sequence bound | 64,000 bytes / room index up to 1,000,000 |

The sequence bound is an integer guard, not a promise of one million authored levels. A carried object's recipe travels with its fact, so cache eviction does not replace its appearance.

## Configure AI generation

Without a model connection, the built-in generator provides playable rooms. To use AI agents, first create `.env` in the project folder. If it already exists, edit it and retain its current settings; skip the copy step below.

First-time setup in Windows PowerShell:

~~~powershell
Copy-Item -LiteralPath '.env.example' -Destination '.env'
~~~

First-time setup in macOS Terminal:

~~~sh
cp .env.example .env
~~~

Make sure the filename is exactly `.env`, without an additional `.txt` extension. Dotfiles are hidden by default on macOS; open the project folder in a code editor to edit the file.

Open `.env` in a text editor, remove the leading `#` from the model entries you need, and set the full Chat Completions URL and model ID. Set a key if the service requires authentication. The values below are placeholders:

~~~env
OSW_MODEL_URL=https://your-model-host.example/v1/chat/completions
OSW_MODEL_NAME=your-model
OSW_MODEL_API_KEY=your-key
~~~

~~~sh
node --env-file=.env server.mjs
~~~

Restart the server after editing `.env`. The key stays on the server. Official DeepSeek Flash uses fast JSON with an 8,192-token cap for new puzzle programs and a 30-second request allowance. Drawings and other short tasks default to 20 seconds; `OSW_MODEL_TIMEOUT_MS` controls these from 1,000–30,000ms. The total model-room allowance is 52 seconds. Reasoning-enabled experiments exhausted the smaller token/time budget before reliable final programs, so this version uses concrete program submissions and engine feedback. It never displays or stores a private reasoning transcript.

New designs use `programVersion:1`: bilingual objectives, resources, bounded integer fields, devices with declarative `when/set/add` actions, exit conditions and a new outgoing fact. The reserved `memory` alias refers to the actual carried state. No generated JavaScript executes. The model can revise its program after concrete compiler, solver or gameplay feedback. Older API clients retain the previous design contract for compatibility.

The “AI connected” indicator, or a health response with `mode: "model"`, means that the server loaded model settings. Check the room's collaboration record to see whether an actual generation request succeeded.

The room designer proposes a program; the compiler creates layout bindings and asset briefs. The harness searches a solution, replays it without the carried fact, and checks actual gameplay quality. Up to four program submissions can repair concrete failures within the 52-second allowance. Once rules pass, asset agents draw new devices in parallel, with two attempts per drawing. Existing recipes may be reused. The generation record shows actual progress, feedback, retries and procedural fallback.

New AI rooms include English text alongside their Chinese text. Older saved AI rooms can request an English translation through the configured model when English is selected. The result is saved with the room. A failed translation exposes a retry action.

Canvas draws idle and active device recipes from the same state used by the game engine. Validated recipes can be reused in later rooms. This browser keeps the latest 12 recipes from the current run.

### Inspect a room and diagnose repetition

Expand **Room generation record → Puzzle design and evidence · Spoilers** to read the actual challenge brief, measured interaction count, consequential choice states and an example branch comparison. These are engine measurements, not a guarantee that a human will enjoy the room. The normal view keeps this analysis collapsed.

**Export room diagnostics** downloads the current room, state, carried fact, verified evidence and compact history. It excludes typed player phrases, settings and credentials; review generated content before sharing. CLI servers also keep submitted programs, rejection reasons, source and final rooms in ignored `work/generation-runs/runs.ndjson` (four rotating files, about 4 MB each). A run ID connects the page to the log. Disconnected browser-only fallback is available in the export, not the server's disk log. A log write failure does not prevent play.

## Autosave and continuing a game

The sentence you remember controls which state survives a world reset. Browser autosave separately stores the complete run. After movement, device interactions, confirmed resets, and entry to a new room, the game writes progress to this browser's `localStorage`.

Saved data includes the room, player position, turn count, water and battery values, device states, confirmed memories, verification records, and generated asset recipes. After normally closing the page, quitting the browser, or restarting the computer, start the server again and reopen the same URL with the same browser profile. Play resumes from the last successfully saved state, without regenerating the current room or its artwork.

Keep these save rules in mind:

- Each browser profile stores one run per origin. The scheme, hostname or IP, and port identify an origin. `localhost`, `127.0.0.1`, and the computer's LAN IP have separate saves, as do HTTP versus HTTPS and different ports.
- Phones and computers save independently. A different device, browser, or browser profile cannot directly read the original save. Account-based cloud sync and a general save-import interface are not implemented. Recovery warnings offer raw-file exports.
- Keep the computer's IP and port stable for phone trials. Visiting a new IP assigned by the router opens a separate save location.
- Clearing website data deletes the save. Private-browsing sessions generally do not retain it after closing. Blocked storage, insufficient space, or browser cleanup may also prevent progress from persisting.
- Closing during next-room generation does not resume that task on reopening. The last saved game state is restored and generation needs to be requested again. Unconfirmed input and dialogs are not committed progress.
- “Restart room” restores the current room's entry state. Confirming “New game” replaces the current run with a fresh greenhouse game.

### Upgrading a 0.6 save and recovering backups

The main key stays `one-sentence-world/run/1`; new saves contain `formatVersion: 2`. Loading legacy data does not erase it. Only the structurally known original greenhouse gains the new seedling identity; a saved model room is never guessed to contain that seedling merely because it has a field named `bloom`.

Before the first migrated save is written, the exact original text is copied to `one-sentence-world/backup/0.6`. Later saves retain that backup. A different existing backup, a storage/quota error, or a detected main-save change from another tab blocks the write and shows a warning. This is an optimistic check, not an atomic transaction across browser processes: keep one active game tab per origin. Truly simultaneous writes can still overwrite newer progress. Malformed data starts a temporary in-memory game while retaining its text. A newer unsupported save version is never overwritten.

If saving is blocked, keep the page open and use **Export run** and **Export old backup** in the warning. Keep both files before making changes. On desktop Chromium browsers, DevTools → Application → Local storage → the original game origin shows the two keys. After exporting both, an experienced user can restore a chosen file's complete JSON text into the main key and reload. Restoring old data uses the same migration protection; if a different backup conflicts, preserve it externally before removing only that conflicting backup entry. Do not clear all website data as a recovery step. Exported saves contain game state and generated content, so review them before sharing.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `node` or `npm` is not found | Install Node.js 22 or later, reopen the terminal, and run `node --version`. Windows PowerShell can use `npm.cmd` |
| `package.json`, `server.mjs`, or `.env` cannot be found | Make sure the terminal is in the extracted project folder. Create `.env` before using `--env-file=.env` |
| Startup fails with `EADDRINUSE` | Stop the old game process using the port, or change `PORT` in `.env` and visit the new port |
| The computer can connect but the phone cannot | Confirm that `HOST=0.0.0.0` was loaded with `--env-file` and the server restarted. Check the computer's IP, shared LAN, firewall, and guest-network isolation. If a VPN or proxy is in use, check whether it blocks local subnet traffic |
| Settings changed but the game still uses built-in generation | Uncomment the model entries and restart with `npm start`. Existing process environment variables take precedence over `.env`; old running servers keep their previous configuration |
| The model indicator is ready but generation falls back | Inspect or export the room record for connection, format, rule, gameplay or drawing failures. `npm run verify:puzzles -- --model` checks the new path and consumes model usage |
| A restart appears to lose progress | Check the browser profile, scheme, hostname or IP, port, and whether website data was cleared. Return to the original browser and URL |
| The browser reports that progress cannot be saved | Check private-browsing mode, website-storage permissions, and available storage space |

## Verify and deploy

`verify:playtest` exercises the new player flow in its own disposable browser: undo across reload, current-state hints, exact rules, live clocks, chosen challenges, visible generation cancellation, and bilingual responsive layouts. It uses offline generation and spends no model usage.

Free-program requests optionally add `director:{version:1,mode:"auto"|"exchange"|"routing"|"timed",inspiration?:string}` to protocol 2 with `qualityVersion:1`. Inspiration is limited to 160 characters. Responses retain only the public version/mode contract; browser validation enforces the original requested mode. Extra field definitions may include an optional bilingual semantic `label` in the program, compiled into localized room text.

~~~sh
npm run demo
npm run verify
npm run verify:browser
npm run verify:playtest
npm run verify:audio
npm run verify:model
npm run verify:puzzles
npm run verify:puzzles -- --model
~~~

Run these commands from the project folder. In Windows PowerShell, use `npm.cmd` if needed. The demo and unit tests need no model credentials. `verify:browser` uses its own headless Chromium process, temporary profile and ephemeral local server; it never attaches to your normal browser. Set `BROWSER_PATH` to an installed Chromium executable if automatic detection fails. It checks the tutorial, three choices, successive device facts, cancel/fallback/reload, and Chinese/English layouts at 1440/390/320px. This is not physical-device testing.

`verify:model` reads the project's `.env` (or `OSW_MODEL_ENV_FILE`) and consumes model usage: exactly six room requests per round, seeds `[781045, 24681357]` × water/power/flower, at most two concurrently. It independently replays solutions with and without the fact and checks English, identity, rules, next facts and applicable new art. It requires at least one fully accepted **model** result for each type; offline successes do not count. Reports and screenshots go to ignored `work/`. A six-case smoke result is bounded evidence, not a statistical reliability estimate.

`verify:puzzles` runs a continuous 20-room chain through the HTTP service and real engine, requiring distinct recent mechanics, at least four observed profiles and eight strategies in offline mode. `--model` loads the same optional model configuration and records every model result, rejection and procedural fallback separately. Add `--require-model` to fail unless all 20 rooms actually came from the model. Online checks consume model usage. Reports and room artifacts are ignored under `work/puzzles-offline/` or `work/puzzles-model/`. `verify:model` checks the legacy API, not the new browser path. Continuous samples do not prove infinite uniqueness or subjective fun.

The browser uses protocol 2 with `qualityVersion:1`; health responses expose this capability. Existing clients without the quality flag keep the older planner; clients omitting `protocolVersion`, or sending `1`, retain water/power APIs. Protocol 2 uses complete version-2 fact tokens; `/api/memory` validates a supplied room/current-state snapshot. This is single-player state validation, not server-authoritative anti-cheat.

Use Node.js 22 or later for hosting. Set `PORT`, `HOST`, and model settings through server environment variables; hosted services commonly use `HOST=0.0.0.0`. Start with `npm start`, or `node --env-file=.env server.mjs` when managing settings in `.env`. No frontend build step is required: the same service serves the page and API. Health checks use `/api/health`. Configure an accessible HTTPS URL through your hosting platform for access across networks. The current version has no built-in account authentication or per-user model usage limits; provide those through the deployment environment before exposing a public model-backed service.

[Game design](docs/DESIGN.md) · [Editable pen.dev design](design/one-sentence-world.pen) · [Copyright and sources](NOTICE.md)

## License and copyright

Copyright (c) 2026 Dong.

From version 0.5.0, original project materials are provided under PolyForm Noncommercial 1.0.0. It permits the noncommercial uses, modifications, and distribution described in its terms, including its specified organizational uses. Commercial purposes outside those permissions require Dong's separate written authorization. This includes selling the game, operating it as a commercial hosted service, or incorporating it into a commercial product. Retain the required copyright notice and license when sharing copies. [License](LICENSE)

This is a source-available project with noncommercial terms. The Open Source Definition requires permission for commercial fields of use. [Open Source Definition](https://opensource.org/osd)

Dong retains copyright in the original protectable project materials owned by Dong. The contribution policy requires a separate written copyright assignment before accepting outside code or design contributions. Rights in independently created additions or third-party materials follow their applicable ownership and agreements. [Contribution policy](CONTRIBUTING.md)

Earlier copies already distributed under MIT retain their original permissions. Current licensing terms apply to version 0.5.0 and later distributions. For commercial licensing, contact Dong through the repository owner.

# One Sentence World

English · [简体中文](README.zh-CN.md)

A browser puzzle game where one true sentence survives a reset. Carry a fact into the next room and let AI agents turn it into a new puzzle, with device drawings and a verified solution.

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

`npm start` uses the process environment and defaults; it does not automatically read `.env`. If you have created `.env` for model settings, `HOST`, or `PORT`, stop the old process and start with this command instead:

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
| Inspect a device | Click it to read its name, purpose, and requirements | Tap it to read its name, purpose, and requirements |
| Walk to or operate a device | Use the text button in its details; E also operates a nearby device | Use the text button in its details |
| Follow the next objective | Read the current objective and use its action button | Read the current objective and use its action button |
| Remember a fact and reset | Use the memory panel and confirmation dialog | Use the same panel, the phone keyboard, and confirmation dialog |

Try the first greenhouse puzzle in this order:

1. Follow the objective to find the pump and fill the tank. Pumping drains the battery.
2. Write “The water tank is full”. Preview that only the water level is kept and that the reset restores the battery's starting charge.
3. Use the restored charge and retained water to complete the lighting and growing objective, then walk to the exit.
4. Choose a true fact at the exit to enter the next room. A full tank leads to the timed bridge canal; a full battery leads to the two-circuit switch room. “Choose another memory” returns from the second room to the same greenhouse ending so you can try the other branch.

Timed devices count game turns. Clicking a distant tile can move several tiles in one action, consuming a turn for each step. Chinese and English facts work locally, including “The battery has 2 units of charge”. The sentence must match the current state.

In the greenhouse, the reset dialog lets you compare keeping water versus battery. Previewing does not change progress; the reset happens only after confirmation. The objective card then shows the water and battery values before and after the latest reset, saved with the run. The second room explains the inherited memory, and “Choose another memory” lets you compare the other branch.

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

Restart the server after editing `.env`. The key stays on the server, and phone and computer browsers use that server's model configuration. For official DeepSeek Flash, the adapter requests non-thinking JSON output for interactive generation.

The “AI connected” indicator, or a health response with `mode: "model"`, means that the server loaded model settings. Check the room's collaboration record to see whether an actual generation request succeeded.

The room designer proposes a layout, rules, and asset briefs. The Harness checks a solution and replays it without the carried fact. Once the rules pass, asset agents draw requested devices in parallel. A failed drawing task retries independently. Each task has up to two attempts within a 52-second generation budget. The generation record shows task progress, feedback, retries, and any built-in fallback.

New AI rooms include English text alongside their Chinese text. Older saved AI rooms can request an English translation through the configured model when English is selected. The result is saved with the room. A failed translation exposes a retry action.

Canvas draws idle and active device recipes from the same state used by the game engine. Validated recipes can be reused in later rooms. This browser keeps the latest 12 recipes from the current run.

## Autosave and continuing a game

The sentence you remember controls which state survives a world reset. Browser autosave separately stores the complete run. After movement, device interactions, confirmed resets, and entry to a new room, the game writes progress to this browser's `localStorage`.

Saved data includes the room, player position, turn count, water and battery values, device states, confirmed memories, verification records, and generated asset recipes. After normally closing the page, quitting the browser, or restarting the computer, start the server again and reopen the same URL with the same browser profile. Play resumes from the last successfully saved state, without regenerating the current room or its artwork.

Keep these save rules in mind:

- Each browser profile stores one run per origin. The scheme, hostname or IP, and port identify an origin. `localhost`, `127.0.0.1`, and the computer's LAN IP have separate saves, as do HTTP versus HTTPS and different ports.
- Phones and computers save independently. A different device, browser, or browser profile cannot directly read the original save. Account-based cloud sync and save import/export are not implemented.
- Keep the computer's IP and port stable for phone trials. Visiting a new IP assigned by the router opens a separate save location.
- Clearing website data deletes the save. Private-browsing sessions generally do not retain it after closing. Blocked storage, insufficient space, or browser cleanup may also prevent progress from persisting.
- Closing during next-room generation does not resume that task on reopening. The last saved game state is restored and generation needs to be requested again. Unconfirmed input and dialogs are not committed progress.
- “Restart room” restores the current room's entry state. Confirming “New game” replaces the current run with a fresh greenhouse game.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| `node` or `npm` is not found | Install Node.js 22 or later, reopen the terminal, and run `node --version`. Windows PowerShell can use `npm.cmd` |
| `package.json`, `server.mjs`, or `.env` cannot be found | Make sure the terminal is in the extracted project folder. Create `.env` before using `--env-file=.env` |
| Startup fails with `EADDRINUSE` | Stop the old game process using the port, or change `PORT` in `.env` and visit the new port |
| The computer can connect but the phone cannot | Confirm that `HOST=0.0.0.0` was loaded with `--env-file` and the server restarted. Check the computer's IP, shared LAN, firewall, and guest-network isolation. If a VPN or proxy is in use, check whether it blocks local subnet traffic |
| Settings changed but the game still uses built-in generation | Uncomment the model entries and start with `node --env-file=.env server.mjs`. Existing process environment variables take precedence over `.env`, so check matching variables too |
| The model indicator is ready but generation falls back | Inspect the room record for connection, format, rule, or drawing failures. `npm run verify:model` runs an online check and consumes model usage |
| A restart appears to lose progress | Check the browser profile, scheme, hostname or IP, port, and whether website data was cleared. Return to the original browser and URL |
| The browser reports that progress cannot be saved | Check private-browsing mode, website-storage permissions, and available storage space |

## Verify and deploy

~~~sh
npm run demo
npm run verify
npm run verify:model
~~~

Run these commands from the project folder. In Windows PowerShell, you can use `npm.cmd` in place of `npm`. The first two commands run without model credentials. `verify:model` reads the project's `.env` and uses the configured service to generate and validate both full-water and full-battery branches. This command consumes model usage. It reports a failure if either branch falls back to built-in content.

Use Node.js 22 or later for hosting. Set `PORT`, `HOST`, and model settings through server environment variables; hosted services commonly use `HOST=0.0.0.0`. Start with `npm start`, or `node --env-file=.env server.mjs` when managing settings in `.env`. No frontend build step is required: the same service serves the page and API. Health checks use `/api/health`. Configure an accessible HTTPS URL through your hosting platform for access across networks. The current version has no built-in account authentication or per-user model usage limits; provide those through the deployment environment before exposing a public model-backed service.

[Game design](docs/DESIGN.md) · [Editable pen.dev design](design/one-sentence-world.pen) · [Copyright and sources](NOTICE.md)

## License and copyright

Copyright (c) 2026 Dong.

From version 0.5.0, original project materials are provided under PolyForm Noncommercial 1.0.0. It permits the noncommercial uses, modifications, and distribution described in its terms, including its specified organizational uses. Commercial purposes outside those permissions require Dong's separate written authorization. This includes selling the game, operating it as a commercial hosted service, or incorporating it into a commercial product. Retain the required copyright notice and license when sharing copies. [License](LICENSE)

This is a source-available project with noncommercial terms. The Open Source Definition requires permission for commercial fields of use. [Open Source Definition](https://opensource.org/osd)

Dong retains copyright in the original protectable project materials owned by Dong. The contribution policy requires a separate written copyright assignment before accepting outside code or design contributions. Rights in independently created additions or third-party materials follow their applicable ownership and agreements. [Contribution policy](CONTRIBUTING.md)

Earlier copies already distributed under MIT retain their original permissions. Current licensing terms apply to version 0.5.0 and later distributions. For commercial licensing, contact Dong through the repository owner.

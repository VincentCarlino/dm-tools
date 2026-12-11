# DM tools

A static site of tabletop tools, hosted on GitHub Pages. Pushing to `main` runs `.github/workflows/deploy.yml`, which publishes it, usually within a couple of minutes. The site has no build step and no package.json: each tool is a self-contained page that loads only fonts or libraries from public CDNs. The one exception is `discord-bridge/`, a Node program the DM runs on their own computer; it is not part of the site.

```
index.html               workspace: tools open side by side as resizable, reorderable panels (iframes)
soundboard/              Bardic soundboard
  index.html             the whole app (Web Audio API)
  audio/manifest.json    the song library, loaded on every page load
  audio/music/           music files
  audio/ambience/        ambience loop files
gachapon/index.html      Gachapon Counter (Lever Edition)
gm-screen/index.html     Storyteller GM screen
mind-meld/index.html     Mind Meld gem picker (DM controls at ?dm via the workspace; players see only the gem ring)
scripts/add-audio.mjs    adds a file to soundboard/audio/ and to the manifest
discord-bridge/          Node program on the DM's computer that plays the soundboard into a Discord voice channel
gate.js                  PIN gate included by every page (mind-meld/ only in its ?dm view)
.github/workflows/       deploy workflow (publishes to GitHub Pages)
.nojekyll                keeps GitHub Pages from running Jekyll
```

Links between pages must be relative (the site lives under `/dm-tools/`, not at the domain root).

## The workspace (root index.html)

The landing page starts blank with a dotted "+" button. Each tool opens once (no duplicates) as a panel holding an iframe of the tool's page; panels drag by their title bar to reorder and resize from the bottom-right corner. The layout (which tools, order, sizes) is saved in localStorage under `dmtools.layout.v1`.

Panels are reordered with the CSS `order` property, never by moving DOM nodes: moving an iframe in the DOM reloads it, which would stop the soundboard's music. Keep it that way.

## PIN gate

Every page loads `gate.js` at the top of `<head>` (`../gate.js` from a tool folder). The exception is `mind-meld/`, which players open: it loads the gate only for its `?dm` view. The screen stays completely blank; typing digits shows one pip per digit, a correct PIN reloads the page unlocked, and a wrong one shakes and clears. The PIN is hard coded in `gate.js` (`var PIN`), under a comment that shames whoever went looking for it. Keep that comment. A correct entry is remembered in localStorage (`dmtools.auth`, holding the PIN) and shared by every page, so the workspace and its tool panels unlock together. Changing the PIN locks everyone out until they enter the new one.

On localhost the gate is off for testing (serve on another loopback address such as 127.0.0.2 to see it).

This only keeps players from casually opening the DM tools. The repository is public, so anyone who reads `gate.js` has the PIN.

## Adding a new tool

Put it in its own folder as `index.html` with relative asset paths, add `<script src="../gate.js"></script>` right after `<meta charset>`, then add an entry to the `TOOLS` array in the root `index.html` (`id`, `name`, `src`, accent colour `h`, default width `w` and height `ht`, one-line `desc`). Each tool page must also work on its own, since the "open in its own tab" button links straight to it.

## The soundboard (soundboard/)

Layout: a compact player bar is pinned to the top (visualizer, now playing, transport, a Transition popover, master volume, Discord), and everything else sits in tabs so only one section is on screen: Locations, Music (songs and playlists), Ambience, Effects (room, EQ and levels) and Library. The open tab is remembered in localStorage (`dmtools.soundboard.tab`). Element ids are what the script relies on; keep them when moving markup between tabs.

There are no built-in songs. Songs reach the soundboard three ways, and all three play the same:

- **Saved in the browser (the normal way).** "Your library" at the bottom of the page takes dropped or chosen files and stores them in IndexedDB (`dmtools-soundboard`, store `files`). They stay on that computer and are never uploaded. Use this for anything that isn't licensed for redistribution.
- **Links.** An https URL (or `http://localhost`) to an audio file, kept in localStorage. The host must send CORS headers, because Web Audio can't process cross-origin audio without them.
- **The repo's `audio/manifest.json`.** Only for audio the owner may redistribute, since the repo is public (see Licensing). Use `scripts/add-audio.mjs` as below.

Songs stream through `<audio>` elements into the Web Audio graph (EQ, reverb, muffle), because decoding minutes-long songs into buffers uses hundreds of MB. A single song loops. Ambiences are still decoded buffers that loop seamlessly, and the built-in ambiences and transition sounds are synthesized in the browser.

**Playlists** play songs in order (or shuffled) and start over at the end. The next song starts early enough that a crossfade finishes as the current song ends.

**Locations** save the current song or playlist, effects preset and values, EQ, active ambiences with their volumes, and the transition sound, and bring all of it back in one tap.

Locations, playlists, links and renamed song names live in localStorage under `dmtools.soundboard.v2`. Export and Import move them between computers as JSON. Saved files get ids made from the file name and size (`f-<slug>-<bytes>`), so re-adding the same files on another computer reconnects the imported setups.

## Discord bridge (discord-bridge/)

The soundboard's **Connect to Discord** button talks to `discord-bridge/bridge.mjs`, which runs on the DM's computer (`npm start`; setup in `discord-bridge/README.md`). A static page can't join Discord voice and must never hold a bot token, so the bridge does both.

- The bridge logs in as the DM's own bot (token in `discord-bridge/.env`, gitignored; never commit it) with only the `Guilds` and `GuildVoiceStates` intents, and serves a WebSocket on `127.0.0.1:6789` (`PORT` in `.env`). It accepts only `https://vincentcarlino.github.io` and localhost origins (`ALLOWED_ORIGINS` adds more).
- Messages from the page: `list`, `join {guildId, channelId}`, `leave`, `claim` (resume streaming after a page reload). From the bridge: `status {bot, connected, invite, dry}`, `channels {guilds}`, `joining`, `changed`, `error {message}`.
- Audio: an AudioWorklet in the soundboard taps the mix after the compressor and sends 48 kHz 16-bit stereo PCM (binary frames, 40 ms each; the AudioContext is created at 48 kHz, with a linear resampler as fallback). The bridge keeps a small jitter buffer (at most about 400 ms), feeds Discord one 20 ms frame at a time, and fills gaps with silence. `@discordjs/voice` does the Opus encoding (opusscript) and encryption, including Discord's DAVE end-to-end encryption.
- While connected, the soundboard mutes its own speakers (`M.local`) unless **Also play on this computer** is ticked, so a DM in the channel doesn't hear it twice.
- The workspace iframe allows `local-network-access`, which Chrome needs before a page may reach a program on the same computer.
- `npm run dry-run` needs no Discord: it offers a fake channel and records what arrives to `dry-run.wav`. Use it to test the soundboard side. `npm run check` reports the voice libraries found.
- Needs Node 22.12 or newer (required by `@discordjs/voice` 0.19).

## Adding audio to the repo library

Only for audio the owner has the right to redistribute (see Licensing). When the owner attaches such files and asks to add them to the repo, for each file:

1. Decide whether it is `music` or `ambience` (ask only if it's genuinely unclear).
2. Run the script from the repo root, filling in what you know:
   ```
   node scripts/add-audio.mjs music "/path/to/file.mp3" --name "Five Armies" --tag Combat --color "#ff6a55" --desc "One short line" --credit "Kevin MacLeod (incompetech.com), CC BY 4.0"
   node scripts/add-audio.mjs ambience "/path/to/rain.mp3" --name "Heavy rain" --volume 0.6
   ```
3. Commit (`Add <name> to soundboard`) and push to `main`.

If the license is unclear, don't commit it: tell the owner to add it in the soundboard's "Your library" instead.

Manifest fields:

- Music: `id`, `name`, `file`, plus optional `tag`, `desc`, `color`, `credit`.
- Ambience: `id`, `name`, `file`, plus optional `desc`, `volume` (0 to 1, default 0.7), `loop` ([start, end] in seconds), `credit`. Without `loop`, silence at both ends is trimmed before looping.
- `credit` is shown in the soundboard footer. Add it for anything licensed CC BY.
- `"placeholders": false` hides the synthesized ambiences.

Prefer MP3 for the widest browser support. Keep files under 100 MB each (GitHub's per-file limit).

## Mind Meld (mind-meld/)

A gem picker for the Halberd of Mind Melding: the DM rolls, a ring of eight gems spins and lights three, the wielder and bonded ally each lock in one gem, and the DM presents the result.

- `mind-meld/?dm` is the DM view: the ring plus controls (Roll, Present, seat status, result text, player links). The workspace's `TOOLS` entry opens this URL, and only this view loads the PIN gate.
- `mind-meld/?r=<CODE>&s=1` (wielder) and `&s=2` (bonded ally) are the player links. Players see only the ring: no title or text. They tap a lit gem, then tap the padlock that appears in the centre to lock in; two pips in the centre fill as each seat locks in. A mismatch shakes the ring; a match makes that gem flare.
- `mind-meld/?r=<CODE>` is a watch-only ring, and the bare page is an idle ring.
- Keep the player view free of words. Text belongs in the DM panel.

Sync is peer to peer with PeerJS (WebRTC, using the free public PeerJS signalling server). The DM's page is the host: it opens a room `dmtools-meld-<CODE>` and keeps all state, including each pick, which it only sends out when the DM presents. A newer connection to a seat takes it over. The host remembers its room code and game in localStorage (`dmtools.meld.code`, `dmtools.meld.host2`), so a refresh reopens the same room and player links keep working; players reconnect on their own. The DM's page must stay open during play, in one tab only.

## Licensing

The repository and site are public, so anything committed is published. Only commit audio and text the owner has the right to redistribute (their own work, CC0, CC BY with credit, the SRD under CC BY 4.0, or a license that allows it). Flag Patreon or paid music, YouTube rips, and text copied from published books or D&D Beyond before committing it.

## Testing locally

`fetch()` needs a web server, so serve the repo rather than opening files directly:

```
python3 -m http.server 8000
```

then visit http://localhost:8000.

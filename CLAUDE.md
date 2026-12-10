# DM tools

A static site of tabletop tools, hosted on GitHub Pages. Pushing to `main` runs `.github/workflows/deploy.yml`, which publishes it, usually within a couple of minutes. There is no build step and no package.json: each tool is a self-contained page that loads only fonts or libraries from public CDNs.

```
index.html               workspace: tools open side by side as resizable, reorderable panels (iframes)
soundboard/              Bardic soundboard
  index.html             the whole app (Web Audio API)
  audio/manifest.json    the song library, loaded on every page load
  audio/music/           music files
  audio/ambience/        ambience loop files
gachapon/index.html      Gachapon Counter (Lever Edition)
gm-screen/index.html     Storyteller GM screen
scripts/add-audio.mjs    adds a file to soundboard/audio/ and to the manifest
gate.js                  password gate included by every page
.github/workflows/       deploy workflow (writes auth.js from the SITE_PASSWORD secret)
.nojekyll                keeps GitHub Pages from running Jekyll
```

Links between pages must be relative (the site lives under `/dm-tools/`, not at the domain root).

## The workspace (root index.html)

The landing page starts blank with a dotted "+" button. Each tool opens once (no duplicates) as a panel holding an iframe of the tool's page; panels drag by their title bar to reorder and resize from the bottom-right corner. The layout (which tools, order, sizes) is saved in localStorage under `dmtools.layout.v1`.

Panels are reordered with the CSS `order` property, never by moving DOM nodes: moving an iframe in the DOM reloads it, which would stop the soundboard's music. Keep it that way.

## Password gate

Every page loads `auth.js` then `gate.js` at the top of `<head>` (`../auth.js` and `../gate.js` from a tool folder). `auth.js` is never committed (it's in `.gitignore`): the deploy workflow writes it from the `SITE_PASSWORD` repository secret as a SHA-256 hash of `dm-tools:` + password, and the deploy fails if the secret is missing. A correct entry is remembered in localStorage (`dmtools.auth`) and shared by every page, so the workspace and its tool panels unlock together. Changing the secret and redeploying locks everyone out until they enter the new password.

On localhost with no `auth.js`, the gate is off for testing. On any other host with no `auth.js`, the site shows a locked notice instead of opening.

This only hides the site from casual visitors. The repository is public, so the pages and audio are readable on GitHub and the hash can be guessed offline. Never write the password itself into the repo.

## Adding a new tool

Put it in its own folder as `index.html` with relative asset paths, add the two gate script tags right after `<meta charset>`, then add an entry to the `TOOLS` array in the root `index.html` (`id`, `name`, `src`, accent colour `h`, default width `w` and height `ht`, one-line `desc`). Each tool page must also work on its own, since the "open in its own tab" button links straight to it.

## Adding audio to the soundboard

When the owner attaches audio files and asks to add them, for each file:

1. Decide whether it is `music` or `ambience` (ask only if it's genuinely unclear).
2. Run the script from the repo root, filling in what you know:
   ```
   node scripts/add-audio.mjs music "/path/to/file.mp3" --name "Five Armies" --tag Combat --color "#ff6a55" --desc "One short line" --bpm 120 --credit "Kevin MacLeod (incompetech.com), CC BY 4.0"
   node scripts/add-audio.mjs ambience "/path/to/rain.mp3" --name "Heavy rain" --volume 0.6
   ```
3. Commit (`Add <name> to soundboard`) and push to `main`.

Manifest fields:

- Music: `id`, `name`, `file`, plus optional `tag` (e.g. Exploration, Tavern, Combat, Dungeon), `desc`, `color`, `bpm` and `beats` (beats per bar, default 4), `loop` ([start, end] in seconds), `credit`.
- Ambience: `id`, `name`, `file`, plus optional `desc`, `volume` (0 to 1, default 0.7), `loop`, `credit`.
- `bpm` turns on "land on the next bar line" for that track. Bars are counted from the loop start, so it only lines up if the file starts on a downbeat.
- Without `loop`, silence at both ends is trimmed automatically before looping.
- `credit` is shown in the soundboard footer. Add it for anything licensed CC BY.
- Top-level `scenes` (optional): `{ "name": "Dragon's lair", "track": "<music id>", "amb": { "<ambience id>": 0.6 }, "eq": "<eq preset id>", "room": "<room preset id>", "fx": "<transition sound id>" }`. Built-in ids: tracks `road`, `tavern`, `combat`, `crypt`; ambiences `rain`, `thunder`, `wind`, `fire`, `night`, `stream`, `ocean`, `cave`; EQ presets `flat`, `shop`, `gramo`, `warm`, `bright`, `boom`; rooms `dry`, `same`, `next`, `hall`, `cave`, `shop`, `corr`, `far`; transition sounds `whoosh`, `drum`, `harp`, `swell`.
- `"placeholders": false` hides the synthesized placeholder tracks, ambiences and built-in scenes once the library has real files.

Prefer MP3 for the widest browser support. Keep files under 100 MB each (GitHub's per-file limit).

## Licensing

The repository and site are public, so anything committed is published. Only commit audio and text the owner has the right to redistribute (their own work, CC0, CC BY with credit, the SRD under CC BY 4.0, or a license that allows it). Flag Patreon or paid music, YouTube rips, and text copied from published books or D&D Beyond before committing it.

## Testing locally

`fetch()` needs a web server, so serve the repo rather than opening files directly:

```
python3 -m http.server 8000
```

then visit http://localhost:8000.

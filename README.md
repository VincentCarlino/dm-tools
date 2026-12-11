# DM tools

Static web tools for running tabletop games, hosted on GitHub Pages. No build step.

- `soundboard/`: Bardic soundboard (music, transitions, ambiences, scenes, effects, EQ)
- `gachapon/`: Gachapon Counter, a capsule machine of magic items
- `gm-screen/`: Storyteller GM screen
- `mind-meld/`: Mind Meld, a player-facing gem picker for the Halberd of Mind Melding (own route, no PIN)

## PIN

Every page except `mind-meld/` is behind a PIN gate (blank screen, type the PIN). The PIN is set in `gate.js`. Deploys run from `.github/workflows/deploy.yml`; set Settings > Pages > Source to **GitHub Actions** once.

See `CLAUDE.md` for how to add songs to the soundboard.

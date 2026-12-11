# Discord bridge for the soundboard

A small program that runs on the DM's computer. When the soundboard's **Connect to Discord** button is pressed, it lists the voice channels your bot can see, joins the one you pick, and plays the soundboard into it: music, playlists, effects, ambience and transition sounds, exactly as mixed.

It only listens on your own computer (`127.0.0.1`), and only accepts the soundboard's site or pages on localhost.

## One-time setup

1. **Install Node.js 22.12 or newer** from https://nodejs.org (the LTS version is fine).
2. **Create the bot.** At https://discord.com/developers/applications, click **New Application** and name it (this is the name players see in voice). Open **Bot**, click **Reset Token**, and copy the token. No privileged intents are needed.
3. **Invite it to your server.** Open **OAuth2** > **URL Generator**, tick the scope **bot** and the permissions **View Channels**, **Connect** and **Speak**, then open the generated link and pick your server. (After the first start, the bridge also prints an invite link if the bot isn't in a server yet.)
4. **Get the code** if you don't have it: `git clone https://github.com/VincentCarlino/dm-tools`.
5. **Install and add the token.** In a terminal:
   ```
   cd dm-tools/discord-bridge
   npm install
   ```
   Copy `.env.example` to `.env` in the same folder and paste the token after `DISCORD_TOKEN=`. Keep `.env` private: it's ignored by git, and anyone with the token controls your bot.

## Each session

1. In `dm-tools/discord-bridge`, run `npm start` and leave that window open.
2. Open the soundboard (in the DM tools workspace or on its own), click **Connect to Discord**, and pick a voice channel.
3. Play as usual. While connected, the soundboard goes quiet on your computer so you don't hear it twice; tick **Also play on this computer** if you're not in the voice channel yourself.
4. **Leave voice** in the soundboard, or Ctrl+C in the terminal, when you're done.

## Troubleshooting

- **"The Discord bridge isn't running"**: start it with `npm start`. If you changed `PORT` in `.env`, enter the same port in the soundboard's help box.
- **Chrome asks to "access other apps and services on this device" or "devices on your local network"**: allow it. That prompt is how Chrome guards connections from a website to your own computer.
- **Safari** blocks websites from connecting to programs on your computer. Use Chrome, Edge or Firefox for the soundboard.
- **A channel is greyed out**: the bot lacks the Connect or Speak permission there, or the channel is full.
- **Test without Discord**: `npm run dry-run` offers a fake channel and records what the soundboard sends to `dry-run.wav`.
- **Check the voice libraries**: `npm run check` prints which audio and encryption libraries were found.

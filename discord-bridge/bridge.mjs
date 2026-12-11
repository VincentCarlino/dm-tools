#!/usr/bin/env node
/* dm-tools Discord bridge.
   Runs on the DM's computer. The soundboard page connects to it over a local WebSocket, lists the
   bot's voice channels, and streams its final mix as 48 kHz 16-bit stereo PCM. The bridge plays that
   into the chosen channel as a Discord bot.

   npm start             normal use (needs DISCORD_TOKEN in .env)
   npm run dry-run       no Discord: offers a fake channel and records what it receives to dry-run.wav */
import { PassThrough } from 'node:stream';
import { createWriteStream } from 'node:fs';
import { WebSocketServer } from 'ws';
import { Client, GatewayIntentBits, ChannelType, PermissionFlagsBits, Events } from 'discord.js';
import {
  joinVoiceChannel, createAudioPlayer, createAudioResource, entersState,
  StreamType, NoSubscriberBehavior, VoiceConnectionStatus,
} from '@discordjs/voice';

const DRY = process.argv.includes('--dry-run');
const TOKEN = (process.env.DISCORD_TOKEN || '').trim();
const PORT = Number(process.env.PORT) || 6789;
const ORIGINS = (process.env.ALLOWED_ORIGINS || 'https://vincentcarlino.github.io')
  .split(',').map(s => s.trim().replace(/\/$/, '')).filter(Boolean);
const isLocal = o => /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(o || '');
const PERMS = PermissionFlagsBits.ViewChannel | PermissionFlagsBits.Connect | PermissionFlagsBits.Speak;

/* ---------- audio: a small jitter buffer, paced at one 20 ms frame per tick ---------- */
const FRAME = 3840;                       // 20 ms of 48 kHz stereo s16le
const SILENCE = Buffer.alloc(FRAME);
const MAX_QUEUE = FRAME * 20;             // keep at most ~400 ms queued, so delay can't build up
let queue = [], qBytes = 0, out = null, clock = 0;

function feed(b) {
  queue.push(b); qBytes += b.length;
  while (qBytes > MAX_QUEUE && queue.length) qBytes -= queue.shift().length;
}
let primed = false;
function takeFrame() {
  // On an underrun send silence rather than stall Discord, then wait for 60 ms of audio before resuming.
  if (qBytes < FRAME) { primed = false; return SILENCE; }
  if (!primed) { if (qBytes < FRAME * 3) return SILENCE; primed = true; }
  const f = Buffer.allocUnsafe(FRAME); let o = 0;
  while (o < FRAME) {
    const b = queue[0], n = Math.min(b.length, FRAME - o);
    b.copy(f, o, 0, n); o += n; qBytes -= n;
    if (n === b.length) queue.shift(); else queue[0] = b.subarray(n);
  }
  return f;
}
setInterval(() => {
  if (!out) return;
  const now = performance.now();
  if (now - clock > 200) clock = now - 20;
  while (clock <= now) {
    if (DRY || out.readableLength < FRAME * 8) out.write(takeFrame());
    clock += 20;
  }
}, 10);

function dryFile() {
  const f = createWriteStream(new URL('./dry-run.wav', import.meta.url)), h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(0xffffffff, 4); h.write('WAVE', 8); h.write('fmt ', 12);
  h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(2, 22); h.writeUInt32LE(48000, 24);
  h.writeUInt32LE(192000, 28); h.writeUInt16LE(4, 32); h.writeUInt16LE(16, 34); h.write('data', 36);
  h.writeUInt32LE(0xffffffff, 40); f.write(h);
  return f;
}

/* ---------- Discord ---------- */
let client = null, player = null, conn = null, current = null;
const bot = { name: DRY ? 'Dry run' : null, ready: DRY, error: null };

function startOut() {
  stopOut();
  queue = []; qBytes = 0; primed = false; clock = performance.now();
  out = new PassThrough();
  if (DRY) out.pipe(dryFile());
  else player.play(createAudioResource(out, { inputType: StreamType.Raw }));
}
function stopOut() {
  if (out) { out.end(); out = null; }
  if (player) player.stop(true);
}

function channels() {
  if (DRY) return [{ id: 'dry', name: 'Dry run (no Discord)', channels: [{ id: 'dry-1', name: 'Test channel', members: [], canJoin: true }] }];
  return [...client.guilds.cache.values()].sort((a, b) => a.name.localeCompare(b.name)).map(g => ({
    id: g.id, name: g.name,
    channels: [...g.channels.cache.values()]
      .filter(c => c.type === ChannelType.GuildVoice && c.viewable)
      .sort((a, b) => a.rawPosition - b.rawPosition)
      .map(c => ({
        id: c.id, name: c.name,
        members: [...c.members.values()].filter(m => m.id !== client.user.id).map(m => m.displayName).slice(0, 25),
        canJoin: c.joinable && !!c.permissionsFor(g.members.me)?.has(PermissionFlagsBits.Speak),
      })),
  }));
}

async function join(guildId, channelId) {
  if (DRY) {
    startOut();
    current = { guildId, channelId, guild: 'Dry run', channel: 'Test channel' };
    console.log('Dry run: recording what the soundboard sends to dry-run.wav');
    return;
  }
  const g = client.guilds.cache.get(guildId), c = g?.channels.cache.get(channelId);
  if (!c || c.type !== ChannelType.GuildVoice) throw new Error('That voice channel no longer exists.');
  if (!c.joinable) throw new Error(`The bot can't join ${c.name}: it needs the Connect permission there, or the channel is full.`);
  if (!c.permissionsFor(g.members.me)?.has(PermissionFlagsBits.Speak)) throw new Error(`The bot needs the Speak permission in ${c.name}.`);
  leave(false);
  const vc = joinVoiceChannel({ guildId, channelId, adapterCreator: g.voiceAdapterCreator, selfDeaf: true });
  conn = vc;
  vc.on('stateChange', (_, s) => {
    if (s.status === VoiceConnectionStatus.Disconnected) {
      // Moved between channels or a network blip: give it a moment to recover before giving up.
      Promise.race([
        entersState(vc, VoiceConnectionStatus.Signalling, 5000),
        entersState(vc, VoiceConnectionStatus.Connecting, 5000),
      ]).catch(() => { if (conn === vc) vc.destroy(); });
    }
    if (s.status === VoiceConnectionStatus.Destroyed && conn === vc) {
      conn = null; current = null; stopOut(); broadcast(status());
      console.log('Left the voice channel.');
    }
  });
  try { await entersState(vc, VoiceConnectionStatus.Ready, 20000); }
  catch (e) { if (conn === vc) { conn = null; vc.destroy(); } throw new Error(`Couldn't connect to ${c.name}. Try again in a moment.`); }
  startOut();
  vc.subscribe(player);
  current = { guildId, channelId, guild: g.name, channel: c.name };
  console.log(`Playing into ${c.name} (${g.name}).`);
}
function leave(notify = true) {
  if (conn) { const c = conn; conn = null; c.destroy(); }
  if (current) console.log('Left the voice channel.');
  current = null; stopOut();
  if (notify) broadcast(status());
}

/* ---------- the local socket the soundboard talks to ---------- */
const sockets = new Set();
let active = null;                       // the one soundboard page whose audio is played
const status = () => ({
  t: 'status', bot, dry: DRY, connected: current,
  invite: client?.user ? `https://discord.com/oauth2/authorize?client_id=${client.user.id}&scope=bot&permissions=${PERMS}` : null,
});
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)); };
const broadcast = m => { for (const ws of sockets) send(ws, m); };

const wss = new WebSocketServer({
  host: '127.0.0.1', port: PORT, maxPayload: 1 << 20,
  verifyClient: ({ origin }) => {
    const ok = ORIGINS.includes(origin) || isLocal(origin);
    if (!ok) console.warn(`Refused a connection from ${origin || 'an unknown page'}.`);
    return ok;
  },
});
wss.on('error', e => {
  if (e.code === 'EADDRINUSE') console.error(`Port ${PORT} is already in use. Is the bridge already running in another window?`);
  else console.error(e);
  process.exit(1);
});
wss.on('listening', () => console.log(`Bridge listening on ws://127.0.0.1:${PORT}${DRY ? ' (dry run, no Discord)' : ''}.`));
wss.on('connection', ws => {
  sockets.add(ws);
  send(ws, status());
  ws.on('message', async (data, isBinary) => {
    if (isBinary) { if (ws === active && out) feed(Buffer.isBuffer(data) ? data : Buffer.from(data)); return; }
    let m; try { m = JSON.parse(String(data)); } catch { return; }
    try {
      if (m.t === 'list') {
        if (!bot.ready) return send(ws, { t: 'error', message: bot.error || 'The bridge is still logging in to Discord.' });
        send(ws, { t: 'channels', guilds: channels() });
      } else if (m.t === 'join') {
        active = ws; send(ws, { t: 'joining' });
        await join(String(m.guildId), String(m.channelId));
        broadcast(status());
      } else if (m.t === 'claim') {
        if (current) active = ws;
      } else if (m.t === 'leave') {
        leave();
      }
    } catch (e) { send(ws, { t: 'error', message: e.message }); }
  });
  ws.on('close', () => { sockets.delete(ws); if (active === ws) active = null; });
});

/* ---------- start ---------- */
if (!DRY) {
  if (!TOKEN) {
    console.error('No bot token. Copy .env.example to .env in this folder and paste your token after DISCORD_TOKEN=.');
    process.exit(1);
  }
  client = new Client({ intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildVoiceStates] });
  player = createAudioPlayer({ behaviors: { noSubscriber: NoSubscriberBehavior.Play } });
  player.on('error', e => { console.error('Audio error:', e.message); if (current) startOut(); });
  client.once(Events.ClientReady, c => {
    bot.name = c.user.username; bot.ready = true; bot.error = null;
    const n = c.guilds.cache.size;
    console.log(`Logged in as ${c.user.tag}, in ${n} server${n === 1 ? '' : 's'}.`);
    if (!n) console.log(`Invite the bot to your server: ${status().invite}`);
    console.log('Open the soundboard and click Connect to Discord. Leave this window open while you play.');
    broadcast(status());
  });
  const changed = () => broadcast({ t: 'changed' });
  for (const ev of [Events.VoiceStateUpdate, Events.ChannelCreate, Events.ChannelDelete, Events.ChannelUpdate, Events.GuildCreate, Events.GuildDelete]) client.on(ev, changed);
  client.login(TOKEN).catch(e => {
    bot.error = /token/i.test(e.message) ? 'Discord rejected the bot token. Check DISCORD_TOKEN in the bridge\'s .env file.' : `Couldn't log in to Discord: ${e.message}`;
    console.error(bot.error);
    broadcast(status());
  });
}

const quit = () => { leave(false); client?.destroy(); process.exit(0); };
process.on('SIGINT', quit);
process.on('SIGTERM', quit);

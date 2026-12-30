import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { musicPlaylistModule, scanMusicFiles } from './music-manifest.mjs';
import { createArena } from './arena.mjs';
import { PREGAME_MS } from '../games/castlestrike/skirmish/pregame.js';
const published = process.argv.includes('--site');
const root = path.resolve(published ? 'dist/site' : '.');
const host = published ? process.env.HOST || '127.0.0.1' : '127.0.0.1';
const page = path.join(root, 'games/castlestrike/skirmish/index.html');
// The bundle's name changes with the game's code, and with nothing else.
const build = (await readFile(page, 'utf8').catch(() => '')).match(/\bwar[\w-]*\.js\b/)?.[0] || '';
const arena = createArena({pregame:PREGAME_MS, build});
const port = Number(process.env.PORT || 4173);
const musicDirectory = path.join(root, 'assets', 'audio', 'music');
const mime = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ogg': 'audio/ogg', '.m4a': 'audio/mp4', '.aac': 'audio/aac', '.flac': 'audio/flac', '.opus': 'audio/ogg', '.webm': 'audio/webm', '.json': 'application/json', '.woff2': 'font/woff2', '.ttf': 'font/ttf' };
mime['.webp']='image/webp';
// The published files never change while the server runs, so compress and tag
// each of them once. Players on slow connections wait for a quarter of the data.
const squeeze = promisify(gzip), packed = new Map();
const TEXT = new Set(['.html','.js','.css','.svg','.json','.ttf']);
async function pack(file, data) {
  if (!packed.has(file)) packed.set(file, {
    tag:'"' + createHash('sha256').update(data).digest('base64url').slice(0, 22) + '"',
    zipped:TEXT.has(path.extname(file).toLowerCase()) ? await squeeze(data, {level:9}) : null,
  });
  return packed.get(file);
}
// Built names such as war-OFJLX5CD.js change with their content.
const HASHED = /-[A-Z0-9]{8}\.\w+$/;
export const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    if (url.pathname === '/api/arena' || url.pathname === '/api/arena/admin') return await arena(req, res);
    if (url.pathname === '/admin' && process.env.ARENA_ADMIN_TOKEN) {
      const page = await readFile(new URL('./admin.html', import.meta.url));
      res.writeHead(200, {'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store', 'X-Frame-Options':'DENY', 'Referrer-Policy':'no-referrer'});
      res.end(page); return;
    }
    if (!['GET','HEAD'].includes(req.method)) { res.writeHead(405).end(); return; }
    let file = path.resolve(root, '.' + decodeURIComponent(url.pathname));
    if ((file !== root && !file.startsWith(root + path.sep)) ||
        path.relative(root,file).split(path.sep).some(segment => segment.startsWith('.'))) {
      res.writeHead(403).end(); return;
    }
    let data;
    if (!published && file === path.join(musicDirectory, 'playlist.js')) {
      // Refresh from the folder on each page load, even while this server is running.
      data = Buffer.from(musicPlaylistModule(await scanMusicFiles(musicDirectory)));
    } else {
      if ((await stat(file)).isDirectory()) file = path.join(file, 'index.html');
      data = await readFile(file);
      if (file === page) {
        data = Buffer.from(data.toString().replace('<html lang="en"','<html lang="en" data-arena data-build="'+build+'"'));
      }
    }
    const headers = { 'Content-Type': mime[path.extname(file).toLowerCase()] || 'application/octet-stream', 'Cache-Control': 'no-cache', 'Accept-Ranges': 'bytes' };
    if (published) {
      const {tag, zipped} = await pack(file, data);
      headers.ETag = tag;
      if (HASHED.test(file)) headers['Cache-Control'] = 'public, max-age=31536000, immutable';
      if (zipped) headers.Vary = 'Accept-Encoding';
      if (req.headers['if-none-match']?.split(/,\s*/).some(v => v.replace(/^W\//, '') === tag)) {
        res.writeHead(304, headers).end(); return;
      }
      if (zipped && !req.headers.range && /\bgzip\b/.test(req.headers['accept-encoding'] || '')) {
        data = zipped;
        headers['Content-Encoding'] = 'gzip';
      }
    }
    // Native music playback needs a known length and byte ranges to report its
    // duration, seek, and advance through the playlist reliably.
    if (req.headers.range) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range);
      let start = 0, end = data.length - 1;
      if (match && (match[1] || match[2])) {
        start = match[1] ? Number(match[1]) : Math.max(0, data.length - Number(match[2]));
        end = match[1] && match[2] ? Math.min(Number(match[2]), end) : end;
      }
      if (!match || !(match[1] || match[2]) || start >= data.length || start > end || !Number.isSafeInteger(start) || !Number.isSafeInteger(end)) {
        res.writeHead(416, { ...headers, 'Content-Range': `bytes */${data.length}`, 'Content-Length': 0 }).end(); return;
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${data.length}`, 'Content-Length': end - start + 1 });
      res.end(req.method === 'HEAD' ? undefined : data.subarray(start, end + 1));
    } else {
      res.writeHead(200, { ...headers, 'Content-Length': data.length });
      res.end(req.method === 'HEAD' ? undefined : data);
    }
  } catch { res.writeHead(404).end('Not found'); }
}).listen(port, host, function () {
  console.log(`Castle Strike  http://${host}:${this.address().port}/games/castlestrike/skirmish/`);
});
server.once('close', arena.close);
// Hosts stop the old server before an update starts the new one. Save the
// battles in progress so they continue there.
for (const signal of ['SIGINT','SIGTERM']) process.once(signal, () => {
  let code = 0;
  try { arena.suspend(); }
  catch (error) {
    code = 1;
    console.error('Could not save Castle Strike battles', error);
  }
  process.exit(code);
});

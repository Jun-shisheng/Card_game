import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const production = process.argv.includes('--dist');
const root = new URL(production ? '../dist/' : '../web/', import.meta.url);
const assets = new Set(production ? ['index.html', 'players.html', 'characters.html'] : ['index.html', 'engine.js', 'art.js', 'tarot-art.js', 'night-sky.js', 'effects.js', 'vendor/cannon-es.js', 'dice-table.js', 'table-arrival.js', 'preview-match.js', 'preview-desk.js', 'preview-desk.css', 'cards.css', 'turns.css', 'character-turns.css', 'characters.css', 'style.css', 'table.js']);
const types = { html:'text/html', css:'text/css', js:'application/javascript' };
assets.add('puzzle.html');
if (!production) {
  assets.add('astral-strikes.js');
  assets.add('puzzle.js');
  assets.add('puzzle.css');
}
const port = Number(process.env.PORT || 5173);
createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://127.0.0.1');
    const name = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
    if (!assets.has(name)) { res.writeHead(404).end(); return; }
    const contents = await readFile(new URL(name, root));
    const type = types[name.split('.').pop()];
    res.writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control':'no-store' });
    res.end(req.method === 'HEAD' ? undefined : contents);
  } catch {
    res.writeHead(500).end('Unable to read the game. For a release preview, run npm run build first.');
  }
}).listen(port, '127.0.0.1', () => console.log('http://127.0.0.1:' + port + '/#compare'));

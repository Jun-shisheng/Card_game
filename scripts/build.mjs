import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';

const base = new URL('../web/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
const read = async (name) => (await readFile(new URL(name, base), 'utf8')).replace(/^\uFEFF/, '');
async function standalone(name) {
  let html=await read(name);
  for (const link of html.matchAll(/<link rel="stylesheet" href="([\w-]+\.css)">/g)) {
    const style = await read(link[1]);
    html = html.replace(link[0], () => '<style>' + style + '</style>');
  }
  for (const script of html.matchAll(/<script src="((?:vendor\/)?[\w-]+\.js)"><\/script>/g)) {
    const js = await read(script[1]);
    html = html.replace(script[0], () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
  }
  return html;
}
const [html,puzzle]=await Promise.all([standalone('index.html'),standalone('puzzle.html')]);
await mkdir(output, { recursive: true });
const temp = new URL('index-' + process.pid + '.tmp', output);
await writeFile(temp, html);
await rename(temp, new URL('index.html', output));
const compare = html.replace('<body>', '<body data-entry="compare">');
await writeFile(new URL('players.html', output), compare);
await writeFile(new URL('characters.html', output), html.replace('<body>', '<body data-entry="characters">'));
await writeFile(new URL('puzzle.html',output),puzzle);
console.log('Built dist/index.html, dist/players.html, dist/characters.html and dist/puzzle.html');

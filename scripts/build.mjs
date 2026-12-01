import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';

const base = new URL('../web/', import.meta.url);
const output = new URL('../dist/', import.meta.url);
const read = async (name) => (await readFile(new URL(name, base), 'utf8')).replace(/^\uFEFF/, '');
let html = await read('index.html');
const style = await read('style.css');
html = html.replace('<link rel="stylesheet" href="style.css">', () => '<style>' + style + '</style>');
for (const script of html.matchAll(/<script src="((?:vendor\/)?[\w-]+\.js)"><\/script>/g)) {
  const js = await read(script[1]);
  html = html.replace(script[0], () => '<script>' + js.replace(/<\/script/gi, '<\\/script') + '</script>');
}
await mkdir(output, { recursive: true });
const temp = new URL('index-' + process.pid + '.tmp', output);
await writeFile(temp, html);
await rename(temp, new URL('index.html', output));
console.log('Built dist/index.html (' + Buffer.byteLength(html) + ' bytes)');

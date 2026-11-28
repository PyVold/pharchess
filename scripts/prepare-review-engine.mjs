import {copyFileSync, mkdirSync, readFileSync, writeFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {dirname, join} from 'node:path';
import {gzipSync} from 'node:zlib';

const require = createRequire(import.meta.url);
const bin = join(dirname(require.resolve('stockfish/package.json')), 'bin');
const output = new URL('../public/engines/full-19.0.1/', import.meta.url);
const engine = 'stockfish-19-single';
const compressed = gzipSync(readFileSync(join(bin, engine + '.wasm')), {level: 1});
const partSize = 20 * 1024 * 1024;
const parts = [];
mkdirSync(output, {recursive: true});
for (let offset = 0; offset < compressed.length; offset += partSize) {
  const name = 'engine-' + parts.length + '.bin';
  writeFileSync(new URL(name, output), compressed.subarray(offset, offset + partSize));
  parts.push(name);
}
copyFileSync(join(bin, engine + '.js'), new URL(engine + '.js', output));
writeFileSync(new URL('parts.js', output), 'const stockfishParts = ' + JSON.stringify(parts) + ';\n');

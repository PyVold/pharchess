import {createHash} from 'node:crypto';
import {readdirSync,readFileSync,writeFileSync} from 'node:fs';
const hash=createHash('sha256');
function scan(dir){for(const entry of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const p=dir+'/'+entry.name;if(p==='lib/build-version.ts'||p==='public/app-version.json'||p==='public/sw.js')continue;if(entry.isDirectory())scan(p);else hash.update(p).update(readFileSync(p));}}
for(const dir of ['app','components','lib','public','worker'])scan(dir);
hash.update(readFileSync('package.json'));hash.update(readFileSync('public/sw.js','utf8').replace(/^\/\/ Release:.*\n/m,''));
const version=hash.digest('hex').slice(0,16);
writeFileSync('lib/build-version.ts',`export const BUILD_VERSION=${JSON.stringify(version)};\n`);
writeFileSync('public/app-version.json',JSON.stringify({version}));
writeFileSync('public/sw.js',`// Release:${version}\n`+readFileSync('public/sw.js','utf8').replace(/^\/\/ Release:.*\n/m,''));
console.log('Application release:',version);

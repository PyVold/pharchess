import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const names=['PHARAOH_KEYSTORE_FILE','PHARAOH_KEYSTORE_PASSWORD','PHARAOH_KEY_ALIAS','PHARAOH_KEY_PASSWORD'];
for(const key of names)if(!process.env[key])throw Error('Set '+key+' in the build environment.');
if(!fs.existsSync(process.env.PHARAOH_KEYSTORE_FILE))throw Error('Signing keystore file is missing.');
function run(command,args,cwd=root){const r=spawnSync(command,args,{cwd,stdio:'inherit',shell:process.platform==='win32'});if(r.error)throw r.error;if(r.status!==0)process.exit(r.status||1)}
run(process.platform==='win32'?'gradlew.bat':'./gradlew',['--no-daemon',':app:bundleRelease'],path.join(root,'android'));
console.log('Signed Android bundle: mobile/android/app/build/outputs/bundle/release/app-release.aab');

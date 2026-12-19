import fs from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';
import assert from 'node:assert/strict';
function load(file,scope={}){const exports={};const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;vm.runInNewContext(code,{exports,setTimeout,clearTimeout,...scope});return exports}
const sounds=load('lib/chess-sounds.ts');
const {MoveAudio,soundForMove,soundForGameEnd}=load('lib/move-audio.ts',{require:()=>sounds});
let enabled=true,visible=true,created=0,starts=0,resumes=0,closed=0;
function context(){created++;return {state:'suspended',currentTime:0,sampleRate:48000,destination:{},createBuffer(channels,length){const pcm=new Float32Array(length);return {getChannelData:()=>pcm}},createBufferSource(){return {connect(){},disconnect(){},start(){starts++;this.onended?.()}}},async resume(){resumes++;this.state='running'},async close(){closed++;this.state='closed'},createOscillator(){return {frequency:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){},start(){starts++},stop(){this.onended?.()}}},createGain(){return {gain:{setValueAtTime(){},exponentialRampToValueAtTime(){}},connect(){},disconnect(){}}}}}
let ctx;
const player=new MoveAudio(()=>enabled,()=>visible,()=>ctx=context());
await player.play('move');assert.equal(created,0,'network move must not create audio before a gesture');
player.unlock();await player.play('select');await player.play('move');assert(starts>0,'first interaction enables playback');
let before=starts;enabled=false;player.unlock();await player.play('capture');assert.equal(starts,before,'mute suppresses sounds');
enabled=true;visible=false;await player.play('check');assert.equal(starts,before,'hidden pages do not queue sounds');
visible=true;ctx.state='interrupted';await player.play('capture');assert(starts>before);assert(resumes>=2,'interrupted iOS context resumes');
before=starts;ctx.state='suspended';ctx.resume=()=>Promise.reject(Error('blocked'));await player.play('move');assert.equal(starts,before,'a blocked context does not break gameplay');
player.dispose();assert.equal(closed,1);player.unlock();await player.play('check');assert.equal(created,2,'closed audio can be recreated');
let release;ctx.state='suspended';ctx.resume=()=>new Promise(resolve=>{release=()=>{ctx.state='running';resolve()}});before=starts;const pending=player.play('move');enabled=false;release();await pending;assert.equal(starts,before,'muting during resume suppresses pending sounds');enabled=true;
ctx.state='suspended';ctx.resume=()=>new Promise(()=>{});before=starts;await player.play('move');assert.equal(starts,before,'stale sounds expire instead of accumulating');
player.dispose();
assert.equal(soundForMove({check:false,last:null}),'move');assert.equal(soundForMove({check:false,last:{captured:'p'}}),'capture');assert.equal(soundForMove({check:true,last:{captured:'p'}}),'check');
const {defaults,normalizePreferences,boardThemes,boardPalette,readPreferences}=load('lib/preferences.ts',{localStorage:{getItem(){throw Error('unavailable')}}});
assert.equal(defaults.sound,true);assert.equal(readPreferences().sound,true);
assert.equal(normalizePreferences({sound:false}).sound,true,'migrate old automatic mute');
assert.equal(normalizePreferences({sound:false,soundChoiceVersion:1}).sound,false,'preserve explicit mute after migration');
assert.equal(normalizePreferences({theme:'unknown',sound:'false',hints:'no'}).theme,'royal');assert.equal(normalizePreferences(null).sound,true);
assert.equal(new Set(boardThemes.map(t=>t.id)).size,boardThemes.length);
assert.equal(boardPalette('pharaoh-gold').label,'ذهبي فرعوني');
for(const theme of boardThemes){assert.equal(normalizePreferences({theme:theme.id}).theme,theme.id);assert.equal(boardPalette(theme.id).light,theme.light);assert.match(theme.light,/^#[a-f0-9]{6}$/i);assert.match(theme.dark,/^#[a-f0-9]{6}$/i);assert.notEqual(theme.light,theme.dark)}
console.log('PASS: gesture unlock, default sound, explicit mute migration, interrupted audio recovery, hidden-page suppression, stale audio expiry, safe cleanup and persistent board palettes.');

player.unlock();const cueStart=starts;const fingerprints=new Set();for(const kind of Object.keys(sounds.soundLabels)){for(const rate of [44100,48000]){const pcm=sounds.renderSound(kind,rate);assert(pcm.length<rate*2&&pcm.length>rate*.02);assert(pcm.every(Number.isFinite));assert(pcm.some(v=>v!==0));assert.equal(pcm[0],0);assert.equal(pcm.at(-1),0);let peak=0;for(const v of pcm)peak=Math.max(peak,Math.abs(v));assert(peak<=.88001);if(rate===48000)fingerprints.add(pcm.length+':'+Array.from(pcm.slice(0,400)).join(','))}await player.play(kind)}assert.equal(starts-cueStart,Object.keys(sounds.soundLabels).length,'every cue plays through the Web Audio buffer path');assert.equal(fingerprints.size,Object.keys(sounds.soundLabels).length,'all sound cues are distinct');assert.equal(soundForMove({check:false,history:['O-O']}),'castle');assert.equal(soundForMove({check:false,history:['bxa8=Q'],last:{captured:'r'}}),'promotion');assert.equal(soundForGameEnd('white-win-mate','w'),'win');assert.equal(soundForGameEnd('white-win-time','b'),'loss');assert.equal(soundForGameEnd('agreement','w'),'draw');assert.equal(soundForGameEnd('cancelled','w'),null);assert.equal(soundForGameEnd('black-win-resign',null),'end');
console.log('PASS: fourteen original percussion cues at 44.1/48 kHz, bounded peaks, silent boundaries, castling, promotion and game-end classification.');
for(const [san,cue] of [['e4','move'],['Nxe5','capture'],['B×c4','capture'],['exd6 e.p.','capture'],['Bxf7+','check'],['Qh4#','check'],['O-O-O','castle'],['b8=Q','promotion']]){
 assert.equal(soundForMove({check:false,history:[san]}),cue);
}
for(const kind of ['move','capture','check','castle']){
 const samples=sounds.renderSound(kind,48000);
 const peak=samples.reduce((n,x)=>Math.max(n,Math.abs(x)),0);
 assert(peak>.85&&peak<.89,'audible peak with headroom');
}

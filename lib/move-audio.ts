import {renderSound,type MoveSound} from './chess-sounds';
export type {MoveSound} from './chess-sounds';
export class MoveAudio{
 private context:AudioContext|null=null;
 private primed:AudioContext|null=null;
 private buffers=new Map<MoveSound,AudioBuffer>();
 constructor(private enabled:()=>boolean,private visible=()=>!document.hidden,private factory=()=>{const C=window.AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;if(!C)throw Error('Audio unavailable');return new C()}){}
 // Call synchronously inside a user gesture, including joining or touching a board.
 unlock(){if(!this.enabled())return;try{if(!this.context||this.context.state==='closed'){this.context=this.factory();this.buffers.clear()}if(this.context.state!=='running'){
   const ctx=this.context;
   void ctx.resume().catch(()=>{});
   // Start a silent frame inside the gesture, before asynchronous mobile resume resolves.
   if(this.primed!==ctx){
    const primer=ctx.createBufferSource();
    primer.buffer=ctx.createBuffer(1,1,ctx.sampleRate);
    primer.connect(ctx.destination);
    primer.onended=()=>primer.disconnect();
    primer.start();this.primed=ctx;
   }
  }}catch{this.context=null}}
 async play(kind:MoveSound){
  const ctx=this.context;if(!this.enabled()||!this.visible()||!ctx||ctx.state==='closed')return;
  try{
   if(ctx.state!=='running'){
    // Drop stale sounds instead of playing them together after a later unlock.
    let timer:ReturnType<typeof setTimeout>|undefined;
    const ready=await Promise.race([ctx.resume().then(()=>true),new Promise<boolean>(resolve=>{timer=setTimeout(()=>resolve(false),300)})]).finally(()=>clearTimeout(timer));
    if(!ready)return;
   }
   if(!this.enabled()||!this.visible()||this.context!==ctx||ctx.state!=='running')return;
   let buffer=this.buffers.get(kind);if(!buffer){const pcm=renderSound(kind,ctx.sampleRate);buffer=ctx.createBuffer(1,pcm.length,ctx.sampleRate);buffer.getChannelData(0).set(pcm);this.buffers.set(kind,buffer)}
   const source=ctx.createBufferSource();source.buffer=buffer;source.connect(ctx.destination);source.onended=()=>source.disconnect();source.start();
  }catch{/* Sound must never block a move, including interrupted mobile audio. */}
 }
 dispose(){this.primed=null;const ctx=this.context;this.context=null;this.buffers.clear();if(ctx&&ctx.state!=='closed')void ctx.close().catch(()=>{})}
}

export function soundForMove(game:{check:boolean;last?:{captured?:unknown}|null;history?:string[]}):MoveSound{const san=game.history?.at(-1)||'';return game.check||/[+#]/.test(san)?'check':san.includes('=')?'promotion':/^O-O/.test(san)?'castle':game.last?.captured||san.includes('x')?'capture':'move'}
export function soundForGameEnd(result:string|null|undefined,color:'w'|'b'|null):MoveSound|null{if(!result||result==='cancelled')return null;if(result.startsWith('white-win')||result.startsWith('black-win'))return !color?'end':result.startsWith(color==='w'?'white-win':'black-win')?'win':'loss';return 'draw'}

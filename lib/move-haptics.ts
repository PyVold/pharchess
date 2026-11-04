import {nativeRuntime} from './client-runtime';

// Independent of audio: muting moves must not mute the tactile cue.
export function moveHaptic(enabled=true):void{
 if(!enabled||typeof document==='undefined'||document.hidden)return;
 try{
  const native=nativeRuntime();
  if(native){native.haptic();return}
  if(typeof navigator!=='undefined'&&typeof navigator.vibrate==='function')navigator.vibrate(12);
 }catch{/* Unsupported or blocked haptics must never interrupt a move. */}
}

export function isNewMove(previous:{id:string;round?:number;history:string[]}|null,next:{id:string;round?:number;history:string[]}):boolean{
 return !!previous&&previous.id===next.id&&(previous.round||1)===(next.round||1)&&next.history.length===previous.history.length+1;
}

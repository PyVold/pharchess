import type {Scene} from '../components/cinematic';
import {QUEEN_CAPTURE_SCENE_ENABLED} from './game.ts';
type Position={board?:{square:string;type:string}[];id:string;round?:number;version:number;result:string|null;history:string[];last:{to?:string;captured:string|null;color:'w'|'b'}|null;sceneUntil:number;serverNow:number;clock:{initialMs:number}|null;cinematicInitialMs?:number};
// Compare visible positions so delayed tournament streams reveal no live events.
export function broadcastScenesForUpdate(old:Position|null,next:Position):Scene[]{
 const same=!!old&&old.id===next.id&&(old.round||1)===(next.round||1);
 const capture=QUEEN_CAPTURE_SCENE_ENABLED&&next.last?.captured==='q'&&(next.clock?.initialMs??next.cinematicInitialMs??0)>=600000&&
  (same&&next.history.length>old.history.length||!old&&next.sceneUntil>next.serverNow);
 const scenes:Scene[]=[],key=`${next.id}-${next.round||1}-${next.history.length}`;
 if(capture)scenes.push({key:key+'-capture',kind:'vizier',attacker:next.board?.find(p=>p.square===next.last?.to)?.type||'q',color:next.last!.color==='w'?'b':'w',duration:5200});
 if(same&&!old.result&&next.result){const loser=next.result.startsWith('white-win')?'b':next.result.startsWith('black-win')?'w':null;
  const ending=endingScene(next.result,loser);if(ending)scenes.push({...ending,key:key+'-'+next.result,duration:5200});}
 return scenes;
}
export function endingScene(result:string|null,viewer:'w'|'b'|null):Pick<Scene,'kind'|'color'>|null{
 if(!viewer||!result)return null;const winner=result.startsWith('white-win')?'w':result.startsWith('black-win')?'b':null;if(!winner)return null;
 const loser=winner==='w'?'b':'w';
 if(viewer===winner)return {kind:'victory',color:winner};
 if(result.endsWith('-resign'))return {kind:'resign',color:loser};
 return viewer===winner?{kind:'victory',color:winner}:{kind:'queen',color:loser};
}
export function scenesForUpdate(old:Position|null,next:Position,viewer:'w'|'b'|null):Scene[]{
 const same=!!old&&old.id===next.id&&(old.round||1)===(next.round||1),freshEnding=same&&!old.result&&!!next.result,resume=!old&&next.sceneUntil>next.serverNow;
 const capture=QUEEN_CAPTURE_SCENE_ENABLED&&next.last?.captured==='q'&&(next.clock?.initialMs||0)>=600000&&next.sceneUntil>next.serverNow&&(same&&next.history.length>old.history.length||resume);
 const scenes:Scene[]=[],key=next.id+'-'+(next.round||1)+'-'+next.version;
 if(capture)scenes.push({key:key+'-capture',kind:'vizier',attacker:next.board?.find(p=>p.square===next.last?.to)?.type||'q',color:next.last!.color==='w'?'b':'w',duration:Math.max(600,next.sceneUntil-next.serverNow)});
 if(freshEnding||resume){const ending=endingScene(next.result,viewer);if(ending)scenes.push({...ending,key:key+'-ending-'+next.result,duration:5200})}
 return scenes;
}

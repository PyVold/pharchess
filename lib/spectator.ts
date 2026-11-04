import {state,type Room} from './game';
export function spectatorState(room:Room,version:number,now=Date.now()){
 const delay=room.spectatorDelayMs||0;if(!delay)return state(room,version,now);const cutoff=now-delay;
 const history=room.history.filter((_,i)=>(room.historyTimes?.[i]||room.created)<=cutoff);
 return {...state({...room,history,clock:undefined,sceneUntil:0,draw:null,rematch:[],ended:room.updated<=cutoff?room.ended:null},version,now),spectatorDelayed:true,spectatorDelayMs:delay};
}

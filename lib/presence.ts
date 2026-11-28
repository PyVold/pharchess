import {joined,tournamentArrivalDeadline} from './game';
import type {Room,Color} from './game';
export const disconnectGrace=60000;
export function disconnectApplies(room:Room){return !!room.disconnectEnabled&&(room.clock?.initialMs||0)<=3600000&&!room.clock?.perMove}
export function tournamentArrival(room:Room,rows:{color:Color;seen:number}[]){
 const arrived=(color:Color)=>room.history.length>=(color==='w'?1:2)||rows.some(p=>p.color===color&&p.seen>room.created);
 return {w:arrived('w'),b:arrived('b'),deadline:tournamentArrivalDeadline(room)};
}
export function disconnectedPlayer(room:Room,rows:{color:Color;seen:number}[],now:number):{color:Color;seen:number;deadline:number}|null{
 if(!disconnectApplies(room)||!joined(room)||room.ended)return null;
 const start=room.presenceStarted||room.updated;
 const players=(['w','b'] as Color[]).filter(color=>!room.bots?.[color]).map(color=>({color,seen:Math.max(start,rows.find(p=>p.color===color)?.seen||start)})).sort((a,b)=>a.seen-b.seen);
 const first=players[0];return first&&now>=first.seen+disconnectGrace?{...first,deadline:first.seen+disconnectGrace}:null;
}

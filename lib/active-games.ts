export type ActiveMatch={id:string;white:string;black:string;color?:'w'|'b';turn?:'w'|'b';daily?:boolean;joined?:boolean;opponentId?:string|null;opponentName?:string;incrementMs?:number;initialMs?:number;result:string|null;updated:number};
export type IncomingChallenge={id:string;room_id:string;mode?:'secret-king'|'team'|null;name:string;incrementMs?:number;initialMs?:number};
export type HomeGameCard={id:string;opponent:string;opponentId?:string|null;incoming:boolean;daily:boolean;joined:boolean;yourTurn:boolean;mode?:'secret-king'|'team'|null;incrementMs:number;initialMs:number;updated:number};
export function activeGameCards(matches:ActiveMatch[],invites:IncomingChallenge[]):HomeGameCard[]{
 const cards=new Map<string,HomeGameCard>();
 for(const m of matches){if(m.result)continue;cards.set(m.id,{id:m.id,opponent:m.opponentName||(m.color==='b'?m.white:m.black),opponentId:m.opponentId,incoming:false,daily:!!m.daily,joined:!!m.joined,yourTurn:m.color===m.turn,incrementMs:m.incrementMs||0,initialMs:m.initialMs||0,updated:m.updated})}
 for(const i of invites)if(!cards.has(i.room_id))cards.set(i.room_id,{id:i.room_id,opponent:i.name,incoming:true,daily:(i.initialMs||0)>=86400000,joined:false,yourTurn:false,mode:i.mode,incrementMs:i.incrementMs||0,initialMs:i.initialMs||0,updated:0});
 const priority=(c:HomeGameCard)=>c.joined&&!c.daily?0:c.incoming?1:c.joined?2:3;
 return [...cards.values()].sort((a,b)=>priority(a)-priority(b)||Number(b.yourTurn)-Number(a.yourTurn)||b.updated-a.updated);
}


type DashboardAccount={
 matches?:ActiveMatch[];
 stats?:{wins:number;draws:number;losses:number};
 ratings?:{category:string;rating:number;games:number;provisional:boolean}[];
 lastTimeControl?:{seconds:number;increment:number}|null;
};
let dashboardRequest:Promise<DashboardAccount>|null=null;
export function loadDashboardAccount(){
 return dashboardRequest??=fetch('/api/account?dashboard=1',{cache:'no-store'}).then(response=>{
  if(!response.ok)throw Error('Unable to load dashboard');
  return response.json() as Promise<DashboardAccount>;
 }).finally(()=>{dashboardRequest=null});
}

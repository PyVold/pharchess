import type {Color,Game,Legal} from '../components/chess-types';
export type Premove={room:string;round:number;color:Color;piece:string;from:string;to:string;promotion?:string};
/** Potential destinations, not legal moves: an opponent may vacate a square or
 * enable a capture, including recapturing on a friendly occupied square. Only the authoritative position may execute a move. */
export function premoveMoves(game:Game,color:Color):Legal[]{
 const own=new Set(game.board.filter(p=>p.color===color).map(p=>p.square));
 const king=game.board.find(p=>p.color===color&&p.type==='k')?.square;
 const moves:Legal[]=[];
 for(const p of game.board.filter(p=>p.color===color)){
  const x='abcdefgh'.indexOf(p.square[0]),y=Number(p.square[1]),forward=color==='w'?1:-1;
  for(let tx=0;tx<8;tx++)for(let ty=1;ty<=8;ty++){
   const to='abcdefgh'[tx]+ty,dx=tx-x,dy=ty-y,ax=Math.abs(dx),ay=Math.abs(dy);
   if(to===p.square||to===king)continue;
   let possible=false;
   if(p.type==='p')possible=(ax===1&&dy===forward)||(dx===0&&!own.has(to)&&(dy===forward||(dy===2*forward&&y===(color==='w'?2:7)&&!own.has('abcdefgh'[x]+(y+forward)))));
   if(p.type==='n')possible=ax*ay===2;
   if(p.type==='k'){
    possible=Math.max(ax,ay)===1;
    const rank=color==='w'?1:8,rights=game.fen.split(' ')[2]||'';
    if(x===4&&y===rank&&ty===rank&&(tx===2||tx===6)){
     const rookFile=tx===6?'h':'a',right=color==='w'?(tx===6?'K':'Q'):(tx===6?'k':'q');
     const corridor=tx===6?['f','g']:['b','c','d'];
     possible=rights.includes(right)&&game.board.some(r=>r.square===rookFile+rank&&r.type==='r'&&r.color===color)&&corridor.every(f=>!own.has(f+rank));
    }
   }
   if(p.type==='b'||p.type==='r'||p.type==='q'){
    possible=(p.type!=='r'&&ax===ay)||(p.type!=='b'&&(dx===0||dy===0));
    if(possible){const sx=Math.sign(dx),sy=Math.sign(dy);for(let i=1;i<Math.max(ax,ay);i++)if(own.has('abcdefgh'[x+sx*i]+(y+sy*i))){possible=false;break}}
   }
   if(possible){if(p.type==='p'&&(ty===1||ty===8))for(const promotion of ['q','r','b','n'])moves.push({from:p.square,to,promotion});else moves.push({from:p.square,to,promotion:null})}
  }
 }
 return moves;
}
export function resolvePremove(game:Game,pending:Premove,color:Color):'wait'|'cancel'|'ready'{
 if(pending.room!==game.id||pending.round!==(game.round||1)||pending.color!==color||game.result)return 'cancel';
 if(!game.board.some(p=>p.square===pending.from&&p.color===color&&p.type===pending.piece))return 'cancel';
 if(!game.joined||game.turn!==color||game.sceneUntil>game.serverNow)return 'wait';
 return game.legal.some(m=>m.from===pending.from&&m.to===pending.to&&(m.promotion||undefined)===pending.promotion)?'ready':'cancel';
}

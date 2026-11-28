import type {Color,Game,Legal,Man} from '../components/chess-types';
export type Premove={room:string;round:number;color:Color;piece:string;from:string;to:string;promotion?:string;ply?:number;secret?:boolean;reveal?:boolean};
export type PremoveTarget=Legal&{reveal?:boolean};
/** Potential destinations, not legal moves: an opponent may vacate a square or
 * enable a capture, including recapturing on a friendly occupied square. Only the authoritative position may execute a move. */
export function premoveMoves(game:Game,color:Color,secretSquare?:string|null):PremoveTarget[]{
 const own=new Set(game.board.filter(p=>p.color===color).map(p=>p.square));
 const king=game.board.find(p=>p.color===color&&p.type==='k')?.square;
 const moves:PremoveTarget[]=[];
 for(const p of game.board.filter(p=>p.color===color)){
  const secret=p.type==='p'&&p.square===secretSquare;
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
   const pawnMove=possible&&p.type==='p';
   if(p.type==='b'||p.type==='r'||p.type==='q'||secret&&!possible){
    possible=(p.type!=='r'&&ax===ay)||(p.type!=='b'&&(dx===0||dy===0));
    if(possible){const sx=Math.sign(dx),sy=Math.sign(dy);for(let i=1;i<Math.max(ax,ay);i++)if(own.has('abcdefgh'[x+sx*i]+(y+sy*i))){possible=false;break}}
   }
   if(!possible)continue;
   if(pawnMove&&(ty===1||ty===8)){
    for(const promotion of secret?['q']:['q','r','b','n'])moves.push({from:p.square,to,promotion});
   }else if(secret&&!pawnMove){
    moves.push({from:p.square,to,promotion:null,reveal:true});
   }else{
    moves.push({from:p.square,to,promotion:null});
   }
  }
 }
 return moves;
}
export function premoveOption(game:Game,pending:Premove):Legal|undefined{
 return game.legal.find(move=>move.from===pending.from&&move.to===pending.to&&
  ((move.promotion||undefined)===pending.promotion||
   pending.secret&&(!move.promotion||move.promotion==='q')&&(!pending.promotion||pending.promotion==='q')));
}

function matchesPiece(piece:Man,pending:Premove){
 return piece.square===pending.from&&piece.color===pending.color&&
  (piece.type===pending.piece||pending.secret&&pending.piece==='p'&&piece.type==='q');
}

export function resolvePremove(game:Game,pending:Premove,color:Color,waitingForChoice=false):'wait'|'cancel'|'ready'{
 if(pending.room!==game.id||pending.round!==(game.round||1)||pending.color!==color||game.result)return 'cancel';
 if(pending.ply!==undefined&&game.history.length<pending.ply)return 'wait';
 if(pending.ply!==undefined&&game.history.length>pending.ply)return 'cancel';
 if(!game.board.some(piece=>matchesPiece(piece,pending)))return 'cancel';
 if(!game.joined||game.turn!==color||game.sceneUntil>game.serverNow||waitingForChoice)return 'wait';
 return premoveOption(game,pending)?'ready':'cancel';
}

/** Local planning projection only. Never submit this position as authoritative. */
export function projectPremoves(game:Game,queue:readonly Premove[]):Game{
 let board=game.board.map(p=>({...p}));
 let rights=game.fen.split(' ')[2]||'-';
 for(const move of queue){
  if(move.room!==game.id||move.round!==(game.round||1)||game.result)break;
  const piece=board.find(piece=>matchesPiece(piece,move));
  if(!piece)break;
  board=board.filter(p=>p!==piece&&p.square!==move.to);
  board.push({...piece,square:move.to,type:move.promotion||(move.reveal?'q':piece.type)});
  if(piece.type==='k'){
   rights=rights.replace(move.color==='w'?/[KQ]/g:/[kq]/g,'');
   if(Math.abs('abcdefgh'.indexOf(move.to[0])-'abcdefgh'.indexOf(move.from[0]))===2){
    const from=(move.to[0]==='g'?'h':'a')+move.from[1],to=(move.to[0]==='g'?'f':'d')+move.from[1];
    board=board.map(p=>p.square===from&&p.color===move.color&&p.type==='r'?{...p,square:to}:p);
   }
  }
  if(piece.type==='r'){
   const right:Record<string,string>={a1:'Q',h1:'K',a8:'q',h8:'k'};
   if(right[move.from])rights=rights.replace(right[move.from],'');
  }
 }
 const fields=game.fen.split(' ');fields[2]=rights||'-';
 return {...game,board,fen:fields.join(' ')};
}

export function projectSecretPawn(square:string|null|undefined,queue:readonly Premove[]){
 for(const move of queue){
  if(!square)break;
  if(move.from===square)square=move.reveal||move.promotion?null:move.to;
  else if(move.to===square)square=null;
 }
 return square;
}

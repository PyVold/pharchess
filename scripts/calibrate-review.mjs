// Rebuild offline with node scripts/calibrate-review.mjs. Game scores are
// public move records. No player accounts or user games enter the fit.
import {Chess} from 'chess.js';
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import fs from 'node:fs';
const games={
 // Game of the Century, 1956. 17...Be6 offers the queen.
 Fischer:'Nf3 Nf6 c4 g6 Nc3 Bg7 d4 O-O Bf4 d5 Qb3 dxc4 Qxc4 c6 e4 Nbd7 Rd1 Nb6 Qc5 Bg4 Bg5 Na4 Qa3 Nxc3 bxc3 Nxe4 Bxe7 Qb6 Bc4 Nxc3 Bc5 Rfe8+ Kf1 Be6 Bxb6 Bxc4+ Kg1 Ne2+ Kf1 Nxd4+ Kg1 Ne2+ Kf1 Nc3+ Kg1 axb6',
 // Lasker–Bauer, Amsterdam 1889. Double bishop sacrifice.
 Lasker:'f4 d5 e3 Nf6 b3 e6 Bb2 Be7 Bd3 b6 Nf3 Bb7 Nc3 Nbd7 O-O O-O Ne2 c5 Ng3 Qc7 Ne5 Nxe5 Bxe5 Qc6 Qe2 a6 Nh5 Nxh5 Bxh7+ Kxh7 Qxh5+ Kg8 Bxg7 Kxg7 Qg4+ Kh7 Rf3 e5 Rh3+ Qh6 Rxh6+ Kxh6 Qd7',
 // 2021 FIDE World Cup, final game 2, Duda–Karjakin.
 Duda:'d4 Nf6 c4 e6 Nf3 d5 Nc3 c5 cxd5 cxd4 Qxd4 exd5 Bg5 Be7 e3 O-O Rd1 Nc6 Qa4 Be6 Bb5 Qb6 Bxf6 Bxf6 Nxd5 Bxd5 Rxd5 Bxb2 Ke2 Bf6 Rhd1 Rac8 Bc4 Qb4 Qb3 Qxb3 Bxb3 Nb8 g4 h6 h4 g6 g5 hxg5 hxg5 Be7 Re5 Nc6 Rd7 Bd8 Rb5 Na5 Bd5 Rc7 Bxf7+ Kg7 Rxc7 Bxc7 Bd5',
 // Anderssen–Kieseritzky, London 1851. 19.e5 allows the second rook to fall.
 Anderssen:'e4 e5 f4 exf4 Bc4 Qh4+ Kf1 b5 Bxb5 Nf6 Nf3 Qh6 d3 Nh5 Nh4 Qg5 Nf5 c6 g4 Nf6 Rg1 cxb5 h4 Qg6 h5 Qg5 Qf3 Ng8 Bxf4 Qf6 Nc3 Bc5 Nd5 Qxb2 Bd6 Bxg1 e5 Qxa1+ Ke2 Na6 Nxg7+ Kd8 Qf6+ Nxf6 Be7#',
 // Hold out the entire Opera game, Paris 1858.
 Morphy:'e4 e5 Nf3 d6 d4 Bg4 dxe5 Bxf3 Qxf3 dxe5 Bc4 Nf6 Qb3 Qe7 Nc3 c6 Bg5 b5 Nxb5 cxb5 Bxb5+ Nbd7 O-O-O Rd8 Rxd7 Rxd7 Rd1 Qe6 Bxd7+ Nxd7 Qb8+ Nxb8 Rd8#'
};
// Additional unseen game for reporting only, Steinitz–von Bardeleben, Hastings 1895.
games.Steinitz='e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Nc3 d5 exd5 Nxd5 O-O Be6 Bg5 Be7 Bxd5 Bxd5 Nxd5 Qxd5 Bxe7 Nxe7 Re1 f6 Qe2 Qd7 Rac1 c6 d5 cxd5 Nd4 Kf7 Ne6 Rhc8 Qg4 g6 Ng5+ Ke8 Rxe7+ Kf8 Rf7+ Kg8 Rg7+ Kh8 Rxh7+';
const histories=Object.entries(games).map(([name,s])=>{
 const b=new Chess();return [name,s.split(' ').map(m=>b.move(m))];
});
const sf=spawn(process.execPath,['node_modules/stockfish/bin/stockfish-19-single.js'],{stdio:['pipe','pipe','inherit']});
const lines=createInterface({input:sf.stdout})[Symbol.asyncIterator]();
async function search(fen){
 sf.stdin.write('position fen '+fen+'\ngo depth 18\n');
 const scores={};
 for(;;){
  const {value:l,done}=await lines.next();
  if(done)throw Error('engine exited');
  if(l.startsWith('bestmove'))return scores;
  const m=l.match(/^info depth (7|12|16|18) .* score (cp|mate) (-?\d+) .* pv (\S+)/);
  if(m)scores[m[1]]=[m[2]==='cp'?+m[3]:Math.sign(+m[3])*100000,m[4]];
 }
}
const data=[];
try{
 for(const [name,moves] of histories){
  sf.stdin.write('ucinewgame\n');
  let a;
  for(const [i,m] of moves.entries()){
   if(i<8)continue;
   if(i%10===0)console.error(name,i);
   a??=await search(m.before);
   const b=await search(m.after);
   data.push({name,ply:i+1,played:m.lan,a,b});
   a=b;
  }
  console.error(name,data.length);
  if(process.argv[2])fs.writeFileSync(process.argv[2],JSON.stringify(data));
 }
}finally{sf.stdin.end('quit\n')}

// Distil deeper expected-point losses. Keep the existing curve for large
// errors and mates. A bounded slope limits the impact of a small corpus.
// Double weight for published critical decisions, never hard-code their
// grade: annotations mark salience, not a numeric accuracy to imitate.
// https://rafaelleitao.com/duda-x-karjakin/ (! and ?!)
// https://en.wikipedia.org/wiki/Game_of_the_Century_(chess)
// https://en.wikipedia.org/wiki/Lasker_versus_Bauer,_Amsterdam,_1889
const critical={Duda:[23,33,39,40,48,49,51,53],Fischer:[34],Lasker:[29,33]};
function loss(row,d){
 const {a,b,played}=row;
 if(!a[d]||!b[d]||Math.max(Math.abs(a[d][0]),Math.abs(b[d][0]))>=10000)return null;
 const points=cp=>100/(1+Math.exp(-cp/250));
 return a[d][1]===played?0:Math.max(0,points(a[d][0])-points(-b[d][0]));
}
const accuracy=x=>Math.max(0,103.1668*Math.exp(-.04354*x)-3.1668);
const band=x=>[2,5,10,20].filter(t=>x>=t).length;
for(const d of [7,12,16]){
 const rows=data.map(r=>[r.name,loss(r,d),loss(r,18),r.ply]).filter(([,x,y])=>x!==null&&y!==null);
 const train=rows.filter(([name])=>name!=='Morphy'&&name!=='Steinitz'),test=rows.filter(([name])=>name==='Morphy');
 function measure(sample,k){
  let error=0,different=0,total=0;
  for(const [name,x,y,ply] of sample){
   const weight=critical[name]?.includes(ply)?2:1;
   total+=weight;
   const prediction=x*(1-(1-k)*Math.max(0,1-x/15));
   error+=weight*Math.abs(accuracy(prediction)-accuracy(y));
   different+=Number(band(prediction)!==band(y));
  }
  return {mae:error/total,different,n:sample.length};
 }
 let slope=1;
 for(let i=99;i>=75;i--){
  const trial=measure(train,i/100),current=measure(train,slope);
  if(trial.mae<current.mae&&trial.different<=current.different)slope=i/100;
 }
 const baseline=measure(test,1),validation=measure(test,slope);
 const deploy=validation.mae<baseline.mae&&validation.different<=baseline.different?slope:1;
 const blind=rows.filter(([name])=>name==='Steinitz');
 console.log({d,slope,train:measure(train,slope),baseline,validation,deploy,
   unseenBefore:measure(blind,1),unseenAfter:measure(blind,deploy)});

}
// Estimate priority for selective re-search at depth 16. The target combines
// accuracy error and a penalty for crossing a grade boundary. Pool sparse bins
// with five observations at the training mean. No game IDs enter inference.
const samples=[];
for(const r of data){
 if(['Morphy','Steinitz'].includes(r.name))continue;
 const x=loss(r,16),y=loss(r,18);
 if(x===null||y===null)continue;
 const risk=Math.abs(accuracy(x)-accuracy(y))+5*Number(band(x)!==band(y));
 const bin=r.played===r.a[16][1]?0:1+band(x);
 samples.push({bin,risk});
 if(critical[r.name]?.includes(r.ply))samples.push({bin,risk});
}
const mean=samples.reduce((n,r)=>n+r.risk,0)/samples.length;
console.log('depth 16 re-search priorities',Array.from({length:6},(_,i)=>{
 const group=samples.filter(r=>r.bin===i);
 return +((5*mean+group.reduce((n,r)=>n+r.risk,0))/(5+group.length)).toFixed(2);
}));

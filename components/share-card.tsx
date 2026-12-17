'use client';
import {Chess} from 'chess.js';
import {createRoot} from 'react-dom/client';
import {flushSync} from 'react-dom';
import {ClassicPiece} from './classic-piece';

type Card={title:string;text:string;url:string;fen?:string;pgn?:string;subtitle?:string;from?:string;to?:string;flip?:boolean};
const cache=new Map<string,Promise<HTMLImageElement>>();
function piece(type:string,color:string){
 const key=type+color;
 if(!cache.has(key)){
  const box=document.createElement('div'),root=createRoot(box);
  flushSync(()=>root.render(<ClassicPiece type={type} color={color}/>));
  const svg=box.querySelector('svg')!;
  svg.setAttribute('xmlns','http://www.w3.org/2000/svg');
  svg.setAttribute('width','160');svg.setAttribute('height','180');
  const img=new Image();
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg.outerHTML);
  root.unmount();
  cache.set(key,img.decode().then(()=>img));
 }
 return cache.get(key)!;
}
export async function renderCard(card:Card){
 const chess=new Chess(card.fen);
 let title=card.title,subtitle=card.subtitle||card.text.split('\n')[0];
 if(card.pgn)try{
  chess.loadPgn(card.pgn);
  const h=chess.getHeaders();
  title=[h.White,h.Black].filter(Boolean).join('  vs  ')||title;
  subtitle=[h.Result,h.TimeControl].filter(Boolean).join('   •   ');
 }catch{chess.reset()}
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
 const ctx=canvas.getContext('2d')!,bg=ctx.createLinearGradient(0,0,1080,1350);
 bg.addColorStop(0,'#132f46');bg.addColorStop(1,'#060f20');ctx.fillStyle=bg;ctx.fillRect(0,0,1080,1350);
 function label(text:string,y:number,size:number,color:string){
  ctx.fillStyle=color;ctx.textAlign='center';ctx.font='bold '+size+'px system-ui, sans-serif';ctx.fillText(text,540,y,974);
 }
 label('P H A R C H E S S',76,38,'#f5ce83');label(title,161,62,'#fffaf1');label(subtitle,224,40,'#b7d9ed');
 ctx.strokeStyle='#e7c181';ctx.lineWidth=5;ctx.strokeRect(56,265,968,968);
 const board=chess.board().flat();
 await Promise.all(board.map(async(p,i)=>{
  const j=card.flip?63-i:i,x=j%8,y=Math.floor(j/8),sq='abcdefgh'[i%8]+(8-Math.floor(i/8));
  ctx.fillStyle=sq===card.from||sq===card.to?'#e7bb55':(x+y)%2?'#638293':'#f3e5c6';ctx.fillRect(60+x*120,269+y*120,120,120);
  if(p)ctx.drawImage(await piece(p.type,p.color),69+x*120,272+y*120,102,114);
 }));
 label('pharchess.com'+(card.fen?'   •   '+(chess.turn()==='w'?'White to move':'Black to move'):''),1305,37,'#f5ce83');
 return canvas;
}
function download(blob:Blob,name:string){
 const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=name;
 document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
export async function shareCard(card:Card){
 const canvas=await renderCard(card);
 const blob=await new Promise<Blob>((ok,no)=>canvas.toBlob(b=>b?ok(b):no(Error('PNG')),'image/png'));
 const file=new File([blob],'PharChess.png',{type:'image/png'});
 try{
  if(navigator.share&&navigator.canShare?.({files:[file]})){
   await navigator.share({title:card.title,text:card.text+'\n'+card.url,files:[file]});return true;
  }
 }catch(e){if((e as Error).name==='AbortError')return true}
 download(blob,file.name);return false;
}
export async function shareClip(card:Card){
 const after=new Chess(card.fen),move=after.move({from:card.from!,to:card.to!,promotion:'q'});
 const [before,end]=await Promise.all([renderCard({...card,from:undefined,to:undefined}),renderCard({...card,fen:after.fen(),subtitle:move.san+' !!'})]);
 const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1350;
 const ctx=canvas.getContext('2d')!,stream=canvas.captureStream(12);
 try{
  const type=['video/mp4','video/webm;codecs=vp8','video/webm'].find(t=>MediaRecorder.isTypeSupported(t));
  if(!type)throw Error('video');
  const recorder=new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:3000000}),chunks:Blob[]=[];
  const data=new Promise<Blob>((resolve,reject)=>{
   recorder.ondataavailable=e=>chunks.push(e.data);
   recorder.onerror=()=>reject(Error('video'));recorder.onstop=()=>resolve(new Blob(chunks,{type}));
  });
  recorder.start();
  for(let i=0;i<60;i++){
   ctx.drawImage(i<26?before:end,0,0);
   ctx.fillStyle='#ffcb70';ctx.fillRect(60,1245,960*(i+1)/60,5);
   await new Promise(r=>setTimeout(r,85));
  }
  recorder.stop();const blob=await data;
  if(!blob.size)throw Error('video');
  download(blob,'PharChess-Brilliant.'+(type.includes('mp4')?'mp4':'webm'));
 }finally{stream.getTracks().forEach(t=>t.stop())}
}

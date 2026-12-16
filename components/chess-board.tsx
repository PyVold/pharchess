'use client';
import {Crown, Equal, X} from 'lucide-react';
import {containBoardTouch} from '../lib/board-touch';
import {useI18n} from './i18n';
import {useEffect,useId,useRef,useState,type CSSProperties,type PointerEvent as ReactPointerEvent} from 'react';
import {toggleAnnotation,squareAt,center,arrowPath,type Annotation} from '../lib/annotations';
import {Piece} from './chess-pieces';
import {labels,colorName,type Game,type Color,type Man,type Legal} from './chess-types';
const initial:Man[]=[];for(let i=0;i<8;i++){const f='abcdefgh'[i];initial.push({square:f+'8',type:'rnbqkbnr'[i],color:'b'},{square:f+'7',type:'p',color:'b'},{square:f+'2',type:'p',color:'w'},{square:f+'1',type:'rnbqkbnr'[i],color:'w'})}
type Drag={from:string;piece:Man;id:number;x:number;y:number;started:boolean};
export function Board({game,color,selected,onSquare,onSelect,onDrop,flipped,animateLastMove=true,preview=false,locked=false,hints=true,coordinates=true,moveTargets,allowedSources,secretSquare,premove=[],onCancelPremove,onDragActivity,onPieceTouch,onInvalidMove,planning=false,clearAnnotations=0,resultWinner,standardRoyalNames=true}:{game:Game|null;color:Color|null;selected:string|null;onSquare:(sq:string)=>void;onSelect?:(sq:string|null)=>void;onDrop?:(from:string,to:string)=>void;flipped:boolean;animateLastMove?:boolean;preview?:boolean;locked?:boolean;hints?:boolean;coordinates?:boolean;moveTargets?:Legal[];allowedSources?:ReadonlySet<string>;secretSquare?:string|null;premove?:readonly {from:string;to:string}[];onCancelPremove?:()=>void;onDragActivity?:(active:boolean)=>void;onPieceTouch?:()=>void;onInvalidMove?:()=>void;planning?:boolean;clearAnnotations?:number;resultWinner?:Color|'draw'|null;standardRoyalNames?:boolean}){
 const {t,language}=useI18n();

 const [annotations,setAnnotations]=useState<Annotation[]>([]),[draft,setDraft]=useState<Annotation|null>(null),drawing=useRef<{id:number;from:string;color:string}|null>(null);
 const touchTap=useRef<{id:number;square:string;x:number;y:number}|null>(null),touchClickUntil=useRef(0);
 const board=useRef<HTMLDivElement>(null),ghost=useRef<HTMLDivElement>(null),drag=useRef<Drag|null>(null),ignoreClick=useRef(false),skipSlide=useRef(''),[dragging,setDragging]=useState<Man|null>(null);
 // Dragging disables the CSS slide; remember which move was interrupted so release cannot restart it.
 const interruptedSlide=useRef<string|null>(null);
 const recordedSlide=game?.last?JSON.stringify([game.id,game.round,game.history.length,game.last.from,game.last.to]):null;
 const files=flipped?'hgfedcba':'abcdefgh',ranks=flipped?'12345678':'87654321',men=game?.board||initial;
 const result=game?.result;
 const winner=resultWinner!==undefined?resultWinner:
  result?.startsWith('white-win')?'w':result?.startsWith('black-win')?'b':
  result&&result!=='cancelled'?'draw':null;
 const canDrag=!!game&&!!color&&!game.result&&!locked;
 const targets=moveTargets||game?.legal||[],arrowId=useId().replaceAll(':','');
 const legal=selected&&hints?targets.filter(m=>m.from===selected):[];
 function annotationStart(e:ReactPointerEvent){if(preview)return;if(premove.length&&(e.button===2||e.button===0&&locked)){onCancelPremove?.();cancel();e.preventDefault();return}if(!(e.button===2||(planning&&e.button===0)))return;const rect=board.current?.getBoundingClientRect();if(!rect)return;const from=squareAt(e.clientX,e.clientY,rect,flipped);if(!from)return;cancel();ignoreClick.current=true;e.preventDefault();e.stopPropagation();drawing.current={id:e.pointerId,from,color:e.altKey?'#ef6b67':e.shiftKey?'#72c6f0':'#e8b34f'};setDraft({...drawing.current,to:from});board.current?.setPointerCapture(e.pointerId)}
 function annotationCancel(){const d=drawing.current;drawing.current=null;setDraft(null);if(d&&board.current?.hasPointerCapture(d.id))board.current.releasePointerCapture(d.id);setTimeout(()=>{ignoreClick.current=false},0)}
 function dragTransform(x=0,y=0){return `translate3d(${x}px,${y}px,0) translate(-50%,-50%)`}
 function move(e:ReactPointerEvent){const a=drawing.current;if(a&&a.id===e.pointerId){const to=squareAt(e.clientX,e.clientY,board.current!.getBoundingClientRect(),flipped);setDraft(to?{from:a.from,to,color:a.color}:null);e.preventDefault();return;}const d=drag.current;if(!d||d.id!==e.pointerId)return;if(!d.started&&Math.hypot(e.clientX-d.x,e.clientY-d.y)<5)return;if(!d.started){d.started=true;interruptedSlide.current=recordedSlide;ignoreClick.current=true;board.current?.setPointerCapture(e.pointerId);onSelect?.(d.from);setDragging(d.piece)}if(ghost.current){ghost.current.style.transform=dragTransform(e.clientX,e.clientY)}d.x=e.clientX;d.y=e.clientY;e.preventDefault()}
 function cancel(){touchTap.current=null;const d=drag.current;drag.current=null;const id=d?.id;if(id!==undefined&&board.current?.hasPointerCapture(id))board.current.releasePointerCapture(id);onDragActivity?.(false);if(d?.started)ignoreClick.current=true;setDragging(null);onSelect?.(null);setTimeout(()=>{ignoreClick.current=false},0)}
 function up(e:ReactPointerEvent){const tap=touchTap.current?.id===e.pointerId?touchTap.current:null;touchTap.current=null;const selectTouch=()=>{if(!tap||planning||locked||Math.hypot(e.clientX-tap.x,e.clientY-tap.y)>8)return;e.preventDefault();touchClickUntil.current=Date.now()+700;setAnnotations([]);onSquare(tap.square)};const a=drawing.current;if(a&&a.id===e.pointerId){const to=squareAt(e.clientX,e.clientY,board.current!.getBoundingClientRect(),flipped);if(to)setAnnotations(items=>toggleAnnotation(items,{from:a.from,to,color:a.color}));annotationCancel();e.preventDefault();e.stopPropagation();return;}const d=drag.current;if(!d||d.id!==e.pointerId){selectTouch();return}drag.current=null;onDragActivity?.(false);if(!d.started){selectTouch();if(board.current?.hasPointerCapture(e.pointerId))board.current.releasePointerCapture(e.pointerId);return;}if(tap)touchClickUntil.current=Date.now()+700;ignoreClick.current=true;const rect=board.current!.getBoundingClientRect(),file=Math.floor((e.clientX-rect.left)/rect.width*8),rank=Math.floor((e.clientY-rect.top)/rect.height*8);setDragging(null);if(board.current?.hasPointerCapture(e.pointerId))board.current.releasePointerCapture(e.pointerId);if(file>=0&&file<8&&rank>=0&&rank<8){const to=files[file]+ranks[rank];if(to!==d.from&&targets.some(m=>m.from===d.from&&m.to===to)){if(game?.joined&&game.turn===color)skipSlide.current=d.from+to+'-'+((game?.history.length||0)+1);onDrop?.(d.from,to)}else{if(to!==d.from)onInvalidMove?.();onSelect?.(null)}}else onSelect?.(null);setTimeout(()=>{ignoreClick.current=false},0);e.preventDefault()}
 useEffect(()=>{const d=drag.current;if(d&&(!canDrag||!men.some(p=>p.square===d.from&&p.type===d.piece.type&&p.color===d.piece.color)))cancel()},[game?.id,game?.round,game?.fen,canDrag]);
 useEffect(()=>{const release=()=>{if(drag.current)cancel()};window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release);window.addEventListener('blur',release);return()=>{window.removeEventListener('pointerup',release);window.removeEventListener('pointercancel',release);window.removeEventListener('blur',release);onDragActivity?.(false)}},[]);
 useEffect(()=>{setAnnotations([]);annotationCancel()},[game?.id,game?.round,game?.fen,clearAnnotations]);
 useEffect(()=>{annotationCancel()},[flipped,planning]);
 useEffect(()=>{const stop=()=>annotationCancel();window.addEventListener('blur',stop);return()=>window.removeEventListener('blur',stop)},[]);
 useEffect(()=>{if(preview||!board.current)return;return containBoardTouch(board.current)},[preview]);
 const last=game?.last;
 const castle=last&&/^e[18]$/.test(last.from)&&/^[gc]/.test(last.to)&&last.from[1]===last.to[1]&&men.some(m=>m.square===last.to&&m.type==='k');
 const rookTo=castle?(last.to[0]==='g'?'f':'d')+last.to[1]:null;
 function origin(sq:string){
  if(!last||!animateLastMove||recordedSlide===interruptedSlide.current||dragging?.square===sq)return;
  if(sq===rookTo&&men.some(m=>m.square===sq&&m.type==='r'))return (sq[0]==='f'?'h':'a')+sq[1];
  if(sq===last.to&&skipSlide.current!==last.from+sq+'-'+game.history.length)return last.from;
 }
 function slide(from:string,sq:string):CSSProperties{
  const col='abcdefgh'.indexOf(from[0])-'abcdefgh'.indexOf(sq[0]),row=Number(sq[1])-Number(from[1]),sign=flipped?-1:1;
  const ms=castle?165:Math.min(205,105+Math.round(Math.hypot(col,row)*18));
  return {'--piece-from-x':`${col*100*sign}%`,'--piece-from-y':`${row*100*sign}%`,'--slide-duration':ms+'ms'} as CSSProperties;
 }
 return <div ref={board} className={'board'+(canDrag?' drag-enabled':'')+(planning?' annotation-enabled':'')} role="group" aria-label={preview?t("رقعة البداية"):t("رقعة الشطرنج")} onPointerDownCapture={annotationStart} onPointerMove={move} onPointerUp={up} onPointerCancel={()=>{cancel();annotationCancel()}} onLostPointerCapture={e=>{if(e.target!==board.current)return;if(drag.current?.started)cancel();if(drawing.current)annotationCancel()}} onContextMenu={e=>{if(!preview){e.preventDefault()}}} onKeyDown={e=>{if(!e.repeat&&!planning&&canDrag&&(e.key==='Enter'||e.key===' ')){const sq=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-square]')?.dataset.square;if(men.some(p=>p.square===sq&&p.color===color))onPieceTouch?.()}if(e.key==='Escape'){setAnnotations([]);annotationCancel();cancel();onCancelPremove?.();e.stopPropagation()}const dirs:Record<string,number[]>={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]};const dir=dirs[e.key],sq=(e.target as HTMLElement).closest<HTMLButtonElement>('[data-square]')?.dataset.square;if(dir&&sq){const x=files.indexOf(sq[0])+dir[0],y=ranks.indexOf(sq[1])+dir[1];if(x>=0&&x<8&&y>=0&&y<8)board.current?.querySelector<HTMLButtonElement>('[data-square="'+files[x]+ranks[y]+'"]')?.focus({preventScroll:true});e.preventDefault();e.stopPropagation()}}}>
 {[...ranks].flatMap((r,ri)=>[...files].map((f,fi)=>{const sq=f+r,p=men.find(m=>m.square===sq),target=legal.some(m=>m.to===sq),dark=('abcdefgh'.indexOf(f)+Number(r))%2===1;
 const eligible=allowedSources?.has(sq), secret=p?.type==='p'&&sq===secretSquare;
 const canLift=canDrag&&p?.color===color&&(!allowedSources||eligible);
 const queued=premove.some(m=>m.from===sq||m.to===sq);
 const outcome=!preview&&winner&&p?.type==='k'
  ?winner==='draw'?'draw':p.color===winner?'win':'loss'
  :null;
 const outcomeLabel=outcome?t(outcome==='win'?'الفائز':outcome==='loss'?'الخاسر':'تعادل'):'';
 const cl='square'+(dark?' dark':'')+(queued?' premove-square':'')+(selected===sq?' selected':'')+(target?' legal':'')+(target&&p?' capture':'')+(game?.check&&p?.type==='k'&&p.color===game.turn?' check':'')+(game?.last&&(game.last.from===sq||game.last.to===sq)?' last':'')+(dragging?.square===sq?' drag-source':'')+(canLift?' can-lift':'')+(eligible?' team-eligible':'');
 const from=p&&origin(sq);
 const content=<>{p&&<span className={from?'piece-moving':''} style={from?slide(from,sq):undefined} key={from?recordedSlide:sq}><Piece type={p.type} color={p.color}/></span>}{secret&&<span className="secret-king-marker" aria-hidden="true"><Crown/></span>}{outcome&&<span className={'board-result-marker '+outcome} title={outcomeLabel} aria-hidden="true">
  {outcome==='win'?<Crown/>:outcome==='loss'?<X/>:<Equal/>}
 </span>}{coordinates&&ri===7&&<span className="coord">{f}</span>}{coordinates&&fi===0&&<span className="coord rank">{r}</span>}</>;
 const tilePosition={'--tile-x':`${fi/7*100}%`,'--tile-y':`${ri/7*100}%`} as CSSProperties;
 return preview?<div key={sq} className={cl} style={tilePosition}>{content}</div>:<button key={sq} style={tilePosition} type="button" data-square={sq} className={cl} aria-label={`${sq}${p?' '+t(standardRoyalNames&&p.type==='k'?'ملك':standardRoyalNames&&p.type==='q'?'وزير':labels[p.type])+' '+t(colorName(p.color)):t(" فاضية")}${secret?" "+t("الملك السري"):""}${outcomeLabel?" · "+outcomeLabel:""}`} aria-pressed={selected===sq} onPointerDown={e=>{if(planning||e.button!==0)return;if(e.pointerType==='touch'){e.preventDefault();touchTap.current={id:e.pointerId,square:sq,x:e.clientX,y:e.clientY}}if(!canLift||!p)return;onPieceTouch?.();onDragActivity?.(true);drag.current={from:sq,piece:p,id:e.pointerId,x:e.clientX,y:e.clientY,started:false}}} onClick={e=>{if(e?.detail!==0&&Date.now()<touchClickUntil.current)return;if(!ignoreClick.current&&!planning){setAnnotations([]);onSquare(sq)}}}>{content}</button>
 }))}
 {(annotations.length>0||draft)&&<svg className="planning-arrows" viewBox="0 0 800 800" aria-hidden="true"><defs>{['#e8b34f','#ef6b67','#72c6f0'].map((color,i)=><marker key={color} id={arrowId+'-plan-'+i} markerWidth="3" markerHeight="3" refX="2.3" refY="1.5" orient="auto"><path d="M0 0 3 1.5 0 3Z" fill={color}/></marker>)}</defs>{[...annotations,...(draft?[draft]:[])].map((a,i)=>a.from===a.to?<circle key={i} cx={center(a.from,flipped).x} cy={center(a.from,flipped).y} r="41" fill="none" stroke={a.color} strokeWidth="8"/>:<path key={i} d={arrowPath(a,flipped)} fill="none" stroke={a.color} strokeWidth="17" strokeLinejoin="round" strokeLinecap="round" markerEnd={'url(#'+arrowId+'-plan-'+['#e8b34f','#ef6b67','#72c6f0'].indexOf(a.color)+')'}/>)}</svg>}
 {premove.length>0&&<svg className="premove-arrow" viewBox="0 0 800 800" aria-hidden="true"><defs><marker id={arrowId} markerWidth="4" markerHeight="4" refX="3" refY="2" orient="auto"><path d="M0 0 4 2 0 4Z" fill="#b78bef"/></marker></defs>{premove.map((m,i)=>{const x=files.indexOf(m.to[0])*100+50,y=ranks.indexOf(m.to[1])*100+50;return <g key={i}><line x1={files.indexOf(m.from[0])*100+50} y1={ranks.indexOf(m.from[1])*100+50} x2={x} y2={y} stroke="#b78bef" strokeWidth="10" strokeLinecap="round" markerEnd={'url(#'+arrowId+')'}/><circle cx={x+28} cy={y-28} r="17" fill="#302647" stroke="#dcc3ff" strokeWidth="2"/><text x={x+28} y={y-22} textAnchor="middle" fontSize="19" fontWeight="bold" fill="white">{i+1}</text></g>})}</svg>}

 {dragging&&<div ref={ghost} className="drag-ghost" aria-hidden="true" style={{transform:dragTransform(drag.current?.x,drag.current?.y),width:(board.current?.getBoundingClientRect().width||480)/8*1.04}}><Piece type={dragging.type} color={dragging.color}/></div>}
 </div>
}

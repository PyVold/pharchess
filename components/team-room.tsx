'use client';

import {useCallback, useEffect, useMemo, useRef, useState, type RefObject} from 'react';
import {Copy, LogOut, Users, RotateCw, Maximize2, SlidersHorizontal, ListOrdered, ChevronLeft, ChevronRight, MessageCircle, House} from 'lucide-react';
import {RoomInvite} from './room-invite';
import {Board} from './chess-board';
import {ChessClock} from './chess-clock';
import {Piece, TempleOrnament} from './chess-pieces';
import {Chess, DEFAULT_POSITION} from 'chess.js';
import {Captures, RoomChat, downloadPgn, exportPgn} from './platform-panels';
import {DialogFrame} from './action-dialog';
import {nativeRuntime, siteOrigin} from '../lib/client-runtime';
import {appRoute} from '../lib/app-navigation';
import {premoveMoves,premoveOption,projectPremoves,projectSecretPawn,resolvePremove,type Premove} from '../lib/premove';
import type {MoveSound} from '../lib/chess-sounds';
import {useMatchAttention} from '../lib/match-attention';
import type {Preferences} from '../lib/preferences';
import {colorName, labels, type Color, type Game, type Legal} from './chess-types';
import type {PlayerAccount} from './account-panel';
import {useI18n} from './i18n';
import {withRequestTimeout} from '../lib/request-timeout';
import {teamTimes, type TeamSeat, type TeamView} from '../lib/team-room';

import type {secretKingView} from '../lib/secret-king';

type PrivateView = TeamView | ReturnType<typeof secretKingView>;
type RoomResponse = PrivateView & {readKey?:string; error?:string};
type MoveChoice = {move:Legal; queued?:Premove};

type Props = {
  room:string; secretKing:boolean; onRoom:(id:string)=>void; account:PlayerAccount|null; accountStatus:string;
  onSignIn:()=>void; onExit:()=>void; onSettings:()=>void; onGuide:()=>void; onReview:(pgn:string)=>void; preferences:Preferences;
  boardFrame:RefObject<HTMLDivElement|null>; onPlaying:(playing:boolean)=>void;
  onLive:(live:boolean|null)=>void; onMove:(game:Game)=>void; onPremoveSound:(kind:MoveSound)=>void;
};
export function TeamRoomScreen({room,secretKing,onRoom,account,accountStatus,onSignIn,onExit,onSettings,onGuide,onReview,preferences,boardFrame,onPlaying,onLive,onMove,onPremoveSound}:Props) {
  const {t, language} = useI18n();
  const textDirection = language === 'ar' ? 'rtl' : 'ltr';
  const [view, setView] = useState<PrivateView|null>(null);
  const [guestName, setGuestName] = useState('');
  const [guestSeat, setGuestSeat] = useState<TeamSeat|null>(null);
  const [seconds, setSeconds] = useState(600);
  const [increment,setIncrement]=useState(0);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const readKey = useRef<string|undefined>(undefined);
  const latest = useRef(-1);
  const [syncedAt, setSyncedAt] = useState(0);
  const [error, setError] = useState('');
  const [connection, setConnection] = useState('');
  const [selected, setSelected] = useState<string|null>(null);
  const [promotion, setPromotion] = useState<MoveChoice[]>([]);
  const [premoves,setPremoves] = useState<Premove[]>([]);
  const queue = useRef<Premove[]>([]);
  const [dragActive,setDragActive] = useState(false);
  const sound = useRef(onPremoveSound);
  sound.current = onPremoveSound;
  const updateQueue = useCallback((moves:Premove[])=>{
    queue.current = moves;
    setPremoves(moves);
  },[]);
  const clearQueue = useCallback((audible=false)=>{
    if(queue.current.length){
      updateQueue([]);
      if(audible)sound.current('premove-cancel');
    }
    setSelected(null);
    setPromotion([]);
  },[updateQueue]);
  const [swapRoles, setSwapRoles] = useState(false);
  const [confirmResign, setConfirmResign] = useState(false);
  const [copied, setCopied] = useState(false);
  const [flipped, setFlipped] = useState(false);
  const [planning,setPlanning] = useState(false);
  const [annotationReset,setAnnotationReset] = useState(0);
  const [tools, setTools] = useState(false);
  const [movesOpen, setMovesOpen] = useState(false);
  const [tab,setTab] = useState<'moves'|'chat'>('moves');
  const [reviewPly, setReviewPly] = useState<number|null>(null);
  const previous = useRef<Game|null>(null);
  const inviteUrl = siteOrigin()+appRoute('team-room', '', '', '', '', {team: room});

  const accept = useCallback((next:RoomResponse) => {
    if (next.game.version < latest.current) return;
    latest.current = next.game.version;
    readKey.current = next.readKey;
    setSyncedAt(performance.now());
    setView(next);
  }, []);

  useEffect(() => {
    if (!room) return;
    let stopped = false;
    let timer:ReturnType<typeof setTimeout>;
    let controller:AbortController;
    async function poll() {
      controller = new AbortController();
      let delay = readKey.current ? 1100 : 3500;
      try {
        const key = readKey.current;
        const [response, next] = await withRequestTimeout(8000, async signal => {
          const reply = await fetch('/api/team-room?room='+encodeURIComponent(room), {
            cache:'no-store', headers:key ? {Authorization:'Bearer '+key} : {}, signal,
          });
          return [reply, await reply.json() as RoomResponse] as const;
        }, controller.signal);
        if (stopped) return;
        if (!response.ok) {
          if (response.status === 401 && key && readKey.current === key) readKey.current = undefined;
          setConnection(next.error || 'تعذر الاتصال. جرّب تاني');
          if (response.status === 404 || response.status === 400) return;
          delay = 3500;
        } else {
          accept(next);
          setConnection('');
          if (next.game.result === 'cancelled' || next.game.result && !next.seat) return;
          if (next.game.result) delay = 2500;
        }
      } catch {
        if (!stopped) setConnection('تعذر الاتصال. جرّب تاني');
        delay = 3500;
      }
      if (!stopped) timer = setTimeout(poll, document.hidden ? Math.max(delay, 5000) : delay);
    }
    void poll();
    return () => { stopped = true; controller?.abort(); clearTimeout(timer); };
  }, [room, !!account, accept]);

  async function act(action:string, extra:Record<string,unknown>={}, fromPremove=false) {
    if (pending.current) return;
    if (!fromPremove && (action === 'move' || action === 'resign')) clearQueue();
    pending.current = true;
    setBusy(true);
    setError('');
    try {
      const [response, next] = await withRequestTimeout(10000, async signal => {
        const reply = await fetch('/api/team-room', {
          method:'POST', headers:{'Content-Type':'application/json'},
          body:JSON.stringify({action, room, version:view?.game.version, round:view?.game.round, ...extra}),
          signal,
        });
        return [reply, await reply.json() as RoomResponse] as const;
      });
      if (!response.ok) {
        if (response.status === 401 && action === 'create') onSignIn();
        throw Error(next.error || 'تعذر الاتصال. جرّب تاني');
      }
      accept(next);
      if (action === 'create') {
        const id = next.game.id;
        onRoom(id);
      }
      if (action === 'sit') setGuestSeat(null);
      if (action === 'move') setSelected(null);
      if (action === 'exit') onExit();
    } catch (failure) {
      if(action==='move')clearQueue(true);
      setError(failure instanceof Error && failure.name === 'Error' ? failure.message : 'تعذر الاتصال. جرّب تاني');
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  const variant = view && 'variant' in view ? view : null;
  const isSecret = view ? !!variant : !room && secretKing;
  const setup = variant?.setup === true;
  const game = view?.game;
  const seat = view?.seat;
  const color:Color = seat?.startsWith('b') ? 'b' : 'w';
  const playing = !!game?.joined && !game.result;
  const boardFlipped = (color === 'b') !== flipped;
  const joined = !!game?.joined;
  useEffect(()=>{onPlaying(joined);return()=>onPlaying(false)},[joined,onPlaying]);
  useEffect(()=>{onLive(room&&!view?null:playing&&!!seat)},[room,!!view,playing,seat,onLive]);
  useEffect(()=>{
    const before = previous.current;
    previous.current = game ?? null;
    if (game && before?.id === game.id && before.round === game.round && game.history.length > before.history.length) onMove(game);
  },[game,onMove]);
  const [backStep,setBackStep] = useState(false);
  const highlightedPly = reviewPly!==null && backStep ? reviewPly+1 : reviewPly;
  const review = useMemo(()=>{
    if (!game || reviewPly === null) return null;
    const history = game.history.slice(0,reviewPly);
    if (variant) {
      const frame = variant.frames[reviewPly-1];
      const chess = new Chess(frame?.fen ?? DEFAULT_POSITION);
      return {...game, history, fen:chess.fen(), board:chess.board().flat().filter(piece=>piece!==null), turn:chess.turn(),
        check:chess.isCheck(), last:variant.frames[(highlightedPly??reviewPly)-1]?.last ?? null, legal:[]};
    }
    const chess = new Chess();
    let last=null;
    for (const san of history) last=chess.move(san);
    if(backStep && game.history[reviewPly]){
      last=chess.move(game.history[reviewPly]);
      chess.undo();
    }
    return {...game, history, fen:chess.fen(), board:chess.board().flat().filter(piece=>piece!==null), turn:chess.turn(),
      check:chess.isCheck(), last:last ? {from:last.from,to:last.to,captured:last.captured ?? null,color:last.color} : null, legal:[]};
  },[game,reviewPly,variant,backStep,highlightedPly]);
  const yourTurn = playing && !setup && !!seat && game.turn === color;
  const picking = setup && !!seat && !variant?.ownPawn;
  const canMove = playing && !setup && !!seat?.endsWith('-move');
  const waitingForChoice = !isSecret && !view?.chosen;
  const waiting = canMove && (!yourTurn || waitingForChoice);
  const boardInput = canMove && !review && !planning;
  const mover = boardInput && yourTurn && !waitingForChoice;
  const planned = useMemo(()=>game && waiting ? projectPremoves(game,premoves) : game,[game,waiting,premoves]);
  const ownPawn = variant?.ownPawn;
  const secretSquare = waiting ? projectSecretPawn(ownPawn,premoves) : ownPawn;
  const targets = useMemo(()=>{
    if(!boardInput || !game || !planned)return [];
    return waiting ? premoveMoves(planned,color,secretSquare) : game.legal;
  },[boardInput,game,planned,waiting,color,secretSquare]);
  const sources = new Set<string>(picking
    ? game?.board.filter(piece=>piece.type==='p' && piece.color===color).map(piece=>piece.square)
    : targets.map(move=>move.from));
  const current = selected && sources.has(selected) ? selected : mover && !isSecret && sources.size===1 ? targets[0].from : null;
  const slotLabel = (slot:string) => t(slot.endsWith('-choose') ? 'المختار' : 'المحرّك');
  const filled = view?.seats.filter(slot => slot.name).length ?? 0;
  const capacity = isSecret ? 2 : 4;
  const winner = game?.result?.startsWith('white-win') ? 'w' : game?.result?.startsWith('black-win') ? 'b' : null;
  const status = isSecret
    ? t(game?.result ? winner === 'w' ? 'الأبيض كسب' : winner === 'b' ? 'الأسود كسب' : 'تعادل'
      : setup ? picking ? 'اختار بيدقك السري' : 'مستني اختيار اللاعبين'
      : !seat ? 'بتشاهد المباراة' : yourTurn ? 'دورك الآن' : 'دور خصمك')
    : game?.result
    ? t(winner === 'w' ? 'الفريق الأبيض كسب' : winner === 'b' ? 'الفريق الأسود كسب' : 'تعادل')
    : !yourTurn ? t('دور الفريق التاني')
    : mover ? t('زميلك اختار')+' · '+t(labels[view!.chosen!])
    : view?.types.length ? t('اختار نوع القطعة')
    : t(view?.chosen ? 'مستني زميلك يحرّك' : 'مستني زميلك يختار');
  const revealed = !review && variant?.frames.at(-1)?.revealed;
  const statusText = !isSecret && !seat && playing ? t('بتشاهد مباراة الفريقين') : status;
  const confirmPawn = picking && <button type="button" className="gold-btn secret-pawn-confirm" disabled={!current || busy}
    onClick={()=>void act('select-pawn',{square:current})}>{t('أكد اختيار البيدق')}</button>;
  const rules = t(isSecret ? 'اختار بيدق يفضل مخفي لحد ما يتحرك حركة الملك أو يعمل كش.' : 'كل فريق فيه لاعب يختار نوع القطعة ولاعب يحدد النقلة.');
  const canReview = !!game?.history.length;
  const previousMove = () => {if(!game)return;setBackStep(true);setReviewPly(Math.max(0,(reviewPly??game.history.length)-1))};
  const nextMove = () => {setBackStep(false);setReviewPly(ply=>game&&ply!==null&&ply+1<game.history.length?ply+1:null)};
  useMatchAttention({active:playing && !!seat,yourTurn:picking || yourTurn && (!!view?.types.length || mover),keepAwake:preferences.keepAwake,title:t('شطرنج الفراعنة'),turnTitle:t('دورك الآن')});
  useEffect(()=>{setReviewPly(null);setPlanning(false)},[game?.round]);
  async function share() {
    try {
      const native = nativeRuntime();
      if (native) await native.share({url:inviteUrl});
      else {await navigator.clipboard.writeText(inviteUrl);setCopied(true);}
    } catch {setError('اختار رابط الدعوة وانسخه')}
  }
  function exit() {
    if (!seat || joined || game?.result) {onExit();return;}
    if (!view?.host || window.confirm(t('تقفل الغرفة وتخرج؟'))) void act('exit');
  }
  function fullscreen() {
    const request = document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.();
    void request?.catch(()=>{});
  }

  useEffect(()=>{
    clearQueue();
    setDragActive(false);
  },[game?.id,game?.round,game?.result,seat,setup,reviewPly,planning,clearQueue]);
  useEffect(()=>{setConfirmResign(false)},[game?.history.length,game?.round,game?.result]);
  useEffect(()=>{
    setSelected(square=>square && planned?.board.some(piece=>piece.square===square && piece.color===color) ? square : null);
  },[planned,color]);
  useEffect(()=>{
    if(!premoves.length)return;
    function cancelOutside(event:PointerEvent){
      if(!(event.target instanceof Element)||!event.target.closest(event.button===2?'.board':'.board,[data-premove-promotion]'))clearQueue(true);
    }
    document.addEventListener('pointerdown',cancelOutside,true);
    return()=>document.removeEventListener('pointerdown',cancelOutside,true);
  },[premoves.length,clearQueue]);
  useEffect(()=>{
    const next=queue.current[0];
    if(!next||!game||!boardInput||busy||pending.current)return;
    const decision=resolvePremove(game,next,color,waitingForChoice);
    if(decision==='cancel'){clearQueue(true);return}
    if(decision==='ready'&&!dragActive&&!promotion.length){
      const legal=premoveOption(game,next)!;
      updateQueue(queue.current.slice(1));
      void act('move',legal,true);
    }
  },[game,boardInput,color,waitingForChoice,busy,dragActive,promotion.length,premoves]);

  function submit(choice:MoveChoice){
    setPromotion([]);
    setSelected(null);
    if(choice.queued){
      updateQueue([...queue.current,choice.queued]);
      sound.current('premove');
    }else void act('move',choice.move);
  }

  function move(from:string, to:string){
    if(busy||!boardInput||!game||!planned)return;
    const piece=planned.board.find(item=>item.square===from&&item.color===color);
    if(!piece)return;
    const options=targets.filter(item=>item.from===from&&item.to===to).map(item=>({
      move:{from,to,promotion:item.promotion},
      queued:waiting ? {
        room:game.id,round:game.round||1,color,piece:piece.type,from,to,promotion:item.promotion??undefined,
        ply:game.history.length+(game.turn===color?0:1)+queue.current.length*2,
        secret:from===secretSquare,reveal:'reveal' in item && item.reveal===true,
      } : undefined,
    }));
    if(options.length>1)setPromotion(options);
    else if(options.length===1)submit(options[0]);
  }

  function pick(square:string){
    if(busy)return;
    if(picking){setSelected(sources.has(square)?square:null);return}
    if(!boardInput)return;
    if(current&&targets.some(item=>item.from===current&&item.to===square)){move(current,square);return}
    if(!planned?.board.some(piece=>piece.square===square&&piece.color===color)){clearQueue(true);return}
    setSelected(square!==current&&sources.has(square)?square:null);
  }

  function clockBar(side:Color) {
    return <div className={'player-bar'+(side===(boardFlipped?'b':'w')?' bottom':'')} dir={textDirection}>
      <span className="avatar" aria-hidden="true">{side==='w'?'◇':'◆'}</span>
      <div className="player-info"><strong>{game?.names[side] || t(colorName(side))}</strong><small>{t(colorName(side))}</small></div>
      <Captures game={review || game || null} by={side} frames={variant?.frames}/>
      <ChessClock clock={game?.clock ?? null} color={side} syncedAt={syncedAt} onExpire={()=>{}}/>
    </div>;
  }

  return <div className={'team-mode'+(joined?' team-mode-playing':'')}>
    {!joined && <div className="team-title">
      <span className="eyebrow">PHARCHESS</span>
      <h1>{t(isSecret?'الملك السري':'فاهمني؟')}</h1>
      <span className="subtle-chip">{t(isSecret?'غرفة خاصة · لاعبين':'غرفة خاصة · ٢ ضد ٢')} · {t('غير مصنفة')}</span>
    </div>}
    {!joined&&<div className="team-mode-exit"><button className="ghost-btn" disabled={busy} onClick={exit}><LogOut size={16}/> {t(room ? 'خروج من الغرفة' : 'الصفحة الرئيسية')}</button></div>}
    {!room && !account ? <section className="team-card">
      <p>{t(accountStatus === 'checking' ? 'جاري التحميل…' : isSecret ? 'سجّل الدخول' : 'سجّل الدخول عشان تلعب في غرفة الفريق')}</p>
      {accountStatus !== 'checking' && <button className="gold-btn" onClick={()=>onSignIn()}>{t('سجّل الدخول')}</button>}
    </section> : !room ? <section className="team-card team-create">
      <p>{rules}</p>
      <fieldset className="time-picker">
        <legend>{t(isSecret?'وقت كل لاعب':'وقت الفريق')}</legend>
        <div className="time-presets">{teamTimes.map(time => <button type="button" key={time} aria-pressed={time === seconds} onClick={()=>setSeconds(time)}>{time/60} <small>{t('د')}</small></button>)}</div>
        <label className="increment-control">{t('زيادة الوقت لكل نقلة')}<select value={increment} onChange={e=>setIncrement(Number(e.target.value))}>{Array.from({length:61},(_,n)=><option key={n} value={n}>{n} s</option>)}</select></label>
      </fieldset>
      <button className="gold-btn wide" disabled={busy} onClick={()=>void act('create', {seconds, increment, variant:isSecret?'secret-king':undefined})}>{t(isSecret?'افتح غرفة الملك السري':'افتح غرفة ٢ ضد ٢')}</button>
    </section> : !view ? <section className="team-card" role="status">{t(connection || 'جاري التحميل…')}</section> : !game?.joined && game?.result ? <section className="team-card" role="status">{t('الغرفة اتقفلت')}</section> : !game?.joined ? <div className="team-lobby-layout">
      <section className="team-card team-lobby" dir={textDirection}>
      <div className="team-lobby-head"><strong><Users size={19}/> {t(isSecret?'اللاعبين':'أماكن الفريقين')}</strong><span dir="ltr">{filled} / {capacity}</span></div>
      <div className="team-seat-grid" dir="ltr">{(['w','b'] as const).map(side => <div className={'team-seat-group team-seat-group-'+side} key={side} dir={textDirection}>
        <h2>{t(colorName(side))}</h2>
        {view.seats.filter(item => item.slot.startsWith(side)).map(({slot, name}) => <button key={slot} className="team-seat" disabled={busy || !!name} aria-pressed={seat === slot} onClick={()=>{
          if (account || seat) void act('sit', {seat:slot});
          else {setError('');setGuestSeat(slot);}
        }}>
          {!isSecret&&<span>{slotLabel(slot)}</span>}<strong>{name || t('اقعد هنا')}{seat === slot && ' · '+t('أنت')}</strong>
        </button>)}
      </div>)}</div>
      {view.host ? <button className="gold-btn team-start" disabled={busy || filled !== capacity} onClick={()=>void act('start')}>{t('ابدأ المباراة')}</button> : seat && <button className="ghost-btn" disabled={busy} onClick={()=>void act('leave')}>{t('سيب مكانك')}</button>}
      <p className="small">{t(filled === capacity ? 'صاحب الغرفة يبدأ المباراة' : isSecret ? 'شارك الرابط مع خصمك' : 'شارك الرابط عشان تكمل الأربع أماكن')}</p>
      </section>
      <section className="team-card team-invite" dir={textDirection}>
      <h2>{t('رابط الدعوة')}</h2>
      <p className="small">{rules}</p>
      <label className="label"><span className="team-visually-hidden">{t('رابط الدعوة')}</span><input className="share-input" dir="ltr" readOnly value={inviteUrl} onFocus={event=>event.currentTarget.select()}/></label>
      <div className="team-actions">
        <button className="ghost-btn" onClick={()=>void share()}><Copy size={16}/> {t(copied ? 'تم نسخ الرابط' : 'انسخ رابط الدعوة')}</button>
      </div>
      {view.host&&filled<capacity&&<RoomInvite room={room}/>}
      </section>
    </div> : <section className={'arena team-match'+(isSecret ? ' secret-king-match'+(setup?' secret-king-setup':'') : '')} dir="ltr">
      <div className="temple game-temple" ref={boardFrame}>
        <div className={'team-mobile-turn'+(seat?.endsWith('-move')?' team-mobile-turn-mover':'')} dir={textDirection}><strong>{planning?t('ارجع للعب'):statusText}{revealed&&' · '+t('الملك السري ظهر')}</strong>
          <div className="team-types">
            {confirmPawn}
            {!review&&!planning&&view.types.map(type=><button className="ghost-btn" key={type} disabled={busy} onClick={()=>void act('choose',{piece:type})}><Piece type={type} color={color}/>{t(labels[type])}</button>)}
            {promotion.map(option=><button className="ghost-btn" key={option.move.promotion} data-premove-promotion disabled={busy} onClick={()=>submit(option)}><Piece type={option.move.promotion!} color={color}/>{t(labels[option.move.promotion!])}</button>)}
            {game.result&&seat&&!game.scheduledMatchId&&<button className="ghost-btn" onClick={()=>{setTab('moves');setMovesOpen(true)}}>{t('ريماتش')}</button>}
            {(review||planning)&&<button className="text-action" onClick={()=>{setReviewPly(null);setPlanning(false)}}>{t('ارجع للمباراة الحالية')}</button>}
          </div>
        </div>
        {clockBar(boardFlipped?'w':'b')}
        <TempleOrnament/>
        <div className="board-viewport">
          <Board game={review || planned || game} animateLastMove={!review||!backStep} resultWinner={reviewPly!==null&&reviewPly!==game.history.length?null:undefined} color={boardInput ? color : null} locked={(!boardInput && !picking) || busy}
            selected={current} secretSquare={review ? null : picking ? current : secretSquare}
            onSelect={setSelected} onDrop={move} flipped={boardFlipped} hints={preferences.hints} coordinates={preferences.coordinates}
            moveTargets={targets} allowedSources={waiting?undefined:sources} premove={premoves} onCancelPremove={()=>clearQueue(true)} onDragActivity={setDragActive}
            planning={planning&&!setup} clearAnnotations={annotationReset} onSquare={pick}/>
        </div>
        {clockBar(boardFlipped?'b':'w')}
      </div>
      <nav className="match-mobile-toolbar" aria-label={t('أدوات المباراة')}>
        <button className="match-nav-previous" disabled={!canReview||reviewPly===0} aria-label={t('النقلة السابقة')} onClick={previousMove}><ChevronLeft size={17}/></button>
        <button className="match-nav-next" disabled={reviewPly===null} aria-label={t('النقلة التالية')} onClick={nextMove}><ChevronRight size={17}/></button>
        <button className="match-nav-moves" onClick={()=>{setTab('moves');setMovesOpen(true)}} aria-expanded={movesOpen&&tab==='moves'}><ListOrdered size={17}/>{t('النقلات')}</button>
        <button className="match-nav-tools" onClick={()=>setTools(true)}><SlidersHorizontal size={17}/>{t('أدوات المباراة')}</button>
        <button className="match-nav-chat" disabled={!seat} onClick={()=>{setTab('chat');setMovesOpen(true)}}><MessageCircle size={17}/>{t('الدردشة')}</button>
        <button className="match-nav-home" onClick={exit}><House size={17}/>{t('الرئيسية')}</button>
      </nav>
      {movesOpen&&<button className="match-sheet-scrim" aria-label={t('رجوع للرقعة')} onClick={()=>setMovesOpen(false)}/>}
      <aside className={'side match-sheet team-match-sheet'+(movesOpen?' sheet-open sheet-moves':'')} dir={textDirection}>
        <div className="match-sheet-heading"><h2>{t(tab==='chat'?'الدردشة':'النقلات')}</h2><button className="ghost-btn" onClick={()=>setMovesOpen(false)}>{t('رجوع للرقعة')}</button></div>
        <div className="match-utilities"><button className="ghost-btn" onClick={()=>setTools(true)}><SlidersHorizontal size={16}/> {t('أدوات المباراة')}</button><button className="icon-button" aria-label={t('ملء الشاشة')} onClick={fullscreen}><Maximize2 size={17}/></button></div>
        <div className="team-turn">
        {seat && <span className="eyebrow">{t(colorName(color))}{!isSecret && ' · '+slotLabel(seat)}</span>}
        <h2 role="status">{statusText}</h2>
        {revealed&&<p className="small" role="status">{t('الملك السري ظهر')}</p>}
        {confirmPawn}
        {!review && !planning && !!view.types.length && <div className="team-types">{view.types.map(type => <button className="ghost-btn" key={type} disabled={busy} onClick={()=>void act('choose', {piece:type})}><Piece type={type} color={color}/>{t(labels[type])}</button>)}</div>}
        {mover && !isSecret && <p className="small">{t('حرّك واحدة من القطع المحددة على الرقعة')}</p>}
        {!!promotion.length && <div className="team-types">{promotion.map(option => <button className="ghost-btn" key={option.move.promotion} data-premove-promotion disabled={busy} onClick={()=>submit(option)}><Piece type={option.move.promotion!} color={color}/>{t(labels[option.move.promotion!])}</button>)}</div>}
        {seat && game.result && !game.scheduledMatchId && <div className="team-actions">
          {!isSecret && view.host && !view.ready.includes(seat) && <label className="team-swap"><input type="checkbox" checked={swapRoles} onChange={event=>setSwapRoles(event.target.checked)}/>{t('بدّل الأدوار في الريماتش')}</label>}
          <button className="gold-btn" disabled={busy || view.ready.includes(seat)} onClick={()=>void act('rematch', {swapRoles})}>{t('ريماتش')} · {view.ready.length}/{capacity}</button>
        </div>}
        {seat && playing && <div className="team-actions">
          {confirmResign ? <><button className="ghost-btn" disabled={busy} onClick={()=>void act('resign')}>{t(isSecret?'أكد الانسحاب':'أكد انسحاب الفريق')}</button><button className="text-action" onClick={()=>setConfirmResign(false)}>{t('إلغاء')}</button></> : <button className="text-action" onClick={()=>setConfirmResign(true)}>{t('انسحاب')}</button>}
        </div>}
        </div>
        <div className="match-tabs" role="tablist" aria-label={t('تفاصيل المباراة')}>
          <button role="tab" aria-selected={tab==='moves'} onClick={()=>setTab('moves')}>{t('النقلات')}</button>
          <button role="tab" aria-selected={tab==='chat'} disabled={!seat} onClick={()=>setTab('chat')}>{t('الدردشة')}</button>
        </div>
        <div hidden={tab!=='moves'}>
        <div className="move-title">{t('سجل النقلات')}</div>
        <div className="moves" dir="ltr">{Array.from({length:Math.ceil(game.history.length/2)},(_,index)=><div className="move-row" key={index}><span>{index+1}.</span>{game.history.slice(index*2,index*2+2).map((san,offset)=>{
          const ply=index*2+offset+1;
          return <button className={highlightedPly===ply?'review-selected':''} key={ply} onClick={()=>{setBackStep(false);setReviewPly(ply===game.history.length?null:ply);setMovesOpen(false)}}>{san}</button>;
        })}</div>)}</div>
        {!!game.history.length&&<div className="replay-controls" dir="ltr">
          <button aria-label={t('النقلة السابقة')} disabled={reviewPly===0} onClick={previousMove}><ChevronLeft size={18}/></button>
          <button aria-label={t('النقلة التالية')} disabled={reviewPly===null} onClick={nextMove}><ChevronRight size={18}/></button>
          <button className="team-return-live" disabled={reviewPly===null} onClick={()=>setReviewPly(null)}>{t('آخر وضع')}</button>
        </div>}
        </div>
        {seat&&tab==='chat'&&<RoomChat room={room} seat={{color:seat,token:readKey.current||''}} names={Object.fromEntries(view.seats.map(slot=>[slot.slot,slot.name||'']))} endpoint="/api/team-room?chat=1"/>}
      </aside>
    </section>}
    {!guestSeat && (error || connection && view) && <p className="error" role="alert">{t(error || connection)}</p>}
    {guestSeat && !game?.joined && !game?.result && <DialogFrame title={t('ادخل كضيف')} onCancel={()=>{
      if (!busy) {setGuestSeat(null);setError('');}
    }}>
      <form className="join-panel" onSubmit={event=>{
        event.preventDefault();
        void act('sit',{seat:guestSeat,name:guestName.trim()});
      }}>
        <label className="label" htmlFor="team-guest-name">{t('اسمك على الرقعة')}</label>
        <input id="team-guest-name" value={guestName} onChange={event=>setGuestName(event.target.value)}
          autoComplete="nickname" required minLength={2} maxLength={24}/>
        {error && <p className="error" role="alert">{t(error)}</p>}
        <div className="side-buttons">
          <button type="button" className="ghost-btn" disabled={busy} onClick={()=>{setGuestSeat(null);setError('');}}>{t('إلغاء')}</button>
          <button className="gold-btn" disabled={busy || guestName.trim().length<2}>{t(busy?'جاري الدخول…':'ادخل')}</button>
        </div>
      </form>
    </DialogFrame>}
    {tools&&<DialogFrame title={t('أدوات المباراة')} onCancel={()=>setTools(false)}><div className="match-tools-grid">
      <button className="ghost-btn" onClick={()=>{setFlipped(value=>!value);setTools(false)}}><RotateCw size={16}/> {t('اقلب الرقعة')}</button>
      <button className="ghost-btn" disabled={setup} onClick={()=>{setPlanning(value=>!value);setTools(false)}}>{t(planning?'ارجع للعب':'ارسم أسهم للتخطيط')}</button>
      <button className="ghost-btn" onClick={()=>setAnnotationReset(value=>value+1)}>{t('امسح الأسهم')}</button>
      <button className="ghost-btn" onClick={()=>{setTools(false);onGuide()}}>{t('دليل القطع')}</button>
      <button className="ghost-btn" onClick={onSettings}><SlidersHorizontal size={16}/> {t('إعدادات اللعب')}</button>
      <button className="ghost-btn" onClick={()=>void share()}><Copy size={16}/> {t(copied?'تم نسخ الرابط':'شارك الغرفة')}</button>
      {!isSecret&&<button className="ghost-btn" disabled={!game?.history.length} onClick={()=>game&&downloadPgn(exportPgn(game),game.id)}>{t('حمّل المباراة PGN')}</button>}
      {!isSecret&&game?.result&&canReview&&<button className="gold-btn" onClick={()=>{setTools(false);onReview(exportPgn(game))}}>{t('راجع وحلّل المباراة')}</button>}
      {seat&&playing&&<button className="ghost-btn" onClick={()=>{setTools(false);setTab('moves');setMovesOpen(true);setConfirmResign(true)}}>{t('انسحاب')}</button>}
      <button className="ghost-btn" onClick={exit}><LogOut size={16}/> {t('خروج من الغرفة')}</button>
    </div></DialogFrame>}
  </div>;
}

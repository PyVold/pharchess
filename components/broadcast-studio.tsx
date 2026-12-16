'use client';
import {PieceStyleContext} from './chess-pieces';
import {BotBadge} from './bot-badge';
import {useCallback,useEffect,useRef,useState,type CSSProperties} from 'react';
import {Cinematic,type Scene} from './cinematic';
import {broadcastScenesForUpdate} from '../lib/cinematic-scenes';
import {useI18n,LanguagePicker} from './i18n';
import {Board} from './chess-board';
import {ChessClock} from './chess-clock';
import type {Game} from './chess-types';
import {Piece} from './chess-pieces';
import {boardPalette,boardThemes,readPreferences,type BoardTheme} from '../lib/preferences';

type Session={id:string;title:string;status:string;expires:number;kind:string;source:string;destinations:string[]};
type Frame={id:string;title:string;pieceStyle:string;boardTheme?:string;flipped:boolean;boards:number;games:Game[];ranks:{name:string;rank:number;points:number}[];finished:boolean;serverNow:number};
type ApiReply={error?:string;session:Session;cleanUrl:string};
type Catalog={configured:boolean;matches:{id:string;mine?:boolean;white:string;black:string;tournament:string;seconds:number}[];tournaments:{id:string;title:string}[];sessions:Session[]};
const errors:Record<string,string>={BROADCAST_FORBIDDEN:'البث التجريبي متاح للأدمن والمودريتور فقط',BROADCAST_ENDED:'انتهت جلسة البث أو اتلغت صلاحيتها',BROADCAST_MISSING:'جلسة البث مش موجودة',BROADCAST_UNAVAILABLE:'تعذر تحميل استوديو البث',BROADCAST_NOT_CONFIGURED:'البث المباشر يحتاج إعداد خدمة الفيديو',BROADCAST_BUSY:'في بث تجريبي شغال بالفعل. أوقفه الأول',BROADCAST_START_UNCERTAIN:'طلب البث اتبعت. جاري التحقق من خدمة الفيديو، متكررش البدء',BROADCAST_ALREADY_STARTED:'جلسة البث بدأت أو انتهت بالفعل',BROADCAST_NO_GAMES:'مفيش ماتش جاهز للبث في الاختيار ده',SOURCE_UNAVAILABLE:'المصدر مش متاح للبث العام',INVALID_DESTINATION:'راجع مفتاح البث والمنصة المختارة',BROADCAST_INVALID_SOURCE:'اختار ماتش أو بطولة من القائمة',BROADCAST_RATE_LIMIT:'طلبات كتير. استنى دقيقة',BROADCAST_SIGNING_REQUIRED:'رابط المعاينة يحتاج إعداد مفتاح الحماية',BROADCAST_STOPPING:'جاري إيقاف البث'};
const statuses:Record<string,string>={ready:'معاينة فقط',starting:'جاري الاتصال بخدمة البث',live:'خدمة البث متصلة',stopping:'جاري إيقاف البث',stopped:'البث متوقف',failed:'فشل البث'};
async function api(body:Record<string,unknown>){const r=await fetch('/api/broadcast',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal:AbortSignal.timeout(18000)}),d=await r.json() as ApiReply;if(!r.ok)throw Error(d.error||'BROADCAST_UNAVAILABLE');return d}

function BroadcastBoard({game,flipped,pieceStyle}:{game:Game;flipped:boolean;pieceStyle:string}){
 const previous=useRef<Game|null>(null),queue=useRef<Scene[]>([]),[scene,setScene]=useState<Scene|null>(null);
 const close=useCallback(()=>setScene(queue.current.shift()||null),[]);
 useEffect(()=>{const old=previous.current;previous.current=game;
  if(old&&(old.id!==game.id||old.round!==game.round)){queue.current=[];setScene(null)}
  const scenes=broadcastScenesForUpdate(old,game);if(scenes.length){queue.current=scenes.slice(1);setScene(scenes[0])}
 },[game]);
 return <div className="broadcast-board-surface"><Board game={game} color={null} selected={null} onSquare={()=>{}} flipped={flipped} preview locked/>{scene&&<Cinematic scene={scene} onEnd={close} pieceStyle={pieceStyle as ReturnType<typeof readPreferences>['pieceStyle']}/>}</div>;
}

export function BroadcastStage({frame}:{frame:Frame}){
 const palette=boardPalette(frame.boardTheme);
 const {t}=useI18n(),[synced,setSynced]=useState(0);useEffect(()=>setSynced(performance.now()),[frame]);
 const ending=(g:Game)=>!g.result?t(g.spectatorDelayed?'بث متأخر':'المباراة شغالة'):g.result.startsWith('white-win')?t('فوز الأبيض'):g.result.startsWith('black-win')?t('فوز الأسود'):g.result==='cancelled'?t('تم إغلاق الغرفة'):t('تعادل');
 return <PieceStyleContext.Provider value={frame.pieceStyle}><section className={'broadcast-stage'+(frame.boards===4?' broadcast-multi':!frame.ranks.length?' broadcast-single':'')} translate="no" data-piece-style={frame.pieceStyle} data-board-theme={palette.id} style={{'--light-square':palette.light,'--dark-square':palette.dark} as CSSProperties} aria-label={t('معاينة البث')}>
  <header className="broadcast-brand"><img src="/icons/tut-icon-192.png" alt="" width={46} height={46}/><div><b dir="ltr">PharChess</b><span>{frame.title}</span></div><span className="broadcast-watermark" dir="ltr">PharChess.com</span></header>
  <div className="broadcast-content"><div className="broadcast-games">{frame.games.map(g=><article className="broadcast-game" key={g.id}>
   <div className="broadcast-player"><span><Piece type="k" color={frame.flipped?'w':'b'}/><b>{g.names[frame.flipped?'w':'b']} <BotBadge computer={g.computers?.[frame.flipped?'w':'b']}/></b></span><ChessClock clock={g.clock} color={frame.flipped?'w':'b'} syncedAt={synced} onExpire={()=>{}}/></div>
   {g.seriesScore&&<div className='broadcast-series-score' dir='ltr'><bdi>{g.names.w} <BotBadge computer={g.computers?.w}/></bdi><strong>{g.seriesScore.w} – {g.seriesScore.b}</strong><bdi>{g.names.b} <BotBadge computer={g.computers?.b}/></bdi></div>}<div className="broadcast-board-wrap"><BroadcastBoard game={g} flipped={frame.flipped} pieceStyle={frame.pieceStyle}/></div>
   <div className="broadcast-player"><span><Piece type="k" color={frame.flipped?'b':'w'}/><b>{g.names[frame.flipped?'b':'w']} <BotBadge computer={g.computers?.[frame.flipped?'b':'w']}/></b></span><ChessClock clock={g.clock} color={frame.flipped?'b':'w'} syncedAt={synced} onExpire={()=>{}}/></div>
   <footer><span>{ending(g)}</span><span>{t('النقلة')} {Math.ceil(g.history.length/2)}{g.spectatorDelayed?' · '+t('تأخير البث')+' '+Math.round((g.spectatorDelayMs||0)/1000)+'s':''}</span></footer>
  </article>)}{!frame.games.length&&<p className="broadcast-waiting">{t('في انتظار مباريات البطولة')}</p>}</div>
  {frame.ranks.length>0&&<aside className="broadcast-standings"><h2>{t('ترتيب البطولة')}</h2>{frame.ranks.map((p,i)=><div key={i}><b>{p.rank}</b><span>{p.name}</span><strong>{p.points}</strong></div>)}</aside>}</div>
  <div className="broadcast-bottom"><span>{t('شطرنج الفراعنة')}</span><span>{t('نقلات مباشرة من السيرفر')}</span></div>
 </section></PieceStyleContext.Provider>;
}

export function BroadcastSource({session,token}:{session:string;token?:string}){
 const {t}=useI18n(),[frame,setFrame]=useState<Frame|null>(null),[error,setError]=useState(''),lastSuccess=useRef(0);
 useEffect(()=>{let stopped=false,timer:ReturnType<typeof setTimeout>;const controller=new AbortController();async function poll(){try{const r=await fetch('/api/broadcast?session='+encodeURIComponent(session),{cache:'no-store',headers:token?{Authorization:'Bearer '+token}:{},signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])}),d=await r.json() as {frame:Frame;error?:string};if(stopped)return;if(!r.ok){if([403,404,410].includes(r.status)){setFrame(null);setError(d.error||'BROADCAST_ENDED');stopped=true;return}throw Error()}setFrame(d.frame);lastSuccess.current=Date.now();setError('')}catch{if(!stopped&&Date.now()-lastSuccess.current>15000)setError('BROADCAST_UNAVAILABLE')}finally{if(!stopped)timer=setTimeout(poll,2000)}}void poll();return()=>{stopped=true;controller.abort();clearTimeout(timer)}},[session,token]);
 return <div className="broadcast-source">{frame&&<BroadcastStage frame={frame}/>}<div className="broadcast-source-status" role="status">{error?t(errors[error]||errors.BROADCAST_UNAVAILABLE):!frame?t('جاري تجهيز المعاينة'):null}</div></div>;
}

export function BroadcastStudio({embedded=false}:{embedded?:boolean}){
 const {t}=useI18n(),[catalog,setCatalog]=useState<Catalog|null>(null),[kind,setKind]=useState<'room'|'tournament'>('room'),[source,setSource]=useState(''),[title,setTitle]=useState('PharChess Live'),[pieceStyle,setPieceStyle]=useState('egyptian'),[boardTheme,setBoardTheme]=useState<BoardTheme>('royal'),[boards,setBoards]=useState(1),[flipped,setFlipped]=useState(false),[selected,setSelected]=useState<Session|null>(null),[cleanUrl,setCleanUrl]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[youtube,setYoutube]=useState(false),[facebook,setFacebook]=useState(false),[ytKey,setYtKey]=useState(''),[fbKey,setFbKey]=useState(''),[tick,setTick]=useState(0);
 useEffect(()=>{const prefs=readPreferences();setPieceStyle(prefs.pieceStyle);setBoardTheme(prefs.theme)},[]);
 const [standalone,setStandalone]=useState<{session:string;token?:string}|null>(null);
 useEffect(()=>{if(embedded)return;const u=new URL(window.location.href),id=u.searchParams.get('session'),token=new URLSearchParams(u.hash.slice(1)).get('token')||undefined;if(id)setStandalone({session:id,token})},[embedded]);
 useEffect(()=>{if(standalone)return;let stop=false,timer:ReturnType<typeof setTimeout>;const controller=new AbortController();async function load(){try{const r=await fetch('/api/broadcast',{cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(10000)])}),d=await r.json() as Catalog&{error?:string};if(!r.ok)throw Error(d.error);if(!stop){setCatalog(d);setSelected(prev=>prev?d.sessions.find((s:Session)=>s.id===prev.id)||{...prev,status:'stopped'}:null)}}catch(e){if(!stop)setError((e as Error).message)}finally{if(!stop)timer=setTimeout(load,5000)}}void load();return()=>{stop=true;controller.abort();clearTimeout(timer)}},[tick,standalone]);
 const running=selected&&['starting','live','stopping'].includes(selected.status);
 async function action(name:string){setBusy(true);setError('');setNotice('');try{if(name==='preview'){const d=await api({action:name,kind,source,title,pieceStyle,boardTheme,boards,flipped});setSelected(d.session);setCleanUrl(d.cleanUrl);setTick(n=>n+1)}else if(selected){const d=await api({action:name,session:selected.id,...(name==='start'?{destinations:[...(youtube?[{platform:'youtube',key:ytKey}]:[]),...(facebook?[{platform:'facebook',key:fbKey}]:[])]}:{})});if(d.session)setSelected(d.session);if(d.cleanUrl)setCleanUrl(d.cleanUrl);if(d.error)setNotice(d.error);if(name==='start'){setYtKey('');setFbKey('')}setTick(n=>n+1)}}catch(e){setError((e as Error).message)}finally{setBusy(false)}}
 if(standalone)return <div className="broadcast-standalone"><BroadcastSource session={standalone.session} token={standalone.token}/></div>;
 return <section className={'broadcast-studio'+(embedded?'':' broadcast-standalone')}>
  <header className="broadcast-heading"><div><span className="eyebrow">PHARCHESS STUDIO · BETA</span><h1>{t('استوديو البث التجريبي')}</h1><p>{t('خاص بالأدمن والمودريتور · ماتش واحد أو بطولة كاملة')}</p></div>{!embedded&&<div className="side-buttons"><LanguagePicker/><a className="ghost-btn" href="/?section=admin">{t('رجوع للوحة التحكم')}</a></div>}</header>
  {error&&<p role="alert" className="error">{t(errors[error]||errors.BROADCAST_UNAVAILABLE)}</p>}{notice&&<p role="status">{t(errors[notice]||notice)}</p>}
  {catalog&&<><div className="broadcast-controls"><div className="broadcast-card"><h2>{t('مصدر البث')}</h2><label>{t('اختار المصدر')}<select value={kind} disabled={!!running} onChange={e=>{setKind(e.target.value as 'room'|'tournament');setSource('')}}><option value="room">{t('ماتش واحد')}</option><option value="tournament">{t('بطولة')}</option></select></label>
   <label>{t(kind==='room'?'المباراة':'البطولة')}<select value={source} disabled={!!running} onChange={e=>setSource(e.target.value)}><option value="">{t('اختار من القائمة')}</option>{kind==='room'?catalog.matches.map(m=><option key={m.id} value={m.id}>{m.mine?t('مباراتك')+' · ':''}{m.white} — {m.black}{m.tournament?' · '+m.tournament:''}</option>):catalog.tournaments.map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label>
   <p className="small">{t('مبارياتك بتظهر الأول، بما فيها الكمبيوتر والغرف الخاصة. مباريات غيرك والبطولات لازم تكون عامة.')}</p>
   <label>{t('عنوان البث')}<input maxLength={100} value={title} disabled={!!running} onChange={e=>setTitle(e.target.value)}/></label>
   <label>{t('شكل القطع')}<select value={pieceStyle} disabled={!!running} onChange={e=>setPieceStyle(e.target.value)}><option value='ramesside'>{t('رمسيس ونفرتاري')}</option><option value='amarna'>{t('عصر إخناتون')}</option><option value='theban'>{t('ملوك طيبة')}</option><option value='ottoman'>{t('السراي العثماني')}</option><option value="glacier">{t('الجليد القطبي')}</option><option value="kyoto">{t('كيوتو')}</option><option value="regent">{t('التاج الملكي')}</option><option value="classic">{t('قطع كلاسيكية')}</option><option value="egyptian">{t('مجسمات فرعونية')}</option><option value="sculpted">{t('مجسمات ٣دي')}</option><option value="engraved">{t('قطع مرسومة')}</option></select></label>
   <label>{t('لون الرقعة')}<select value={boardTheme} disabled={!!running} onChange={e=>setBoardTheme(e.target.value as BoardTheme)}>{boardThemes.map(p=><option key={p.id} value={p.id}>{t(p.label)}</option>)}</select></label>
   {kind==='tournament'&&<label>{t('عدد الرقع')}<select value={boards} disabled={!!running} onChange={e=>setBoards(Number(e.target.value))}><option value={1}>1</option><option value={4}>4</option></select></label>}
   <label className="broadcast-check"><input type="checkbox" checked={flipped} disabled={!!running} onChange={e=>setFlipped(e.target.checked)}/>{t('الأسود أسفل الرقعة')}</label><button className="gold-btn" disabled={busy||!source||!!running} onClick={()=>void action('preview')}>{t('جهز المعاينة')}</button></div>
  <div className="broadcast-card"><h2>{t('الإرسال ليوتيوب وفيسبوك')}</h2><p>{t('جودة البث 720p · بث تجريبي واحد في نفس الوقت · حد أقصى ٤ ساعات')}</p>
   {!catalog.configured&&<p className="broadcast-setup" role="status">{t('المعاينة وشاشة OBS جاهزين. الإرسال المباشر من التطبيق ينتظر ربط خدمة الفيديو بواسطة مالك الموقع.')}</p>}
   <label className="broadcast-check"><input type="checkbox" checked={youtube} disabled={!!running} onChange={e=>setYoutube(e.target.checked)}/>YouTube</label>{youtube&&<label>{t('مفتاح بث يوتيوب')}<input type="password" autoComplete="off" value={ytKey} disabled={!!running||!catalog.configured} onChange={e=>setYtKey(e.target.value)} placeholder="Stream key"/></label>}
   <label className="broadcast-check"><input type="checkbox" checked={facebook} disabled={!!running} onChange={e=>setFacebook(e.target.checked)}/>Facebook</label>{facebook&&<label>{t('مفتاح بث فيسبوك')}<input type="password" autoComplete="off" value={fbKey} disabled={!!running||!catalog.configured} onChange={e=>setFbKey(e.target.value)} placeholder="Stream key"/></label>}
   <p className="small">{t('افتح Live Producer أو YouTube Studio وجهز البث ومفتاحه. حالة الاتصال هنا لا تعني إن المنصة نشرت الفيديو للجمهور.')}</p>
   <button className="gold-btn" disabled={busy||!catalog.configured||selected?.status!=='ready'||(!youtube&&!facebook)||(youtube&&!ytKey)||(facebook&&!fbKey)} onClick={()=>void action('start')}>{t('ابدأ الإرسال المباشر')}</button>
   {selected&&<><p role="status">{t('حالة الجلسة')}: {t(statuses[selected.status]||statuses.starting)}</p><button className="ghost-btn" disabled={busy||['stopped','failed'].includes(selected.status)} onClick={()=>void action('stop')}>{t('إيقاف الجلسة')}</button></>}
   <details><summary>{t('البث من الكمبيوتر باستخدام OBS')}</summary><ol><li>{t('جهز المعاينة وافتح شاشة البث النظيفة.')}</li><li>{t('في OBS أضف Browser Source والصق رابط المعاينة بمقاس 1280 × 720، أو استخدم Window Capture لنافذة المعاينة.')}</li><li>{t('اختار يوتيوب أو فيسبوك في OBS وحط مفتاح البث وابدأ الإرسال.')}</li></ol><p>{t('رابط المعاينة صالح ٤ ساعات ويعرض المصدر المختار فقط. إيقاف الجلسة يلغي الرابط، وإرسال OBS يتوقف من OBS نفسه.')}</p></details>
  </div></div>
  {catalog.sessions.length>0&&<div className="broadcast-card"><h2>{t('جلسات البث المتاحة')}</h2><div className="side-buttons">{catalog.sessions.map(s=><button className="ghost-btn" key={s.id} aria-pressed={selected?.id===s.id} onClick={()=>{setSelected(s);setCleanUrl('')}}>{s.title} · {t(statuses[s.status]||statuses.starting)}</button>)}</div></div>}
  {selected&&<div className="broadcast-preview"><div className="panel-heading"><h2>{t('معاينة البث')}</h2><div className="side-buttons"><span className="broadcast-session-status" role="status">{t(statuses[selected.status]||statuses.starting)}</span><button className="ghost-btn broadcast-stop" disabled={busy||['stopped','failed'].includes(selected.status)} onClick={()=>void action('stop')}>{t(selected.status==='ready'?'إغلاق المعاينة':'إيقاف البث')}</button>{cleanUrl?<><a className="gold-btn" href={cleanUrl} target="_blank" rel="noreferrer">{t('افتح شاشة البث النظيفة')}</a><button className="ghost-btn" onClick={()=>{navigator.clipboard.writeText(cleanUrl).then(()=>setNotice('تم نسخ رابط المعاينة')).catch(()=>setNotice('افتح شاشة البث وانسخ الرابط من المتصفح'))}}>{t('انسخ رابط OBS')}</button></>:<button className="ghost-btn" disabled={busy} onClick={()=>void action('link')}>{t('جهز رابط المعاينة')}</button>}</div></div><p className="small">{t('إيقاف البث هنا يوقف الإرسال من التطبيق. لو بتبث من OBS، اضغط Stop Streaming في OBS نفسه.')}</p><BroadcastSource key={selected.id} session={selected.id}/></div>}
  </>}
 </section>;
}

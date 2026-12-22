'use client';
import './match-display.css';
import {RectangleHorizontal,Scan} from 'lucide-react';
import {TimeOfferDialog} from '../components/time-offer';
import {useMatchSearch} from '../components/use-match-search';
import {useUsageView} from '../lib/usage-client';
import {WinnerBadge,WinnerTitle} from '../components/winner-badge';
import {accountContentAvailable} from '../lib/player-session';
import {withRequestTimeout} from '../lib/request-timeout';
import {PlayerAvatar} from '../components/player-avatar';
import {InviteTargetField,RoomInvite,type InviteTarget} from '../components/room-invite';
import {ScheduledLiveStrip} from '../components/scheduled-matches';
import {TeamRoomScreen} from '../components/team-room';
import {PlayOptions} from '../components/play-options';
import {pieceSets,baseStyle} from '../lib/benefit-catalog';
import {BoardAccess,PieceAccessPicker,useBenefits} from '../components/benefit-settings';
import {isSet,type SetId} from '../lib/benefit-catalog';
import {usePlayerSession} from '../components/use-player-session';
import {useSocial,socialChanged} from '../components/social-state';
import {ColorPicker,type ChallengeSettings} from '../components/challenge-options';
import {DashboardSearch} from '../components/dashboard-search';
import {HomeFriends} from '../components/home-friends';
import {HomeDashboard} from '../components/home-dashboard';
import {ImportGame} from '../components/import-game';
import {DialogFrame} from '../components/action-dialog';
import {PlayerRating,type PlayerRatingValue} from '../components/player-rating';
import {MatchResult} from '../components/match-result';
import {appRoute,parseAppRoute,hasActiveSeat,type Section} from '../lib/app-navigation';
import {moveHaptic,isNewMove} from '../lib/move-haptics';
import {BoardSound} from '../components/board-sound';
import {MoveAudio,soundForMove,soundForGameEnd,type MoveSound} from '../lib/move-audio';
import {boardPalette,boardThemes,memberBoardTheme,readPreferences,normalizePreferences} from '../lib/preferences';
import {PlatformNotice} from '../components/platform-notice';
import {LiveGames} from '../components/live-games';
import {Tournaments,TournamentNotice} from '../components/tournaments';
import {MatchPresence} from '../components/match-presence';
import {useMatchAttention} from '../lib/match-attention';
import {CountryFlag} from '../components/country';
import {useI18n,LanguagePicker} from '../components/i18n';
import {useCallback,useEffect,useLayoutEffect,useMemo,useRef,useState,lazy,Suspense,type CSSProperties} from 'react';
import {Chess} from 'chess.js';
import {ratingCategory} from '../lib/rating';
import {scenesForUpdate} from '../lib/cinematic-scenes';
import {nativeRuntime,siteOrigin} from '../lib/client-runtime';
import {premoveMoves,resolvePremove,projectPremoves,type Premove} from '../lib/premove';
import {BotBadge} from '../components/bot-badge';
import {retainSelection} from '../lib/board-selection';
import {SunVoyage} from '../components/sun-voyage';
import {NotificationPrompt} from '../components/notification-prompt';
import {DirectMessages} from '../components/direct-messages';
import {NotificationInbox} from '../components/notification-inbox';
import {NotificationSettings} from '../components/notification-settings';
import {MobileApp} from '../components/mobile-app';
import {MobileNavigation} from '../components/mobile-navigation';
import {OnlineFriendsMenu} from '../components/online-friends-menu';
import {navigationGroups} from '../components/platform-navigation';
const AdminPanel=lazy(()=>import('../components/admin-panel').then(m=>({default:m.AdminPanel})));
import {CustomGame} from '../components/custom-game';
import {SharedGame} from '../components/shared-game';
import {ShareGameButton} from '../components/share-game';
import {HistoricGames} from '../components/historic-games';
import {Training} from '../components/training';
import {GameReviewBoard as Replay} from '../components/game-review';
import {QuickPlay,Community,Profile,SocialNotice,SafetyControls,post} from '../components/community';
import {Leaderboard} from '../components/leaderboard';
import {AccountPanel,type PlayerAccount} from '../components/account-panel';
import {Home as HomeIcon,MessageCircle,MessageSquare,ListOrdered,MoreHorizontal,X,LayoutGrid,Users,History as HistoryIcon,SlidersHorizontal,Trophy,ArrowLeft,Download,Maximize2,RotateCw,ChevronLeft,ChevronRight,ChevronsLeft,ChevronsRight,Volume2,VolumeX,PanelRight,Shield,Eye} from 'lucide-react';
import {PublicLobby,MatchHistory,SettingsPanel,Captures,RoomChat,remember,exportPgn,downloadPgn,defaults,type Preferences} from '../components/platform-panels';
import {PromotionDialog} from '../components/promotion-dialog';
import {PieceStyleContext,Piece,Pyramid,RoyalAppearanceContext,TempleOrnament} from '../components/chess-pieces';
import {RoyalAppearanceDialog,RoyalAppearanceShortcut} from '../components/royal-appearance';
import {Board} from '../components/chess-board';
import {ChessClock} from '../components/chess-clock';
import {Cinematic,type Scene} from '../components/cinematic';
import {labels,colorName,type Game,type Color,type Seat,type Man} from '../components/chess-types';
function Footer(){
 const {t,language}=useI18n();
return <footer className="footer"><span>{t("شطرنج الفراعنة · رقعة تجمع الملوك")}</span><span>{t("لاعب ضد لاعب · قواعد الشطرنج الكلاسيكية")}</span></footer>}
export default function Home({initialRoom='',onLiveMatchChange}:{initialRoom?:string;onLiveMatchChange?:(active:boolean)=>void}){
 const {t,language}=useI18n();
 const [tournamentId,setTournamentId]=useState('');
 const [sidebarChoice,setSidebarChoice]=useState<boolean|null>(null),[compactSidebar,setCompactSidebar]=useState(false);
 const sidebarCollapsed=sidebarChoice??compactSidebar;
 useEffect(()=>{
  const compact=window.matchMedia('(max-width:1199px), (max-height:520px)');
  const sync=()=>setCompactSidebar(compact.matches);
  sync();
  try{const saved=localStorage.getItem('pharaoh-sidebar-collapsed');if(saved==='true'||saved==='false')setSidebarChoice(saved==='true')}catch{}
  compact.addEventListener('change',sync);
  return()=>compact.removeEventListener('change',sync);
 },[]);
 function toggleSidebar(){
  const next=!sidebarCollapsed;
  setSidebarChoice(next);
  try{localStorage.setItem('pharaoh-sidebar-collapsed',String(next))}catch{}
 }
 const [teamRoom,setTeamRoom]=useState(''),[teamPlaying,setTeamPlaying]=useState(false),[teamLive,setTeamLive]=useState<boolean|null>(false);
 const [secretKing,setSecretKing]=useState(false);
 const [routeReady,setRouteReady]=useState(false),routePop=useRef(false);
 const [roomPassword,setRoomPassword]=useState(''),[lockedRoom,setLockedRoom]=useState(false),[unlockPassword,setUnlockPassword]=useState('');
 const openTournament=useCallback((id:string)=>{setTournamentId(id);setSection('tournaments')},[]);
 const [planning,setPlanning]=useState(false),[annotationReset,setAnnotationReset]=useState(0);
 const [playerCountries,setPlayerCountries]=useState<Partial<Record<Color,string>>>({});
 const [opponentProfile,setOpponentProfile]=useState(''),[playerProfiles,setPlayerProfiles]=useState<Partial<Record<Color,string>>>({});
 const [profileId,setProfileId]=useState(''),[messagePeer,setMessagePeer]=useState(''),[replay,setReplay]=useState<string|null>(null),[resumeRoom,setResumeRoom]=useState('');
 const [chatUnread,setChatUnread]=useState(0),[chatAlert,setChatAlert]=useState(false);
 const chatIncoming=useCallback(()=>setChatAlert(true),[]);
 useEffect(()=>{if(!chatAlert)return;const timer=setTimeout(()=>setChatAlert(false),6000);return()=>clearTimeout(timer)},[chatAlert]);
 const [mobilePanel,setMobilePanel]=useState<'moves'|'chat'|'tools'|null>(null);
 const [premove,setPremove]=useState<Premove[]>([]),[dragActive,setDragActive]=useState(false);
 const premoveRef=useRef<Premove[]>([]);
 const queuePremove=useCallback((moves:Premove[])=>{premoveRef.current=moves;setPremove(moves)},[]);
 const clearPremove=useCallback((audible=false)=>{const had=premoveRef.current.length>0;queuePremove([]);if(had&&audible)playSound('premove-cancel')},[queuePremove]);
 const {user:account,room:accountRoom,setUser:setAccount,status:accountStatus,refresh:refreshAccount}=usePlayerSession();
 const {data:benefits,error:appearanceError,setData:setBenefits}=useBenefits(!!account);
 const [visitorSet,setVisitorSet]=useState<SetId|null>(null);
 useEffect(()=>{
  try{const saved=localStorage.getItem('pharchess-visitor-piece-set');if(isSet(saved))setVisitorSet(saved)}catch{}
 },[]);
 useEffect(()=>{window.dispatchEvent(new Event('pharaoh-account-changed'))},[!!account]);
 const [showAccount,setShowAccount]=useState(false);
 const hadAccount=useRef(false);
 useEffect(()=>{if(accountStatus==='authenticated')hadAccount.current=true;else if(accountStatus==='guest'&&hadAccount.current){hadAccount.current=false;setShowAccount(true)}},[accountStatus]);
 useEffect(()=>{const open=()=>setShowAccount(true);window.addEventListener('pharaoh-login-required',open);return()=>window.removeEventListener('pharaoh-login-required',open)},[]);
 const social=useSocial(!!account),[startColor,setStartColor]=useState<ChallengeSettings['color']>('random'),[inviteTarget,setInviteTarget]=useState<InviteTarget>(null);
 const [playerRatings,setPlayerRatings]=useState<Partial<Record<Color,PlayerRatingValue>>>({});
 useEffect(()=>{if(account?.displayName)setName(account.displayName)},[account?.displayName]);
 useEffect(()=>{if(accountRoom)setResumeRoom(accountRoom)},[accountRoom]);
 const [room,setRoom]=useState(initialRoom),[game,setGame]=useState<Game|null>(null),[seat,setSeat]=useState<Seat|null>(null),[name,setName]=useState(''),[code,setCode]=useState(''),[selected,setSelected]=useState<string|null>(null),[flipped,setFlipped]=useState(false),[busy,setBusy]=useState(false),[loading,setLoading]=useState(!!initialRoom),[error,setError]=useState(''),[toast,setToast]=useState(''),[connection,setConnection]=useState(''),[shareUrl,setShareUrl]=useState(''),[promotion,setPromotion]=useState<{from:string;to:string}|null>(null),[confirmResign,setConfirmResign]=useState(false),[showGuide,setShowGuide]=useState(false),[animation,setAnimation]=useState<Scene|null>(null),[optimistic,setOptimistic]=useState<Game|null>(null),[syncedAt,setSyncedAt]=useState(0),[timeChoice,setTimeChoice]=useState('600'),[customMinutes,setCustomMinutes]=useState(10),[increment,setIncrement]=useState('0'),[refresh,setRefresh]=useState(0),[section,setSection]=useState<Section>(initialRoom?'play':'home'),[preferences,setPreferences]=useState<Preferences>(defaults),[preferencesReady,setPreferencesReady]=useState(false),[visibility,setVisibility]=useState<'private'|'public'>('private'),[reviewPly,setReviewPly]=useState<number|null>(null),[sideTab,setSideTab]=useState<'moves'|'chat'>('moves'),[pageVisible,setPageVisible]=useState(true),[sculpturesReady,setSculpturesReady]=useState(false);
 const [showRoyalAppearance,setShowRoyalAppearance]=useState(false);
 const preferredSet=account?preferences.pieceStyle:visitorSet;
 const activeSet=benefits?.activeSet;
 const rewardSkin=(isSet(activeSet)?activeSet:null)||
  (!account&&preferredSet&&benefits?.available.includes(preferredSet)?preferredSet:null)||
  benefits?.defaultSet||
  (preferredSet&&benefits?.available.includes(preferredSet)?preferredSet:null)||
  (benefits?.available.includes(defaults.pieceStyle)?defaults.pieceStyle:benefits?.available[0])||
  (account?preferences.pieceStyle:defaults.pieceStyle);
 const canCustomizeRoyals=rewardSkin==='egyptian'||!!benefits?.available.includes('egyptian');
 function openRoyalAppearance(){
  setMatchToolsOpen(false);
  setMobilePanel(null);
  setShowRoyalAppearance(true);
 }
 const preferredTheme=preferences.themeChosen?preferences.theme:account?memberBoardTheme:defaults.theme;
 const activeTheme=benefits&&!benefits.availableBoards.includes(preferredTheme)
  ?boardThemes.find(theme=>benefits.availableBoards.includes(theme.id))?.id??defaults.theme
  :preferredTheme;
 function selectSet(id:SetId){
  if(account){setPreferences(current=>({...current,pieceStyle:id}));return}
  setVisitorSet(id);
  try{localStorage.setItem('pharchess-visitor-piece-set',id)}catch{}
 }
 const matchSearch=useMatchSearch(!!account,id=>{setReplay(null);setOpponentProfile('');setAnimation(null);openRoom(id)});
 const hapticView=useRef({section,reviewPly});hapticView.current={section,reviewPly};
 const [dismissedResult,setDismissedResult]=useState(''),[matchToolsOpen,setMatchToolsOpen]=useState(false);
 const resultKey=game?.result?[game.id,game.round||1,game.result,!!seat&&game.rematch.some(c=>c!==seat.color)].join(':'):'';
 useMatchAttention({active:!!game?.joined&&!game.result&&!!seat&&section==='play',yourTurn:game?.turn===seat?.color,keepAwake:preferences.keepAwake,title:t('شطرنج الفراعنة'),turnTitle:t('دورك الآن')});
 useEffect(()=>{if(!showAccount&&!showGuide&&!confirmResign)return;const previous=document.activeElement as HTMLElement|null;const dialog=document.querySelector<HTMLElement>('[role="dialog"]');const controls=()=>Array.from(dialog?.querySelectorAll<HTMLElement>('button:not(:disabled),a[href],input,select,[tabindex="0"]')||[]);controls()[0]?.focus();const keys=(e:KeyboardEvent)=>{if(e.key==='Escape'){setShowAccount(false);setShowGuide(false);setConfirmResign(false)}if(e.key==='Tab'){const list=controls(),first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}};document.addEventListener('keydown',keys);return()=>{document.removeEventListener('keydown',keys);previous?.focus()}},[showAccount,showGuide,confirmResign]);
 useUsageView('live_view',room,!!room&&section==='play'&&!!game?.joined&&!seat,String(game?.round||1));
 useEffect(()=>{setPlayerRatings({})},[room,game?.round]);
 useEffect(()=>{
  if(!room||!game?.joined||game.guestMatch)return;const category=ratingCategory(game.clock||undefined);if(!category)return;
  let active=true,attempts=0,timer:ReturnType<typeof setTimeout>|undefined;const controller=new AbortController();
  async function load(){try{
   const r=await fetch('/api/ratings?room='+encodeURIComponent(room)+'&category='+category+'&round='+(game?.round||1),{cache:'no-store',signal:controller.signal,headers:seatRef.current?.token?{Authorization:'Bearer '+seatRef.current.token}:{}});
   if(!r.ok)throw Error();const d=await r.json() as {players:(PlayerRatingValue&{color:Color})[]};if(!active)return;
   setPlayerRatings(Object.fromEntries(d.players.map(({color,...value})=>[color,value])));
   if(game?.result&&d.players.some(p=>p.status==='pending')&&attempts++<10)timer=setTimeout(load,1000);
  }catch{if(active&&game?.result&&attempts++<10)timer=setTimeout(load,1000)}}
  void load();return()=>{active=false;controller.abort();clearTimeout(timer)};
 },[room,game?.joined,game?.result,game?.round]);
 useEffect(()=>{setMobilePanel(null);setPlanning(false)},[room,section]);
 useEffect(()=>{const small=window.matchMedia('(max-width:720px)');const change=()=>{if(!small.matches)setMobilePanel(null)};small.addEventListener('change',change);return()=>small.removeEventListener('change',change)},[]);
 useEffect(()=>{if(!mobilePanel||!window.matchMedia('(max-width:720px)').matches)return;const previous=document.activeElement as HTMLElement|null;const sheet=document.querySelector<HTMLElement>('.match-sheet');const old=document.body.style.overflow;document.body.style.overflow='hidden';const controls=()=>Array.from(sheet?.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,a[href],[tabindex="0"]')||[]).filter(el=>el.getClientRects().length);controls()[0]?.focus();const keys=(e:KeyboardEvent)=>{if(e.key==='Escape')setMobilePanel(null);if(e.key==='Tab'){const list=controls(),first=list[0],last=list.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}};document.addEventListener('keydown',keys);return()=>{document.body.style.overflow=old;document.removeEventListener('keydown',keys);previous?.focus()}},[mobilePanel]);
 useEffect(()=>{onLiveMatchChange?.(!!teamLive||hasActiveSeat(game,seat))},[game?.joined,game?.result,seat?.color,teamLive,onLiveMatchChange]);
 const gameRef=useRef<Game|null>(null),mounted=useRef(false),requestBusy=useRef(false),streamLast=useRef(0),audio=useRef<MoveAudio|null>(null),preferencesRef=useRef(preferences),boardFrame=useRef<HTMLDivElement>(null),activeRoom=useRef(''),seatRef=useRef<Seat|null>(null);preferencesRef.current=preferences;
 useEffect(()=>{if(!['egyptian','sculpted'].includes(rewardSkin))return;setSculpturesReady(false);const img=new Image();img.onload=()=>setSculpturesReady(true);img.src=rewardSkin==='egyptian'?'/pieces/egyptian-royals-v2.png':'/pieces/pharaoh-sculpted-v1.webp';return()=>{img.onload=null}},[rewardSkin]);
 useEffect(()=>{const p=readPreferences();preferencesRef.current=p;setPreferences(p);setPreferencesReady(true)},[]);
 useEffect(()=>{if(preferencesReady)try{localStorage.setItem('pharaoh-preferences',JSON.stringify(preferences))}catch{}},[preferences,preferencesReady]);
 function soundEngine(){if(!audio.current)audio.current=new MoveAudio(()=>preferencesRef.current.sound);return audio.current}
 function armSound(){soundEngine().unlock()}
 function playSound(kind:MoveSound){armSound();void soundEngine().play(kind)}
 function testSound(kind:MoveSound='move'){playSound(kind)}
 function settings(p:Preferences){const next=normalizePreferences({...p,soundChoiceVersion:1});const enabled=next.sound&&!preferencesRef.current.sound;preferencesRef.current=next;setPreferences(next);if(next.haptics&&!preferences.haptics)moveHaptic(true);if(enabled)testSound();else armSound()}
 useEffect(()=>{const unlock=()=>armSound();const visible=()=>{if(!document.hidden)audio.current?.unlock()};document.addEventListener('pointerdown',unlock,{capture:true,passive:true});document.addEventListener('touchend',unlock,{capture:true,passive:true});document.addEventListener('keydown',unlock,true);document.addEventListener('visibilitychange',visible);return()=>{document.removeEventListener('pointerdown',unlock,true);document.removeEventListener('touchend',unlock,true);document.removeEventListener('keydown',unlock,true);document.removeEventListener('visibilitychange',visible);audio.current?.dispose();audio.current=null}},[]);
 // A past position still has a last move for highlighting. Only slide it
 // when the user actually stepped forward from its starting position.
 const [staticReplay,setStaticReplay]=useState<{room:string;round:number;ply:number;back:boolean}|null>(null);
 function replayMove(target:number|null,back=false){
   if(!game)return;
   const length=game.history.length,next=target??length;
   if((reviewPly??length)===next){
    if(!back&&staticReplay?.back)setStaticReplay({...staticReplay,back:false});
    setReviewPly(target);return
   }
   const forward=next===(reviewPly??length)+1;
   setStaticReplay(forward?null:{room:game.id,round:game.round||1,ply:next,back});
   if(forward)playSound(soundForMove({check:false,history:[game.history[next-1]]}));
   else playSound('move');
   setReviewPly(target);
  }
  function moveSound(g:Game){playSound(soundForMove(g))}
 useEffect(()=>{const visible=()=>{setPageVisible(!document.hidden);if(!document.hidden)setRefresh(n=>n+1)};setPageVisible(!document.hidden);document.addEventListener('visibilitychange',visible);return()=>document.removeEventListener('visibilitychange',visible)},[]);
 useEffect(()=>{if(!room||seat||(!account&&!game?.guestMatch))return;let stop=false;api({action:'identify',room}).then(d=>{if(!stop&&activeRoom.current===room){seatRef.current={token:'',color:d.color};setSeat(seatRef.current);setFlipped(d.color==='b');update(d.state,d.syncedAt)}}).catch(()=>{});return()=>{stop=true}},[account,room,seat,game?.guestMatch]);
 useEffect(()=>{const online=()=>setRefresh(n=>n+1);const back=()=>{const target=parseAppRoute(location.search);routePop.current=true;setReplay(null);if(hasActiveSeat(gameRef.current,seatRef.current)&&target.room!==activeRoom.current){setSection(target.section==='play'?'home':target.section)}else{if(target.room!==activeRoom.current){if(target.room)openRoom(target.room,target.join,true);else{activeRoom.current='';setRoom('');setGame(null);gameRef.current=null;seatRef.current=null;setSeat(null)}}setSection(target.section)}if(target.section==='team-room'){setTeamRoom(target.team);setSecretKing(target.secretKing)}setTournamentId(target.tournament);setProfileId(target.profile);setMessagePeer(target.peer)};window.addEventListener('online',online);window.addEventListener('popstate',back);return()=>{window.removeEventListener('online',online);window.removeEventListener('popstate',back)}},[]);
 const sceneQueue=useRef<Scene[]>([]);
 const closeScene=useCallback(()=>setAnimation(sceneQueue.current.shift()||null),[]);
 useEffect(()=>{sceneQueue.current=[]},[room]);
 const refreshClock=useCallback(()=>setRefresh(n=>n+1),[]);
 function update(g:Game,receivedAt=performance.now()){if(activeRoom.current&&g.id!==activeRoom.current)return;
  if(seatRef.current&&g.joined){try{if(!g.result&&!g.clock?.perMove){localStorage.setItem('pharaoh-active-room',g.id);setResumeRoom(g.id)}else if(localStorage.getItem('pharaoh-active-room')===g.id){localStorage.removeItem('pharaoh-active-room');setResumeRoom('')}}catch{}}
  const old=gameRef.current;if(old&&old.id===g.id&&(old.version>g.version||(old.version===g.version&&old.serverNow>g.serverNow)))return;
  if(old?.id===g.id&&(g.round||1)>(old.round||1)&&seatRef.current){const odd=((g.round||1)-(old.round||1))%2;const next={...seatRef.current,color:(odd?(seatRef.current.color==='w'?'b':'w'):seatRef.current.color) as Color};persist(g.id,next)}
  if(seatRef.current&&hapticView.current.section==='play'&&hapticView.current.reviewPly===null&&isNewMove(old,g))moveHaptic(preferencesRef.current.haptics);
  if(preferencesRef.current.cinematics){const scenes=scenesForUpdate(old,g,seatRef.current?.color||null);if(scenes.length){sceneQueue.current=scenes.slice(1);setAnimation(scenes[0])}}
  if(!old||old.version!==g.version||old.result!==g.result){if(seatRef.current)remember(g,seatRef.current?.color)}if(old&&old.id===g.id){const ending=!old.result&&g.result?soundForGameEnd(g.result,seatRef.current?.color||null):null;if(ending)playSound(ending);else if((old.round||1)===(g.round||1)&&g.history.length>old.history.length)moveSound(g);else if(!g.result&&(!old.joined&&g.joined||(old.round||1)!==(g.round||1)))playSound('start')}if(old&&((g.round||1)!==(old.round||1))){setReviewPly(null);setAnimation(null);setOptimistic(null);setSelected(null);setPromotion(null);setMobilePanel(null);setPlanning(false)}if(old?.version!==g.version)setSelected(current=>retainSelection(current,old?projectPremoves(old,premoveRef.current):null,projectPremoves(g,premoveRef.current),seatRef.current?.color||null));gameRef.current=g;setGame(g);setLockedRoom(false);setSyncedAt(receivedAt);
 }
 async function api(body:Record<string,unknown>){
  if(body.action==='create'&&!await refreshAccount()){setShowAccount(true);throw Error(t('سجّل الدخول'))}
  const start=performance.now();
  return withRequestTimeout(12000,async signal=>{
   const res=await fetch('/api/game',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({presence:true,...body}),signal});
   const d=await res.json() as {state:Game;token:string;color:Color;error?:string;syncedAt:number};
   d.syncedAt=performance.now()-(performance.now()-start)/2;
   if(res.status===401&&body.action!=='identify'){setShowAccount(true);void refreshAccount().catch(()=>{})}
   if(!res.ok)throw Error(d.error||t("تعذر الاتصال"));
   return d;
  });
 }
 function persist(id:string,s:Seat){seatRef.current=s;setSeat(s);setFlipped(s.color==='b');try{sessionStorage.setItem('pharaoh-'+id,JSON.stringify(s));localStorage.setItem('pharaoh-'+id,JSON.stringify(s));localStorage.setItem('pharaoh-name',name)}catch{}}

 useEffect(()=>{if(!room||!preferences.cinematics||rewardSkin!=='sculpted')return;const images=['victory','queen','vizier'].map(kind=>{const image=new Image();image.src='/cinematics/sculpted-'+kind+'-v3.png';return image});return()=>{for(const image of images)image.onload=null}},[room,preferences.cinematics,rewardSkin]);
 // Warm the small capture clips while the game is open, before a capture occurs.
 useEffect(()=>{
  if(!room||!preferences.cinematics||(game?.clock?.initialMs||0)<600000)return;
  const clips=['w','b'].map(color=>{const clip=document.createElement('video');clip.preload='auto';clip.muted=true;clip.src='/cinematics/royal-capture-'+color+'-v4.mp4';clip.load();return clip});
  return()=>{for(const clip of clips){clip.removeAttribute('src');clip.load()}};
 },[room,preferences.cinematics,game?.clock?.initialMs]);
 function roomUrl(id:string){return siteOrigin()+'/?room='+id+'&join=1'}
 useEffect(()=>{mounted.current=true;try{setResumeRoom(localStorage.getItem('pharaoh-active-room')||'');setName(localStorage.getItem('pharaoh-name')||'')}catch{}const p=new URLSearchParams(location.search),id=p.get('room');if(id){activeRoom.current=id;setRoom(id);setLoading(true);setShareUrl(roomUrl(id));let saved:string|null=null;try{saved=sessionStorage.getItem('pharaoh-'+id)||(p.get('join')!=='1'?localStorage.getItem('pharaoh-'+id):null)}catch{}if(saved){try{const s=JSON.parse(saved);api({action:'identify',room:id,token:s.token}).then(d=>{if(mounted.current){seatRef.current={token:s.token,color:d.color};setSeat(seatRef.current);remember(d.state,d.color);setFlipped(d.color==='b');update(d.state,d.syncedAt)}}).catch(()=>{})}catch{}}}return()=>{mounted.current=false}},[]);
 useEffect(()=>{
  if(!room)return;
  let cancelled=false,failures=0,timer:ReturnType<typeof setTimeout>;
  const controller=new AbortController();
  const streamFresh=()=>streamLast.current>0&&performance.now()-streamLast.current<6500;
  async function poll(force=false){
   try{
    if(!force&&streamFresh())return;
    const start=performance.now(),current=gameRef.current;
    const version=current?.id===room?'&version='+current.version:'';
    const [res,d]=await withRequestTimeout(10000,async signal=>{
     const response=await fetch('/api/game?room='+encodeURIComponent(room)+version,{cache:'no-store',headers:seatRef.current?.token?{Authorization:'Bearer '+seatRef.current.token}:{},signal});
     return [response,await response.json() as Game&{error?:string;unchanged?:boolean;locked?:boolean}] as const;
    },controller.signal);
    if(cancelled)return;
    if(d.locked){setLockedRoom(true);setConnection('');return}
    if(!res.ok)throw Error(d.error||t('تعذر الاتصال'));
    failures=0;
    const received=performance.now()-(performance.now()-start)/2;
    if(d.unchanged&&gameRef.current){const prev=gameRef.current;if(prev.id===room&&prev.version===d.version)update({...prev,clock:d.clock,serverNow:d.serverNow,result:d.result===undefined?prev.result:d.result},received)}
    else update(d,received);
    setConnection('');
   }catch{
    if(!cancelled&&!streamFresh()&&++failures>=2)setConnection(t('انقطع الاتصال، بنحاول نرجع…'));
   }finally{
    if(!cancelled){
     setLoading(false);
     const delay=streamFresh()?1000:failures?Math.min(8000,500*2**failures):document.hidden?5000:gameRef.current?.result?3500:!gameRef.current?.joined?1300:gameRef.current.turn===seat?.color?850:400;
     timer=setTimeout(poll,delay);
    }
   }
  }
  void poll(true);
  return()=>{cancelled=true;controller.abort();clearTimeout(timer)};
 },[room,seat?.color,refresh]);
 const [spectators,setSpectators]=useState<{room:string;count:number}|null>(null);
 const spectatorBrowser=useRef('');
 const onMatchScreen=section==='play';
 useEffect(()=>{
  streamLast.current=0;
  setSpectators(null);
  if(!room||lockedRoom||!pageVisible||typeof EventSource==='undefined')return;
  if(!spectatorBrowser.current){
   spectatorBrowser.current=crypto.randomUUID();
   try{
    const saved=localStorage.getItem('pharchess-viewer');
    if(saved&&/^[a-f0-9-]{36}$/.test(saved))spectatorBrowser.current=saved;
    else localStorage.setItem('pharchess-viewer',spectatorBrowser.current);
   }catch{}
  }
  const viewer=onMatchScreen?'&viewer='+(seat?'':spectatorBrowser.current):'';
  let stopped=false,failures=0,events:EventSource|undefined,timer:ReturnType<typeof setTimeout>;
  function connect(){
   const source=new EventSource('/api/watch?room='+encodeURIComponent(room)+viewer);
   events=source;
   source.addEventListener('spectators',event=>{
    const count=Number(event.data);
    if(!stopped&&events===source&&Number.isSafeInteger(count)&&count>=0)setSpectators(previous=>previous?.room===room&&previous.count===count?previous:{room,count});
   });
   source.addEventListener('missing',()=>source.close());
   source.onerror=()=>{
    source.close();
    if(stopped||events!==source)return;
    const delay=Math.min(8000,800*2**Math.min(failures++,4));
    timer=setTimeout(connect,delay+Math.random()*250);
   };
   source.onmessage=e=>{
    if(stopped||events!==source)return;
    try{
     const d=JSON.parse(e.data) as Game&{unchanged?:boolean};
     streamLast.current=performance.now();
     failures=0;
     if(d.unchanged&&gameRef.current?.id===room){const prev=gameRef.current;if(prev.version===d.version)update({...prev,clock:d.clock,serverNow:d.serverNow,result:d.result===undefined?prev.result:d.result})}
     else if(d.id===room)update(d);
     setConnection('');
    }catch{}
   };
  }
  connect();
  return()=>{stopped=true;clearTimeout(timer);events?.close()};
 },[room,pageVisible,lockedRoom,onMatchScreen,!!seat]);
 async function enter(action:'create'|'join',id?:string){if(hasActiveSeat(gameRef.current,seatRef.current)){setToast('كمّل مباراتك الحالية الأول');setSection('play');return}if(requestBusy.current)return;requestBusy.current=true;setBusy(true);setError('');try{const d=await api({action,name,room:id,seconds:timeChoice==='custom'?customMinutes*60:Number(timeChoice),increment:timeChoice==='0'||Number(timeChoice)>=86400?0:Number(increment),visibility,color:startColor,password:action==='create'?roomPassword:undefined});if(action==='create'&&inviteTarget){try{await post('/api/social',{action:'invite',room:d.state.id,...inviteTarget});setInviteTarget(null);socialChanged();setToast('تم إرسال التحدّي')}catch(e){await api({action:'cancel',room:d.state.id,token:d.token,version:d.state.version});throw e}}setSection('play');setReviewPly(null);activeRoom.current=d.state.id;persist(d.state.id,{token:d.token,color:d.color});update(d.state,d.syncedAt);setRoom(d.state.id);setShareUrl(roomUrl(d.state.id));history.replaceState(null,'','/?room='+d.state.id)}catch(e){setError(e instanceof Error?e.message:t("تعذر الاتصال"))}finally{requestBusy.current=false;setBusy(false)}}
 async function act(action:string,more:Record<string,unknown>={},fromPremove=false){armSound();
  const g=gameRef.current;if(!g||!seat||requestBusy.current)return;if(!fromPremove&&['move','resign','abort','cancel','rematch'].includes(action))clearPremove();requestBusy.current=true;setBusy(true);setError('');
  if(action==='move'){try{const c=new Chess(g.fen);const m=c.move({from:String(more.from),to:String(more.to),promotion:typeof more.promotion==='string'?more.promotion:undefined});setOptimistic({...g,fen:c.fen(),board:c.board().flat().filter(Boolean) as Man[],turn:c.turn(),check:c.isCheck(),history:[...g.history,m.san],legal:c.moves({verbose:true}).map(x=>({from:x.from,to:x.to,promotion:x.promotion||null})),last:{from:m.from,to:m.to,captured:m.captured||null,color:m.color}});setSelected(null);setPromotion(null)}catch{clearPremove();requestBusy.current=false;setBusy(false);return}}
  try{const d=await api({action,room:g.id,token:seat.token,version:g.version,...more});update(d.state,d.syncedAt);setPromotion(null);setConfirmResign(false)}catch(e){if(action==='move')clearPremove(true);setError(e instanceof TypeError||e instanceof Error&&e.name==='TimeoutError'?t("انقطع الاتصال، بنحاول نرجع…"):e instanceof Error?e.message:t("تعذر الاتصال"));setRefresh(n=>n+1)}finally{requestBusy.current=false;setBusy(false);setOptimistic(null)}
 }
 // Fit the board and center the player strips in the available mobile space.
 const [matchDisplay,setMatchDisplay]=useState<'normal'|'theater'|'focus'>('normal');
 const displayMode=matchDisplay==='focus'&&(!game?.joined||game.draw||game.result||connection||error)?'theater':matchDisplay;
 useEffect(()=>{setMatchDisplay('normal')},[section,room]);
 useEffect(()=>{
  if(matchDisplay==='normal')return;
  const desktop=window.matchMedia('(min-width:721px)');
  const reset=()=>setMatchDisplay('normal');
  const escape=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&!event.defaultPrevented&&!document.querySelector('[aria-modal="true"],dialog[open]'))reset();
  };
  desktop.addEventListener('change',reset);
  window.addEventListener('keydown',escape);
  return()=>{desktop.removeEventListener('change',reset);window.removeEventListener('keydown',escape)};
 },[matchDisplay]);
 useLayoutEffect(()=>{
  const frame=boardFrame.current;if(!frame||!(section==='team-room'?teamPlaying:room&&section==='play'))return;
  window.scrollTo({top:0,behavior:'instant'});
  let raf=0;
  let anchor:{width:number;size:number;top:number;height:number;space:number}|undefined;
  const measure=()=>{
   // Do not reflow the board while Safari magnifies the visual viewport.
   if((window.visualViewport?.scale||1)>1.01)return;
   const mobile=window.innerWidth<=720;
   const viewport=frame.querySelector<HTMLElement>('.board-viewport');if(!viewport)return;
   const style=getComputedStyle(frame),bounds=frame.getBoundingClientRect();
   const shortLandscape=!mobile&&window.innerHeight<=520;
   const sidePlayers=shortLandscape;
   // SVG ornaments have no offsetHeight. Reading their actual bounds also
   // ignores display:none elements without poisoning the size with NaN.
   // Avoid rounding the frame and board to different integer pixels.
   const chrome=mobile?Math.round(bounds.height-viewport.getBoundingClientRect().height):sidePlayers?Array.from(frame.children).filter(el=>el!==viewport&&!el.classList.contains('player-bar')).reduce((total,el)=>total+el.getBoundingClientRect().height,0):frame.offsetHeight-viewport.offsetHeight;
   const width=frame.clientWidth-parseFloat(style.paddingLeft)-parseFloat(style.paddingRight)-(sidePlayers?136:0);
   const viewportHeight=window.visualViewport?.height||window.innerHeight;
   const toolbar=mobile?frame.parentElement?.querySelector('.match-mobile-toolbar')?.getBoundingClientRect():null;
   const bottom=toolbar?.height?Math.min(viewportHeight,toolbar.top):viewportHeight;
   const top=bounds.top+(mobile?(window.scrollY||0):0)-(mobile?(parseFloat(style.marginBlockStart)||0):0);
   const available=bottom-Math.max(0,top);
   const size=Math.max(80,Math.floor(Math.min(width,available-chrome-12)));
   frame.style.setProperty('--match-board-size',size+'px');
   if(mobile){
    // Browser bars can change height during touch. Keep the current position
    // while the same square still fits, but always allow rotation or shrinkage.
    const space=Math.max(0,Math.floor((available-chrome-size)/2));
    if(!anchor||anchor.width!==width||anchor.size!==size||anchor.top!==Math.round(top)||
       Math.abs(anchor.height-viewportHeight)>110||anchor.space>2*space){
     anchor={width,size,top:Math.round(top),height:viewportHeight,space};
    }
    frame.style.setProperty('--match-mobile-space',anchor.space+'px');
   }else frame.style.removeProperty('--match-mobile-space');
   if(!mobile&&frame.parentElement)frame.parentElement.style.setProperty('--match-available-height',Math.max(100,Math.floor((window.visualViewport?.height||window.innerHeight)-bounds.top-8))+'px');
  };
  const fit=()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(measure)};
  // Commit the initial dimensions before the first painted board.
  measure();
  const observer=new ResizeObserver(fit);observer.observe(frame);
  frame.querySelectorAll('.player-bar').forEach(el=>observer.observe(el));
  document.querySelectorAll('.platform-workspace,.match-mobile-toolbar,.mobile-match-status,.top,.social-notice,.presence-status,.rematch-notice,.tournament-notices').forEach(el=>observer.observe(el));
  window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);
  window.addEventListener('pageshow',fit);
  return()=>{cancelAnimationFrame(raf);observer.disconnect();window.removeEventListener('resize',fit);window.visualViewport?.removeEventListener('resize',fit);window.removeEventListener('pageshow',fit)};
 },[room,section,!!game,teamPlaying,language,displayMode]);
 const waitingForTurn=!!game&&!!seat&&(!game.joined||game.turn!==seat.color);
 const plannedGame=useMemo(()=>game&&waitingForTurn?projectPremoves(game,premove):game,[game,premove,waitingForTurn]);
 const inputTargets=useMemo(()=>plannedGame&&seat?(waitingForTurn?premoveMoves(plannedGame,seat.color):plannedGame.legal):[],[plannedGame,waitingForTurn,seat?.color]);
 function attempt(from:string,to:string,promote?:string){
  const g=gameRef.current,s=seatRef.current;if(!g||!s||g.result||requestBusy.current||busy||animation||reviewPly!==null||g.sceneUntil>g.serverNow)return;
  const waiting=!g.joined||g.turn!==s.color,projected=waiting?projectPremoves(g,premoveRef.current):g,candidates=waiting?premoveMoves(projected,s.color):g.legal;
  const options=candidates.filter(m=>m.from===from&&m.to===to);
  if(!options.length){playSound('invalid');setSelected(null);setPromotion(null);return}
  if(options.some(m=>m.promotion)&&!promote){setPromotion({from,to});return}
  if(!options.some(m=>(m.promotion||undefined)===promote)){setPromotion(null);return}
  setSelected(null);setPromotion(null);
  if(waiting){const piece=projected.board.find(p=>p.square===from&&p.color===s.color);if(piece){const moves=premoveRef.current;queuePremove([...moves,{room:g.id,round:g.round||1,color:s.color,piece:piece.type,from,to,promotion:promote,ply:g.history.length+(g.turn===s.color?0:1)+moves.length*2}]);playSound('premove')}}
  else act('move',{from,to,...(promote?{promotion:promote}:{})});
 }
 function pick(sq:string){
  const g=gameRef.current,s=seatRef.current;if(!g||!s||g.result||requestBusy.current||busy||animation||reviewPly!==null||g.sceneUntil>g.serverNow)return;
  const projected=projectPremoves(g,premoveRef.current),p=projected.board.find(p=>p.square===sq);
  if(selected===sq){setSelected(null);return}
  const candidates=(!g.joined||g.turn!==s.color)?premoveMoves(projected,s.color):g.legal;
  if(selected&&candidates.some(m=>m.from===selected&&m.to===sq)){attempt(selected,sq);return}
  if(p?.color!==s.color){clearPremove(true);setPromotion(null)}setSelected(p?.color===s.color?sq:null);
 }
 useEffect(()=>{
  const pending=premoveRef.current[0];if(!pending)return;
  if(!game||!seat||reviewPly!==null){clearPremove();return}
  if(busy||requestBusy.current)return;
  const decision=resolvePremove(game,pending,seat.color);
  if(decision==='cancel'){clearPremove(true);return}
  if(decision!=='ready'||busy||requestBusy.current||animation||dragActive||promotion)return;
  // Consume before dispatch: duplicate stream/poll snapshots cannot send it twice.
  queuePremove(premoveRef.current.slice(1));act('move',{from:pending.from,to:pending.to,...(pending.promotion?{promotion:pending.promotion}:{})},true);
 },[game,seat,premove,busy,animation,dragActive,promotion,reviewPly]);
 useEffect(()=>{if(!premove.length)return;const cancel=(e:PointerEvent)=>{if(!(e.target instanceof Element)||!e.target.closest(e.button===2?'.board':'.board,.modal')){clearPremove(true);setSelected(null);setPromotion(null)}};document.addEventListener('pointerdown',cancel,true);return()=>document.removeEventListener('pointerdown',cancel,true)},[premove,clearPremove]);
 useEffect(()=>{clearPremove();setDragActive(false)},[room,seat?.color,clearPremove]);
 useEffect(()=>{const cancel=(e:KeyboardEvent)=>{if(e.key==='Escape')clearPremove(true)};document.addEventListener('keydown',cancel);return()=>document.removeEventListener('keydown',cancel)},[clearPremove]);
 function openRoom(id:string,joinOnly=false,fromHistory=false){if(hasActiveSeat(gameRef.current,seatRef.current)&&id!==activeRoom.current){setToast('كمّل مباراتك الحالية الأول');setSection('play');return}setLockedRoom(false);setUnlockPassword('');if(id===room&&game){setSection('play');setReviewPly(null);return}activeRoom.current=id;setSection('play');setRoom(id);setGame(null);gameRef.current=null;seatRef.current=null;setSeat(null);setReviewPly(null);setSelected(null);setLoading(true);setError('');setShareUrl(roomUrl(id));if(fromHistory)routePop.current=true;let saved:string|null=null;try{saved=sessionStorage.getItem('pharaoh-'+id)||(!joinOnly?localStorage.getItem('pharaoh-'+id):null)}catch{}if(saved)try{const v=JSON.parse(saved);api({action:'identify',room:id,token:v.token}).then(d=>{if(activeRoom.current!==id)return;seatRef.current={token:v.token,color:d.color};setSeat(seatRef.current);remember(d.state,d.color);setFlipped(d.color==='b');update(d.state,d.syncedAt)}).catch(()=>{})}catch{}}
 function goCode(e:React.FormEvent){
  e.preventDefault();
  let id=code.trim().toLowerCase(),privateRoom=id;
  try{
   const url=new URL(id,location.origin);
   privateRoom=url.searchParams.get('team')||(url.pathname==='/team-room'?url.searchParams.get('room'):'')||privateRoom;
   id=url.searchParams.get('room')||id;
  }catch{}
  if(/^[a-f0-9]{32}$/.test(privateRoom)){if(hasActiveSeat(gameRef.current,seatRef.current)||teamLive){setToast('كمّل مباراتك الحالية الأول');return}setTeamRoom(privateRoom);setSection('team-room');setError('');return}
  if(!/^[a-f0-9]{12}$/.test(id)){setError(t("اكتب كود الغرفة المكوّن من ١٢ حرف ورقم، أو الصق رابط الدعوة"));return}
  openRoom(id);
 }
 async function friendChallenge(target:string,options:ChallengeSettings){if(hasActiveSeat(gameRef.current,seatRef.current))throw Error(t('كمّل مباراتك الحالية الأول'));if(requestBusy.current)throw Error(t('جاري الإرسال…'));requestBusy.current=true;try{const d=await api({action:'create',name:account?.displayName||name,...options,visibility:'private'});try{await post('/api/social',{action:'invite',target,room:d.state.id})}catch(e){await api({action:'cancel',room:d.state.id,token:d.token,version:d.state.version});throw e}activeRoom.current=d.state.id;persist(d.state.id,{token:d.token,color:d.color});setRoom(d.state.id);gameRef.current=null;setReviewPly(null);setAnimation(null);update(d.state,d.syncedAt);setShareUrl(roomUrl(d.state.id));setSection('play');socialChanged();setToast('تم إرسال التحدّي')}finally{requestBusy.current=false}}
 async function acceptFriendChallenge(id:string){
  if(/^[a-f0-9]{32}$/.test(id)){
   if(teamLive&&teamRoom!==id||hasActiveSeat(gameRef.current,seatRef.current)){setToast('كمّل مباراتك الحالية الأول');return}
   setReplay(null);setTeamRoom(id);setSection('team-room');return;
  }
  if(hasActiveSeat(gameRef.current,seatRef.current)){setToast('كمّل مباراتك الحالية الأول');return}if(requestBusy.current)return;requestBusy.current=true;setBusy(true);try{const d=await api({action:'join',room:id,name:account?.displayName||name});activeRoom.current=id;persist(id,{token:d.token,color:d.color});setRoom(id);gameRef.current=null;setReviewPly(null);setAnimation(null);update(d.state,d.syncedAt);setShareUrl(roomUrl(id));setSection('play');socialChanged()}catch(e){setToast((e as Error).message)}finally{requestBusy.current=false;setBusy(false)}}

 useEffect(()=>{setPlayerProfiles({});setPlayerCountries({});setOpponentProfile('');if(!room)return;let active=true;fetch('/api/profile?room='+encodeURIComponent(room),{cache:'no-store',headers:seatRef.current?.token?{Authorization:'Bearer '+seatRef.current.token}:{}}).then(r=>r.json() as Promise<{players?:{color:Color;public_id:string;country?:string}[]}>).then(d=>{if(active){setPlayerProfiles(Object.fromEntries((d.players||[]).map(p=>[p.color,p.public_id])));setPlayerCountries(Object.fromEntries((d.players||[]).map(p=>[p.color,p.country||''])))}}).catch(()=>{});return()=>{active=false}},[room,game?.joined,game?.round,section]);
 function profileWatch(id:string){if(game?.joined&&!game.result&&room!==id){setToast('كمّل مباراتك الحالية الأول');return}setOpponentProfile('');openRoom(id)}
 function profileReview(pgn:string){if(game?.joined&&!game.result){setToast('كمّل مباراتك الحالية الأول');return}setOpponentProfile('');setReplay(pgn)}
 function viewProfile(id:string){setProfileId(id);setSection('profile')}
 function beginChallenge(){if(hasActiveSeat(gameRef.current,seatRef.current)){setToast('كمّل مباراتك الحالية الأول');setSection('play');return}setSection('create-room');setVisibility('public');activeRoom.current='';setRoom('');setGame(null);gameRef.current=null;seatRef.current=null;setSeat(null);setReviewPly(null);history.pushState(null,'','/');setToast('')}
 async function share(){try{const {shareCard}=await import('../components/share-card');if(!await shareCard({title:t("شطرنج الفراعنة"),text:t("تعالى نلعب شطرنج. مستنيك في الغرفة!"),url:shareUrl,fen:game?.fen})){await navigator.clipboard.writeText(shareUrl);setToast(t("اتنسخ رابط الدعوة"))}}catch{setToast(t("انسخ الرابط من الخانة تحت"))}}
 function openPlay(){if(room&&!hasActiveSeat(gameRef.current,seatRef.current))leave();setSection('play')}
 function leave(){if(hasActiveSeat(gameRef.current,seatRef.current)){clearPremove();setMobilePanel(null);setSection('home');return}setLockedRoom(false);setRoomPassword('');setUnlockPassword('');clearPremove();setMobilePanel(null);setSelected(null);setPromotion(null);setAnimation(null);setOptimistic(null);setError('');setToast('');setVisibility('private');setSection('home');activeRoom.current='';setRoom('');setGame(null);gameRef.current=null;seatRef.current=null;setSeat(null);setReviewPly(null);history.pushState(null,'','/')}
 // A backward step shows the position BEFORE the move we highlight.
 const highlightedPly=reviewPly!==null&&staticReplay?.back&&staticReplay.room===game?.id&&
  staticReplay.round===(game?.round||1)&&staticReplay.ply===reviewPly?reviewPly+1:reviewPly;
 const reviewGame=useMemo(()=>{
  if(!game||reviewPly===null)return null;
  const c=new Chess(),history=game.history.slice(0,reviewPly);
  let last=null;
  for(const san of history)last=c.move(san);
  if(highlightedPly!==reviewPly&&game.history[reviewPly]){
   last=c.move(game.history[reviewPly]);
   c.undo();
  }
  return {...game,history,fen:c.fen(),board:c.board().flat().filter(Boolean) as Man[],turn:c.turn(),check:c.isCheck(),legal:[],
   last:last?{from:last.from,to:last.to,captured:last.captured||null,color:last.color}:null};
 },[game,reviewPly,highlightedPly]);
 useEffect(()=>{const keys=(e:KeyboardEvent)=>{if(e.defaultPrevented||replay||!game||!room||section!=='play'||(e.target as HTMLElement).closest('input,textarea,select,.board,[role=dialog]'))return;if(e.key==='ArrowLeft'){replayMove(Math.max(0,(reviewPly??game.history.length)-1),true);e.preventDefault()}if(e.key==='ArrowRight'){replayMove(reviewPly===null||reviewPly>=game.history.length-1?null:reviewPly+1);e.preventDefault()}};document.addEventListener('keydown',keys);return()=>document.removeEventListener('keydown',keys)},[game?.history,room,section,reviewPly,replay,staticReplay]);
 function fullScreen(){if(document.fullscreenElement){document.exitFullscreen().catch(()=>{});return}document.documentElement.requestFullscreen().catch(()=>setToast(t("المتصفح مش بيدعم ملء الشاشة هنا")))}
 const bottom:Color=flipped?'b':'w',top:Color=bottom==='w'?'b':'w';
 const abortAvailable=!!seat&&!!game?.canAbort?.[seat.color];
 function title(){if(optimistic&&busy)return t("جاري تأكيد النقلة…");if(!game)return loading?t("بنفتح الغرفة…"):t("الغرفة مش متاحة");if(game.result){if(game.result==='cancelled')return t("الغرفة اتقفلت");if(game.result.startsWith('white-win'))return t("اللاعب الأبيض انتصر");if(game.result.startsWith('black-win'))return t("اللاعب الأسود انتصر");return t("انتهت المباراة بالتعادل")}if(!game.joined)return t("مستنيين الملك التاني");return (game.check?t("كش! "):'')+(seat?(game.turn===seat.color?t("دورك تلعب"):t("دور صاحبك")):t("دور ")+t(colorName(game.turn)))}
 const resultDetails:Record<string,string>={stalemate:t("تعادل بالخنق"),repetition:t("تكرار الوضع ٣ مرات"),material:t("قطع غير كافية للكش مات"),fifty:t("قاعدة الـ٥٠ نقلة"),'white-win-no-show':t('فوز بسبب غياب الخصم'),'black-win-no-show':t('فوز بسبب غياب الخصم'),'white-win-disconnect':t('الأسود خسر بانقطاع الاتصال'),'black-win-disconnect':t('الأبيض خسر بانقطاع الاتصال'),'white-win-time':t("وقت الأسود خلص"),'black-win-time':t("وقت الأبيض خلص"),'timeout-material':t("الوقت خلص، والخصم لا يملك قطعًا تكفي للمات"),agreement:t("تعادل باتفاق اللاعبين"),'white-win':t("كش مات"),'black-win':t("كش مات"),'white-win-resign':t("الأسود انسحب"),'black-win-resign':t("الأبيض انسحب")};
 const rematchNotice=room&&game?.result&&seat&&game.rematch.length>0&&<div className="rematch-notice" role="status">{game.rematch.includes(seat.color)?<><span>{t('طلب الجولة الجديدة اتبعت. مستني موافقة خصمك.')}</span><button className="ghost-btn" disabled={busy} onClick={()=>act('cancel-rematch')}>{t('إلغاء الطلب')}</button></>:<><span>{t('خصمك بيطلب جولة جديدة معاك')}</span><button className="gold-btn" disabled={busy} onClick={()=>{setSection('play');act('rematch')}}>{t('وافق على جولة تانية')}</button><button className="ghost-btn" disabled={busy} onClick={()=>act('decline-rematch')}>{t('مش دلوقتي')}</button></>}</div>;
 function player(c:Color,position:string){
  const name=game?.names[c]||t("في انتظار لاعب…");
  const score=game?.seriesScore;
  const result=!seat?game?.result:null;
  const winner=result?.startsWith('white-win')?'w':result?.startsWith('black-win')?'b':null;
  const resultLabel=winner===c?t('الفائز'):result&&!winner&&position==='bottom'?title():null;
  return <div className={'player-bar '+position}>
   <span className="avatar player-portrait"><PlayerAvatar player={playerProfiles[c]} color={c}/></span>
   <div className="player-info match-player-details">
    <div className="match-player-summary">
    <div className="match-player-identity">
     {playerProfiles[c]?<button className="player-profile-link match-player-name" onClick={()=>setOpponentProfile(playerProfiles[c]!)} aria-label={t('بروفايل اللاعب')+' '+name} title={name}>{name}</button>:<bdi className="match-player-name" title={name}>{name}</bdi>}
     <WinnerBadge player={playerProfiles[c]}/>
     <BotBadge computer={game?.computers?.[c]}/>
     {position==='bottom'&&game?.joined&&!game.result&&spectators?.room===room&&spectators.count>0&&<span className="match-spectators" title={t('عدد المشاهدين')} aria-label={t('عدد المشاهدين')+' '+spectators.count}><Eye size={15} aria-hidden="true"/><bdi>{new Intl.NumberFormat(language).format(spectators.count)}</bdi></span>}{position==='bottom'&&game?.guestMatch&&<small>{t('مباراة ودية')}</small>}
    </div>
    {(playerCountries[c]||playerRatings[c])&&<div className="match-player-meta">
     <CountryFlag code={playerCountries[c]}/>
     {playerRatings[c]&&<PlayerRating value={playerRatings[c]!} finished={!!game?.result}/>}
    </div>}
    <span className="match-player-title"><WinnerTitle player={playerProfiles[c]}/></span>
    <span data-presence-color={c}/>
    </div>
    <Captures game={reviewGame||game} by={c}/>
   </div>
   {score&&((game?.round||1)>1||score.w+score.b>0)&&<bdi className="match-player-score" title={t('سكور الريماتش')} aria-label={t('سكور الريماتش')+': '+name+' '+score[c]}>{score[c]}</bdi>}
   {position!=='bottom'&&<div className="match-display-tools" dir="ltr">
    {(['theater','focus'] as const).map(mode=>{
     const active=mode===matchDisplay;
     const Icon=active?X:mode==='focus'?Scan:RectangleHorizontal;
     const label=active?(language==='ar'?'العودة للوضع العادي':language==='fr'?'Affichage normal':'Normal view')+' (Esc)'
      :mode==='focus'?(language==='ar'?'وضع التركيز':language==='fr'?'Mode concentration':'Focus mode')
      :(language==='ar'?'وضع المسرح':language==='fr'?'Mode cinéma':'Theater mode');
     return <button type="button" key={mode} title={label} aria-label={label} aria-pressed={active}
      disabled={!active&&mode==='focus'&&(!game?.joined||!!game.draw||!!game.result||!!connection||!!error)}
      onClick={()=>setMatchDisplay(active?'normal':mode)}><Icon size={17}/></button>;
    })}
   </div>}
   {position==='bottom'&&canCustomizeRoyals&&<RoyalAppearanceShortcut iconOnly onClick={openRoyalAppearance}/>}
   {position==='bottom'&&(reviewPly!==null||planning)&&<button className="icon-button match-mode-exit" onClick={()=>{if(reviewPly!==null)replayMove(null);setPlanning(false)}} aria-label={t('ارجع للمباراة الحالية')} title={t('ارجع للمباراة الحالية')}><X size={16}/></button>}
   {resultLabel?<span className="match-player-result" role="status" title={title()} aria-label={t('المباراة خلصت')+' · '+(winner?name+' · ':'')+resultLabel}>{resultLabel}
   </span>:<ChessClock clock={game?.clock||null} color={c} syncedAt={syncedAt} onExpire={refreshClock}/>}
  </div>;
 }
 useEffect(()=>{const open=()=>setSection('friends');const message=(event:MessageEvent)=>{if(event.data?.type==='SOCIAL_CHANGED')socialChanged();if(event.data?.type==='OPEN_FRIENDS'){socialChanged();open()}if(event.data?.type==='OPEN_NOTIFICATION'){if(/^\/scheduled-match\?id=[a-f0-9]{32}$/.test(event.data.url)){location.assign(event.data.url);return}const route=parseAppRoute(event.data.url?.split('?')[1]?'?'+event.data.url.split('?')[1]:'');setSection(route.section);setTournamentId(route.tournament);setProfileId(route.profile);setMessagePeer(route.peer)}if(event.data?.type==='OPEN_TOURNAMENT'&&/^[a-f0-9]{16}$/.test(event.data.id))openTournament(event.data.id)};if(new URLSearchParams(location.search).has('auth_error')){setShowAccount(true);setToast('تعذر تسجيل الدخول بجوجل. حاول تاني')}const route=parseAppRoute(location.search);setTeamRoom(route.team);setSecretKing(route.secretKing);setSection(route.section);setTournamentId(route.tournament);setProfileId(route.profile);setMessagePeer(route.peer);setRouteReady(true);if('serviceWorker' in navigator)navigator.serviceWorker.addEventListener('message',message);return()=>{if('serviceWorker' in navigator)navigator.serviceWorker.removeEventListener('message',message)}},[]);
 useEffect(()=>{if(!routeReady)return;const route=parseAppRoute(location.search),next=appRoute(section,room,tournamentId,profileId,route.tournament===tournamentId?route.code:'',{team:teamRoom,secretKing,peer:messagePeer,classic:section==='classics'?new URLSearchParams(location.search).get('classic')||'':'',share:section==='shared'?new URLSearchParams(location.search).get('share')||'':''}),replace=routePop.current;routePop.current=false;if(location.pathname+location.search!==next)history[replace?'replaceState':'pushState'](null,'',next)},[routeReady,section,room,tournamentId,profileId,teamRoom,secretKing,messagePeer]);
 const [playerQuery,setPlayerQuery]=useState('');
 useEffect(()=>{if(section!=='friends')setPlayerQuery('')},[section]);
 useEffect(()=>{if(!routeReady)return;window.scrollTo({top:0,behavior:'instant'});const heading=document.querySelector<HTMLElement>('main h1');if(heading){heading.tabIndex=-1;heading.focus({preventScroll:true})}},[routeReady,section]);
 useEffect(()=>{if(!toast)return;const timer=setTimeout(()=>setToast(''),6500);return()=>clearTimeout(timer)},[toast]);
 useEffect(()=>{const back=(e:Event)=>{if(mobilePanel){setMobilePanel(null);e.preventDefault()}else if(section==='play'&&room){leave();e.preventDefault()}else if(section!=='play'&&section!=='home'){setSection(hasActiveSeat(gameRef.current,seatRef.current)?'home':'play');e.preventDefault()}};window.addEventListener('pharaoh-back',back);return()=>window.removeEventListener('pharaoh-back',back)},[mobilePanel,section,room]);
 useEffect(()=>{if(!teamLive&&!hasActiveSeat(game,seat))return;const protect=(e:BeforeUnloadEvent)=>{e.preventDefault();e.returnValue=''};window.addEventListener('beforeunload',protect);return()=>window.removeEventListener('beforeunload',protect)},[game?.joined,game?.result,seat?.color,teamLive]);
 useEffect(()=>{if(!account)return;const ping=()=>{if(!document.hidden)void fetch('/api/account?activity=1',{cache:'no-store'}).catch(()=>{})};const timer=setInterval(ping,20000);return()=>clearInterval(timer)},[!!account]);
 useEffect(()=>{if(!opponentProfile)return;const previous=document.activeElement as HTMLElement|null,overflow=document.body.style.overflow;document.body.style.overflow='hidden';const key=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpponentProfile('');if(e.key==='Tab'){const controls=Array.from(document.querySelectorAll<HTMLElement>('.opponent-profile-modal button:not(:disabled),.opponent-profile-modal a[href],.opponent-profile-modal select,.opponent-profile-modal input,.opponent-profile-modal textarea,.opponent-profile-modal summary'));const first=controls[0],last=controls.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault()}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault()}}};document.addEventListener('keydown',key);return()=>{document.removeEventListener('keydown',key);document.body.style.overflow=overflow;previous?.focus()}},[opponentProfile]);
 function focusQuickPlay(){
  const quick=document.getElementById('dashboard-quick-play');
  quick?.scrollIntoView({block:'center'});
  quick?.querySelector<HTMLElement>('button:not(:disabled),select')?.focus({preventScroll:true});
 }
 const sidebarLabel=t(sidebarCollapsed?'وسّع القائمة الجانبية':'اطوِ القائمة الجانبية');
 const needsAccount=['create-room','training','custom','messages'].includes(section)||section==='friends'||section==='history'||section==='admin'||section==='profile'&&!profileId;
 const joinRoomForm=<details className="join-room-details"><summary>{t("معاك دعوة؟")}</summary><form className="join-row" onSubmit={goCode}><input aria-label={t("كود الغرفة أو رابط الدعوة")} value={code} onChange={e=>setCode(e.target.value)} placeholder={t("كود الغرفة أو رابطها")} required/><button className="ghost-btn">{t("ادخل")}</button></form></details>;
 const guestJoining=!!game?.guestJoin&&!game.joined&&!game.result&&!seat&&!account;
 function openMessages(peer=''){setReplay(null);setMessagePeer(peer);setSection('messages')}
 const unreadMessages=social?.unreadMessages||0;
 const inMatch=!!room&&!guestJoining&&section==='play'||section==='team-room'&&teamPlaying;
 const sessionNotice=<section className='platform-panel' role='status'><p>{t(accountStatus==='checking'?'جاري التحقق من الحساب…':accountStatus==='error'?'تعذر الاتصال. حاول تاني':'سجّل الدخول')}</p>{accountStatus!=='checking'&&<button className='gold-btn' onClick={()=>{if(accountStatus==='guest')setShowAccount(true);else void refreshAccount().catch(()=>{})}}>{t(accountStatus==='guest'?'سجّل الدخول':'إعادة المحاولة')}</button>}</section>;
 const displaySet=!sculpturesReady&&['egyptian','sculpted'].includes(rewardSkin)?'classic':rewardSkin;
 const flatSet=['classic','glacier','kyoto','regent'].includes(rewardSkin);
 return <BoardSound.Provider value={playSound}><PieceStyleContext.Provider value={displaySet}><BoardAccess.Provider value={{theme:activeTheme,boards:benefits?.availableBoards,sets:benefits?.available}}><RoyalAppearanceContext.Provider value={preferences.royalAppearance}><main data-match-display={inMatch&&section==='play'?displayMode:undefined} lang={language} dir={language==='ar'?'rtl':'ltr'} data-sidebar-collapsed={sidebarCollapsed} className={'shell platform-shell section-'+section+(inMatch?' match-screen':'')+(preferences.contrast?' high-contrast':'')} style={{'--light-square':boardPalette(activeTheme).light,'--dark-square':boardPalette(activeTheme).dark} as CSSProperties} data-reward-skin={['play','training','custom','team-room'].includes(section)?(['gold','lapis','bronze'].includes(rewardSkin)?rewardSkin:undefined):undefined} data-board-theme={activeTheme} data-piece-style={displaySet}><aside className="platform-sidebar" dir={language==='ar'?'rtl':'ltr'}><div className="sidebar-heading"><button className="side-brand" aria-label={t("الصفحة الرئيسية")} onClick={leave}><img className="brand-logo" src="/icons/tut-icon-192.png" alt="" width={40} height={40}/><span>PharChess<small>{t("شطرنج الفراعنة")}</small></span></button><button className="sidebar-toggle icon-button" type="button" aria-label={sidebarLabel} title={sidebarLabel} aria-expanded={!sidebarCollapsed} aria-controls="platform-sidebar-navigation" onClick={toggleSidebar}><PanelRight size={20} aria-hidden="true"/></button></div><nav id="platform-sidebar-navigation" aria-label={t("أقسام الموقع")}><div className="site-nav-groups">{navigationGroups.map(({title,items})=><section className="site-nav-group" key={title}><h2>{t(title)}</h2>{items.map(([key,message,Icon])=>{const label=t(message),selected=key==='play'?['play','matchmaking','create-room','team-room'].includes(section):section===key;return <button key={key} className={'platform-nav-item'+(selected?' active':'')} aria-current={selected?'page':undefined} aria-label={label} title={sidebarCollapsed?label:undefined} onClick={()=>{if(key==='play'){openPlay();return}setReplay(null);if(key==='tournaments')setTournamentId('');if(key==='profile')setProfileId('');if(key==='messages')setMessagePeer('');setSection(key)}}><Icon size={19}/><span>{label}</span></button>})}</section>)}</div>{account?.isAdmin&&<button className={'platform-nav-item'+(section==='admin'?' active':'')} aria-current={section==='admin'?'page':undefined} aria-label={t('إدارة الموقع')} title={sidebarCollapsed?t('إدارة الموقع'):undefined} onClick={()=>setSection('admin')}><Shield size={19}/><span>{t('إدارة الموقع')}</span></button>}</nav><div className="sidebar-bottom"><span className="secular-glyph" aria-hidden="true">◇</span><p>{t("طابع مصري.")}<br/>{t("شطرنج كلاسيكي.")}</p><small>{t("لعب بين الناس")}</small></div></aside><div className="platform-workspace" dir={language==='ar'?'rtl':'ltr'}><header className="top" dir={!inMatch&&language==='ar'?'rtl':'ltr'}><div className="brand"><div className="brand-mark"><img className="brand-logo" src="/icons/tut-icon-192.png" alt="PharChess" width={40} height={40}/></div><div><b>{t("شطرنج الفراعنة")}</b><small dir="ltr">PHARAOH CHESS</small></div></div><span className="top-note">{t("تحدّي بين الملوك، من أي مكان")}</span>{!inMatch&&!replay&&<DashboardSearch onSelect={destination=>{if(destination==='messages')openMessages();else setSection(destination)}} onPlayer={query=>{setPlayerQuery(query);setSection('friends')}}/>}<div className="header-actions" dir="ltr">{account&&!inMatch&&<OnlineFriendsMenu onWatch={id=>openRoom(id)} onMessage={openMessages} social={social} onFriends={()=>setSection('friends')} onProfile={viewProfile} onChallenge={friendChallenge}/>} {account&&!inMatch&&<button className="icon-button dm-header-button" aria-label={t('الرسائل')+(unreadMessages?' · '+unreadMessages+' '+t('رسائل غير مقروءة'):'')} title={t('الرسائل')} onClick={()=>openMessages()}><MessageSquare size={18}/>{unreadMessages>0&&<span className="dm-header-count" aria-hidden="true">{unreadMessages>99?'99+':unreadMessages}</span>}</button>}{!inMatch&&<NotificationInbox key={account?.displayName} signedIn={!!account} onOpen={url=>{if(/^\/scheduled-match\?id=[a-f0-9]{32}$/.test(url)){location.assign(url);return}const route=parseAppRoute(url.includes('?')?'?'+url.split('?')[1]:'');setSection(route.section);setTournamentId(route.tournament);setProfileId(route.profile);setMessagePeer(route.peer)}}/>}<button className="icon-button home-button" onClick={leave} aria-label={t("الصفحة الرئيسية")} title={t("الصفحة الرئيسية")}><HomeIcon size={20}/></button><LanguagePicker compact/><button dir={language==='ar'?'rtl':'ltr'} className="account-button" onClick={()=>setShowAccount(true)} aria-label={t(account?'حساب اللاعب':'سجّل الدخول')}>{t(account?'حسابي':'دخول')}</button><button aria-label={preferences.sound?t("اكتم صوت النقلات"):t("شغّل صوت النقلات")} className="icon-button" onClick={()=>settings({...preferences,sound:!preferences.sound})}>{preferences.sound?<Volume2 size={18}/>:<VolumeX size={18}/>}</button><span className="visitor-avatar">{account?<PlayerAvatar player='me'/>:t('ز')}</span></div></header>{!inMatch&&<ScheduledLiveStrip/>}<TimeOfferDialog search={matchSearch}/><div id="app-status-slot">{(matchSearch.waiting||matchSearch.busy||matchSearch.error)&&(!!replay||!['home','matchmaking'].includes(section))&&<aside className="persistent-search" aria-label={t('البحث عن مباراة')}><span role="status">{t(matchSearch.waiting?'بندور على منافس…':matchSearch.busy?'جاري البحث…':'البحث عن مباراة')} {matchSearch.waiting&&<span>{matchSearch.elapsed}{t(' ث')}</span>}</span>{matchSearch.waiting&&<button className="ghost-btn" disabled={matchSearch.busy} onClick={()=>void matchSearch.cancel()}>{t('إلغاء البحث')}</button>}{matchSearch.error&&<small role="alert">{t(matchSearch.error)}</small>}</aside>}</div><NotificationPrompt eligible={accountStatus==='authenticated'&&section==='home'&&!hasActiveSeat(game,seat)&&!showAccount&&!resumeRoom}/>{!replay&&section!=='shared'&&section!=='classics'&&section!=='play'&&section!=='team-room'&&section!=='home'&&<PlatformNotice/>}{!inMatch&&<><TournamentNotice signedIn={!!account} onOpen={openTournament}/><SocialNotice signedIn={!!account} onOpen={()=>setSection('friends')}/></>}{resumeRoom&&(!room||section!=='play')&&<button className='back-to-match' onClick={()=>openRoom(resumeRoom)}>{t('ارجع لمباراتك')} <ArrowLeft size={16}/></button>}{seat&&game&&<MatchPresence room={room} round={game.round||1} color={seat.color} token={seat.token} active={game.joined} onEnded={refreshClock}/>}{teamRoom&&section!=='team-room'&&<button className='back-to-match' onClick={()=>setSection('team-room')}>{t('ارجع لمباراتك')} <ArrowLeft size={16}/></button>}{section!=='play'&&rematchNotice}{section!=='play'&&room&&hasActiveSeat(game,seat)&&<button className="back-to-match" onClick={()=>setSection('play')}>{t("مباراتك لسه شغالة — ارجع للرقعة")} <ArrowLeft size={16}/></button>}
 {needsAccount&&!accountContentAvailable({user:account})?sessionNotice:replay&&!(game?.joined&&!game.result)?<Replay key={replay} pgn={replay} onClose={()=>setReplay(null)}/>:section==='team-room'?<TeamRoomScreen key={teamRoom} secretKing={secretKing} room={teamRoom} onRoom={setTeamRoom} account={account} accountStatus={accountStatus}
   onSignIn={()=>setShowAccount(true)} onExit={()=>{setTeamLive(false);setTeamRoom('');setSection('home')}} onSettings={()=>setSection('settings')} onGuide={()=>setShowGuide(true)} onReview={setReplay}
   preferences={preferences} boardFrame={boardFrame} onPlaying={setTeamPlaying} onLive={setTeamLive}
   onPremoveSound={playSound} onMove={next=>{moveSound(next);moveHaptic(preferencesRef.current.haptics)}}/>:section==='shared'?<SharedGame/>:section==='classics'?<HistoricGames/>:section==='import-game'?<ImportGame signedIn={!!account} checking={accountStatus==='checking'} onSignIn={()=>setShowAccount(true)}/>:section==='home'?<HomeDashboard onCustom={()=>setSection('custom')} quickPlay={<QuickPlay search={matchSearch} dashboard signedIn={!!account} sessionError={accountStatus==='error'} verifying={accountStatus==='checking'} onVerify={refreshAccount} disabled={hasActiveSeat(game,seat)}/>} signedIn={!!account} name={account?.displayName||''} onPlay={focusQuickPlay} onTraining={()=>setSection('training')} friendsPanel={account?<HomeFriends social={social} onFriends={()=>setSection('friends')} onProfile={viewProfile} onMessage={openMessages} onWatch={openRoom} onChallenge={friendChallenge}/>:null} onSignIn={()=>setShowAccount(true)} onTournaments={()=>openTournament('')} onTournament={openTournament} onOpenGame={openRoom} onAcceptGame={acceptFriendChallenge} onHistory={()=>setSection('history')} onProfile={()=>{setProfileId('');setSection('profile')}}/>:section==='play'&&!room?<PlayOptions joinRoom={joinRoomForm} onSearch={()=>setSection('matchmaking')} onFriend={()=>setSection('friends')} onRoom={()=>setSection('create-room')} onTournament={()=>openTournament('')}/>:section==='matchmaking'?<section className='platform-panel matchmaking-page'><button className='text-action' onClick={()=>setSection('play')}>{t('اختار طريقة اللعب')}</button><h1>{t('ابحث عن ماتش')}</h1><QuickPlay search={matchSearch} sessionError={accountStatus==='error'} verifying={accountStatus==='checking'} onVerify={refreshAccount} signedIn={!!account} disabled={hasActiveSeat(game,seat)}/></section>:(section==='play'||section==='create-room')?<>{section==='create-room'?<><section className="hero"><div className="lobby-copy"><div className="eyebrow">{t("على أرض الملوك")}</div><h1>{t("العب الشطرنج.")}{' '}<br/><span>{t("بطابع مصري.")}</span></h1><p className="lede">{t("غرفة خاصة مع صاحبك، أو تحدّي مفتوح مع لاعب جديد. اختار وقتك وابدأ اللعب.")}</p><div className="lobby"><button type="button" className="team-room-entry" onClick={()=>{setSecretKing(false);setSection('team-room')}}><strong>{t("فاهمني؟")}</strong><span>{t("غرفة خاصة · ٢ ضد ٢")}</span><span aria-hidden="true">↗</span></button><button type="button" className="team-room-entry" onClick={()=>{setSecretKing(true);setSection('team-room')}}><strong>{t("الملك السري")}</strong><span>{t("غرفة خاصة · لاعبين")}</span><span aria-hidden="true">↗</span></button><form onSubmit={e=>{e.preventDefault();enter('create')}}><label className="label" htmlFor="name">{t("اسمك على الرقعة")}</label><input id="name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={24} placeholder={t("الملك أسامة، مثلًا")} autoComplete="nickname"/><div className="game-visibility" role="group" aria-label={t("نوع الغرفة")}><button type="button" aria-pressed={visibility==='private'} onClick={()=>setVisibility('private')}>{t("مع صاحبك")}</button><button type="button" aria-pressed={visibility==='public'} onClick={()=>setVisibility('public')}>{t("تحدّي عام")}</button></div><p className="visibility-note">{visibility==='private'?t("الدخول برابط الدعوة اللي تبعته لصاحبك."):t("اسمك والتحدّي هيظهروا في ساحة التحديات لمدة ١٥ دقيقة.")}</p><details className='room-options'><summary>{t('خصوصية الغرفة وكلمة السر')}</summary><label className='room-password-label'>{t('كلمة سر للغرفة (اختياري)')}<input type='password' autoComplete='new-password' minLength={6} maxLength={128} value={roomPassword} onChange={e=>setRoomPassword(e.target.value)}/></label><p className='small'>{t('بدون كلمة سر، يقدر الناس يشاهدوا المباراة بعد بدايتها.')}</p></details><ColorPicker value={startColor} onChange={setStartColor}/>{account&&<InviteTargetField friends={social?.friends||[]} value={inviteTarget} onChange={setInviteTarget} disabled={busy}/>}<fieldset className="time-picker"><legend>{t("وقت كل لاعب")}</legend><div className="time-presets">{[['60',t("١")],['180',t("٣")],['300',t("٥")],['600',t("١٠")],['900',t("١٥")]].map(([v,label])=><button type="button" key={v} aria-pressed={timeChoice===v} onClick={()=>setTimeChoice(v)}>{label}<small>{t("د")}</small></button>)}</div><button type='button' className='text-action' aria-pressed={timeChoice==='custom'} onClick={()=>setTimeChoice('custom')}>{t('وقت مخصص')}</button><button type='button' className='text-action' aria-pressed={timeChoice==='0'} onClick={()=>setTimeChoice('0')}>{t('بدون وقت')}</button><label>{t('تحديات الأيام')}<select aria-label={t('أيام لكل نقلة')} value={Number(timeChoice)>=86400?timeChoice:''} onChange={e=>{if(e.target.value)setTimeChoice(e.target.value)}}><option value=''>{t('اختار وقت التحدي')}</option>{[1,3,7].map(days=><option key={days} value={days*86400}>{days} {t('أيام لكل نقلة')}</option>)}</select></label>{timeChoice==='custom'&&<label>{t("الدقايق")}<input type="number" aria-label={t("عدد الدقايق لكل لاعب")} min={1} max={180} required value={customMinutes} onChange={e=>setCustomMinutes(Number(e.target.value))}/></label>}<label className="increment-control">{t("زيادة بعد كل نقلة")}<select aria-label={t("زيادة الوقت لكل نقلة")} value={increment} disabled={timeChoice==='0'||Number(timeChoice)>=86400} onChange={e=>setIncrement(e.target.value)}>{Array.from({length:61},(_,n)=><option key={n} value={n}>{n?n+' '+t(" ث"):t("بدون زيادة")}</option>)}</select></label></fieldset><button className="gold-btn wide" disabled={busy}>{busy?t("بنجهّز غرفتك…"):visibility==='private'?t("العب مع صاحبك ←"):t("افتح التحدّي العام ←")}</button></form>{joinRoomForm}<div className="error" role="alert">{t(error)}</div></div><button className="lobby-discover" onClick={()=>setSection('lobby')}><Users size={17}/> {t("شوف التحديات المفتوحة")} <ArrowLeft size={16}/></button><div className="steps"><span><i>{t("١")}</i> {t("افتح غرفة")}</span><span><i>{t("٢")}</i> {t("ابعت الرابط")}</span><span><i>{t("٣")}</i> {t("ابدأ التحدّي")}</span></div></div><div className="temple"><div className="board-head"><span>{t("رقعة الملوك")}</span><span>{t("مصر القديمة · شطرنج كلاسيكي")}</span></div><TempleOrnament/><div className="board-viewport"><Board game={null} color={null} selected={null} onSquare={()=>{}} flipped={false} preview coordinates={preferences.coordinates}/>{animation&&<Cinematic scene={animation} pieceStyle={rewardSkin?baseStyle(rewardSkin):preferences.pieceStyle} rewardSkin={rewardSkin} onEnd={closeScene}/>}</div><div className="board-foot"><span>{t("الذكاء هو القوة")}</span><span>◆</span><span dir="ltr">EST. 2026</span></div><button className="guide-button guide-lobby" onClick={()=>setShowGuide(true)}>{t("اكتشف القطع الفرعونية ←")}</button><svg className="pyramid-art" viewBox="0 0 130 90" fill="none" stroke="var(--gold)" aria-hidden="true"><path d="M1 85 45 9l45 76H1Zm45-76-8 76M76 85l25-45 27 45H76Z"/></svg></div></section><PlatformNotice/></>:
 lockedRoom?<section className='platform-panel room-locked'><h1>{t('غرفة مقفولة')}</h1><p>{t('اكتب كلمة السر أو كود دعوة البطولة لفتح المشاهدة والدخول.')}</p><form onSubmit={async e=>{e.preventDefault();setBusy(true);setError('');try{await api({action:'unlock',room,password:unlockPassword});setUnlockPassword('');setLockedRoom(false);setRefresh(n=>n+1)}catch(e){setError((e as Error).message)}finally{setBusy(false)}}}><label>{t('كلمة السر')}<input type='password' autoComplete='current-password' value={unlockPassword} onChange={e=>setUnlockPassword(e.target.value)} required maxLength={128}/></label><button className='gold-btn' disabled={busy}>{t('افتح الغرفة')}</button></form>{error&&<p role='alert'>{t(error)}</p>}<button className='ghost-btn' onClick={leave}>{t('الصفحة الرئيسية')}</button></section>:guestJoining?<section className="platform-panel room-guest-entry">
  <h1>{t('ادخل كضيف')}</h1>
  <p>{game.names[game.creatorColor||'w']}</p>
  <form className="join-panel" onSubmit={event=>{event.preventDefault();void enter('join',room)}}>
   <label className="label" htmlFor="room-guest-name">{t('اسمك على الرقعة')}</label>
   <input id="room-guest-name" value={name} onChange={event=>setName(event.target.value)}
    autoComplete="nickname" required minLength={2} maxLength={24}/>
   <button className="gold-btn wide" disabled={busy||name.trim().length<2}>{busy?t('جاري الدخول…'):t(game.creatorColor==='b'?'انضمّ بالأبيض':'انضمّ بالأسود')}</button>
  </form>
  {(error||connection)&&<p className="error" role="alert">{t(error||connection)}</p>}
  <button className="ghost-btn" onClick={leave}>{t('الصفحة الرئيسية')}</button>
 </section>:<section className="arena">{(!game?.joined||!game.result&&(!!game.draw||!!connection||!!error))&&<div className={'mobile-match-status'+(game?.joined?' match-connection-notice':'')} role="status">{!(game?.joined&&!game.result&&!game.draw)&&title()}{game?.joined&&(!!game.result||!!game.draw)&&<small>{t(game.rated?'مباراة مصنفة':'مباراة ودية')}</small>}{game?.draw&&!game.result&&<button className="ghost-btn" onClick={()=>setMobilePanel('tools')}>{t("عرض تعادل")}</button>}{connection&&<small>{t(connection)}</small>}{error&&<small role="alert">{t(error)}</small>}{account&&game&&!seat&&!game.joined&&<button className="gold-btn" onClick={()=>setMobilePanel('tools')}>{t(game.creatorColor==='b'?'انضمّ بالأبيض':'انضمّ بالأسود')}</button>}</div>}<div className="temple game-temple" ref={boardFrame}>{player(top,'')}<TempleOrnament/><div className="board-viewport"><Board onInvalidMove={()=>playSound('invalid')} onPieceTouch={()=>playSound('select')} planning={planning} standardRoyalNames={flatSet||rewardSkin==='egyptian'} clearAnnotations={annotationReset} game={reviewGame||optimistic||plannedGame} animateLastMove={!staticReplay||staticReplay.room!==game?.id||staticReplay.round!==(game?.round||1)||staticReplay.ply!==(reviewPly??optimistic?.history.length??plannedGame?.history.length)} resultWinner={reviewPly!==null&&reviewPly!==game?.history.length?null:undefined} color={seat?.color||null} selected={selected} onSquare={pick} onSelect={setSelected} onDrop={attempt} moveTargets={inputTargets} premove={premove} onCancelPremove={()=>{clearPremove(true);setPromotion(null)}} onDragActivity={setDragActive} flipped={flipped} hints={preferences.hints} coordinates={preferences.coordinates} locked={reviewPly!==null||busy||!!animation||!!game&&game.sceneUntil>game.serverNow}/>{animation&&<Cinematic scene={animation} pieceStyle={rewardSkin?baseStyle(rewardSkin):preferences.pieceStyle} rewardSkin={rewardSkin} onEnd={closeScene}/>}</div>{player(bottom,'bottom')}</div><nav className="match-mobile-toolbar" dir="ltr" aria-label={t("تفاصيل المباراة")}><button className="match-nav-home" onClick={leave}><HomeIcon size={20}/><span>{t("الصفحة الرئيسية")}</span></button><button className="match-nav-chat" disabled={!account} aria-expanded={mobilePanel==='chat'} onClick={()=>{setSideTab('chat');setMobilePanel('chat')}}><MessageCircle size={20}/><span>{t("الدردشة")}{chatUnread>0&&<b className="chat-unread-badge">{chatUnread}</b>}</span></button><button className="match-nav-moves" aria-expanded={mobilePanel==='moves'} onClick={()=>{setSideTab('moves');setMobilePanel('moves')}}><ListOrdered size={20}/><span>{t("النقلات")}</span></button><button className="match-nav-tools" aria-expanded={mobilePanel==='tools'} onClick={()=>setMobilePanel('tools')}><MoreHorizontal size={20}/><span>{t("أدوات المباراة")}</span></button><button className="match-nav-previous" aria-label={t("النقلة السابقة")} disabled={!game?.history.length||reviewPly===0} onClick={()=>replayMove(Math.max(0,(reviewPly===null?game?.history.length||0:reviewPly)-1),true)}><ChevronLeft size={18}/></button><button className="match-nav-next" aria-label={t("النقلة التالية")} disabled={reviewPly===null} onClick={()=>replayMove(reviewPly===null||reviewPly>=(game?.history.length||0)-1?null:reviewPly+1)}><ChevronRight size={18}/></button></nav>{mobilePanel&&<button className="match-sheet-scrim" aria-label={t("رجوع للرقعة")} onClick={()=>setMobilePanel(null)}/>}<aside className={'side match-sheet'+(mobilePanel?' sheet-open sheet-'+mobilePanel:'')} aria-label={t("تفاصيل المباراة")}><div className="match-sheet-heading"><h2>{t(mobilePanel==='tools'?'أدوات المباراة':mobilePanel==='chat'?'الدردشة':'النقلات')}</h2><button className="icon-button" onClick={()=>setMobilePanel(null)} aria-label={t("رجوع للرقعة")}><X size={21}/></button></div><div className="match-utilities"><button className="ghost-btn desktop-match-tools" onClick={()=>setMatchToolsOpen(true)}><SlidersHorizontal size={16}/>{t("أدوات المباراة")}</button><span className={'sync-indicator'+(connection?' offline':'')}>{connection?t("بيحاول يتصل"):streamLast.current>0&&performance.now()-streamLast.current<6500?t("اتصال مباشر"):t("تحديث تلقائي")}</span><button className="icon-button" onClick={fullScreen} aria-label={t("ملء الشاشة")}><Maximize2 size={17}/></button></div><div className="match-sheet-tools">{rematchNotice}{planning&&<div className='planning-banner'><span>{t('وضع التخطيط: اسحب لرسم سهم')}</span><button onClick={()=>setAnnotationReset(x=>x+1)}>{t('امسح الأسهم')}</button><button onClick={()=>setPlanning(false)}>{t('ارجع للعب')}</button></div>}{reviewPly!==null&&<div className="review-banner" role="status"><span>{game?.joined&&!game.result&&<strong className="review-live-warning">{t(game.turn===seat?.color?'دورك الآن — ارجع للمباراة':'إنت بتراجع نقلات قديمة. الساعة شغالة.')}</strong>}{t("بتراجع النقلة")} {reviewPly} {t("من")} {game?.history.length}</span><button onClick={()=>replayMove(null)}>{t("ارجع للمباراة الحالية")}</button></div>}<div className="board-foot"><span>{t("زر الماوس اليمين يرسم سهم. النقرة العادية تمسحه.")}</span><button className="guide-button" onClick={()=>setShowGuide(true)}>{t("دليل القطع")}</button><span>{game?.clock?(game.clock.perMove?game.clock.initialMs/86400000+' '+t('أيام لكل نقلة'):game.clock.initialMs/60000+t(" د")+(game.clock.incrementMs?' + '+game.clock.incrementMs/1000+t(" ث"):'')+t(" لكل لاعب")):t("بدون وقت")}</span></div><div className="primary-match-actions"> {game?.spectatorDelayed&&<p className='small'>{t('المشاهدة متأخرة لحماية اللعب العادل')} · {Math.round((game.spectatorDelayMs||0)/1000)}s</p>}{game?.tournamentId&&<button className='gold-btn wide' onClick={()=>openTournament(game.tournamentId!)}>{t('ارجع للبطولة')}</button>}{seat&&game?.joined&&(!(game.tournamentId||game.scheduledMatchId)||!game.result)&&<div className="controls">{!game.result?<><button className="ghost-btn" disabled={busy||!!game.draw} onClick={()=>act('draw')}>{t("عرض تعادل")}</button><button className="ghost-btn" disabled={busy} onClick={()=>{setMobilePanel(null);setConfirmResign(true)}}>{t(game?.canAbort?.[seat.color]?'إلغاء المباراة':'انسحاب')}</button></>:<><button className="gold-btn" disabled={busy||game.rematch.includes(seat.color)} onClick={()=>act('rematch')}>{game.rematch.includes(seat.color)?t("مستني موافقة صاحبك…"):game.rematch.length?t("وافق على جولة تانية"):t("جولة تانية مع صاحبك")}</button><button className="ghost-btn" onClick={()=>setDismissedResult('')}>{t("نتيجة المباراة")}</button></>}</div>} {game?.draw&&!game.result&&seat&&<div className="watching">{game.draw===seat.color?t("عرضت تعادل. مستني موافقة صاحبك."):<><p>{t("صاحبك بيعرض تعادل.")}</p><div className="side-buttons"><button className="gold-btn" disabled={busy} onClick={()=>act('draw')}>{t("أوافق")}</button><button className="ghost-btn" disabled={busy} onClick={()=>act('decline')}>{t("نكمل اللعب")}</button></div></>}</div>}</div><div className="compact-tools"><button className='ghost-btn' aria-pressed={planning} onClick={()=>{setPlanning(!planning);setMobilePanel(null)}}>{t(planning?'ارجع للعب':'ارسم أسهم للتخطيط')}</button><button className='ghost-btn' onClick={()=>setAnnotationReset(x=>x+1)}>{t('امسح الأسهم')}</button><button className="ghost-btn" onClick={()=>{setMobilePanel(null);setSection('settings')}}><SlidersHorizontal size={17}/>{t("إعدادات اللعب")}</button><button className="ghost-btn" onClick={()=>{setMobilePanel(null);setShowGuide(true)}}>{t("دليل القطع")}</button></div><button className="return" onClick={leave}>{t("الرئيسية ←")}</button><div className="room-label">{t("غرفة الملوك ·")} <span dir="ltr">{room.toUpperCase()}</span></div><h2>{game?.visibility==='public'?t("تحدّي من الساحة"):t("تحدّي الأصدقاء")}</h2><p className="game-intro">{t("شارك الغرفة مع صاحبك. الأبيض يبدأ، والمباراة بتتحفظ تلقائيًا.")}</p><div className="status-box" role="status"><p>{title()}</p><small>{game?.joined?t(game.rated?'مباراة مصنفة':'مباراة ودية')+' · ':''}{game?.result?resultDetails[game.result]:seat?t("إنت بتلعب بـ")+t(colorName(seat.color)):t("إنت بتتفرج على الرقعة")}</small></div>{connection&&<p className="connection-error" role="status">{t(connection)}</p>}
 {!account&&game&&!game.guestJoin&&!game.result&&!game.joined&&<button className='gold-btn' onClick={()=>setShowAccount(true)}>{t('سجّل الدخول')}</button>}{account&&game&&!game.result&&!seat&&!game.joined&&<form className="join-panel" onSubmit={e=>{e.preventDefault();enter('join',room)}}><label className="label" htmlFor="join-name">{t("اكتب اسمك وادخل التحدّي")}</label><input id="join-name" value={name} onChange={e=>setName(e.target.value)} required minLength={2} maxLength={24} placeholder={t("اسم الملك التاني")}/><button className="gold-btn wide" disabled={busy}>{busy?t("جاري الدخول…"):t(game.creatorColor==='b'?'انضمّ بالأبيض':'انضمّ بالأسود')}</button></form>}
 {game&&!seat&&game.joined&&<div className="watching">{t("الغرفة فيها لاعبين. استمتع بمتابعة المباراة.")}</div>}
 <div className="side-buttons">{game?.joined?<ShareGameButton fen={game.fen} className='gold-btn' pgn={game.result?exportPgn(game):undefined} url={game.result?undefined:siteOrigin()+'/?room='+room}/>:<button className="gold-btn" onClick={share}>{t("شارك الغرفة")}</button>}<button className="ghost-btn" onClick={()=>setFlipped(v=>!v)}><RotateCw size={15}/> {t("اقلب الرقعة")}</button></div><input className="share-input" aria-label={t("رابط دعوة صاحبك")} readOnly value={shareUrl} onFocus={e=>e.target.select()}/>{account&&seat&&game&&!game.joined&&!game.result&&seat.color===(game.creatorColor||'w')&&<RoomInvite key={room} room={room}/>}

 </div><div className="match-sheet-content"><div className="match-tabs" role="tablist" aria-label={t("تفاصيل المباراة")}><button role="tab" aria-selected={sideTab==='moves'} onClick={()=>setSideTab('moves')}>{t("النقلات")} <small>{game?.history.length||0}</small></button><button role="tab" disabled={!account} aria-selected={sideTab==='chat'} onClick={()=>setSideTab('chat')}>{t("الدردشة")}{chatUnread>0&&<b className="chat-unread-badge">{chatUnread}</b>}</button></div>
 {sideTab==='moves'?<><div className="moves" aria-label={t("سجل النقلات")}>{game?.history.length?Array.from({length:Math.ceil(game.history.length/2)},(_,i)=><div className="move-row" key={i}><span className="move-num">{i+1}.</span><button className={highlightedPly===i*2+1?'review-selected':''} onClick={()=>replayMove(i*2+1)}>{game.history[i*2]}</button>{game.history[i*2+1]?<button className={highlightedPly===i*2+2?'review-selected':''} onClick={()=>replayMove(i*2+2)}>{game.history[i*2+1]}</button>:<span>—</span>}</div>):<div className="empty-moves">{t("النقلات هتظهر هنا بعد بداية اللعب.")}</div>}</div><div className="replay-controls" dir="ltr" aria-label={t("مراجعة النقلات")}><button aria-label={t("أول وضع")} disabled={!game?.history.length} onClick={()=>replayMove(0)}><ChevronsLeft size={18}/></button><button aria-label={t("النقلة السابقة")} disabled={!game?.history.length||reviewPly===0} onClick={()=>replayMove(Math.max(0,(reviewPly===null?game?.history.length||0:reviewPly)-1),true)}><ChevronLeft size={18}/></button><button aria-label={t("النقلة التالية")} disabled={reviewPly===null} onClick={()=>replayMove(reviewPly===null||reviewPly>=(game?.history.length||0)-1?null:reviewPly+1)}><ChevronRight size={18}/></button><button aria-label={t("آخر وضع")} onClick={()=>replayMove(null)}><ChevronsRight size={18}/></button></div>{game&&!!game.history.length&&<button className="pgn-download" onClick={()=>downloadPgn(exportPgn(game),game.id)}><Download size={14}/> {t("حمّل المباراة PGN")}</button>}</>:!game?.joined?<div className="empty-moves">{t("الدردشة بتفتح بعد دخول اللاعب التاني.")}</div>:null}{account&&game?.joined&&seat&&<div className="match-chat-panel" hidden={sideTab!=='chat'}><RoomChat room={room} seat={seat} names={game.names} readable={pageVisible&&sideTab==='chat'&&(mobilePanel==='chat'||(typeof window!=='undefined'&&window.innerWidth>720))} onUnread={setChatUnread} onIncoming={chatIncoming}/></div>}
 </div><div className="match-sheet-actions">{seat?.color===(game?.creatorColor||'w')&&game&&!game.joined&&!game.result&&<button className="text-action cancel-room" disabled={busy} onClick={()=>act('cancel')}>{t("اقفل الغرفة")}</button>}

 {game?.result&&game.result!=='cancelled'&&game.history.length>0&&<button className='gold-btn' onClick={()=>setReplay(exportPgn(game))}>{t('راجع وحلّل المباراة')}</button>}{seat&&game?.joined&&<SafetyControls room={room} color={seat.color} signedIn={!!account}/>}<div className="error" role="alert">{t(error)}</div></div><div className="nile-water-art" aria-hidden="true"/></aside></section>}</>:section==='live'?<LiveGames onWatch={id=>{if(seat&&game?.joined&&!game.result&&room!==id){setToast('كمّل مباراتك الحالية الأول');return}openRoom(id)}} onTournament={openTournament}/>:section==='lobby'?<PublicLobby onOpen={id=>openRoom(id)} onCreate={beginChallenge}/>:section==='history'?<MatchHistory onProfile={viewProfile} onOpen={id=>openRoom(id)} onReview={pgn=>setReplay(pgn)} canReview={!(game?.joined&&!game.result)}/>:section==='ratings'?<div className="platform-panel"><Leaderboard standalone onProfile={viewProfile}/></div>:section==='tournaments'?<Tournaments isAdmin={!!account?.isAdmin} onOpen={openRoom} onSignIn={()=>setShowAccount(true)} onProfile={viewProfile} onSelect={setTournamentId} initialId={tournamentId}/>:section==='admin'?(account?.isAdmin?<Suspense fallback={<p role='status'>{t('جاري التحميل…')}</p>}><AdminPanel onProfile={viewProfile} onTournaments={()=>{setTournamentId('');setSection('tournaments')}}/></Suspense>:<section className='platform-panel'><h1>{t('إدارة الموقع')}</h1><p>{t('الإدارة متاحة لحساب الأدمن المعتمد فقط.')}</p><button className='gold-btn' onClick={()=>setShowAccount(true)}>{t('سجّل الدخول')}</button></section>):section==='custom'?<CustomGame onExit={()=>setSection('home')} onMove={()=>moveHaptic(preferencesRef.current.haptics)} onSound={playSound} preferences={preferences}/>:section==='training'?<Training onMove={()=>moveHaptic(preferencesRef.current.haptics)} onSound={playSound} preferences={preferences}/>:section==='friends'?<Community onWatch={id=>openRoom(id)} initialQuery={playerQuery} signedIn={!!account} onSignIn={()=>setShowAccount(true)} onOpen={acceptFriendChallenge} onProfile={viewProfile} onChallenge={friendChallenge} onMessage={openMessages}/>:section==='messages'?<DirectMessages peer={messagePeer} onPeer={setMessagePeer} friends={social?.friends||[]} onFriends={()=>setSection('friends')}/>:section==='profile'?<Profile key={account?.provider||'guest'} id={profileId} onOpen={profileWatch} onReview={profileReview} onSignIn={()=>setShowAccount(true)}/>:<><SettingsPanel value={preferences} activeTheme={activeTheme} onChange={settings} onSoundTest={testSound}
   appearanceReady={!!benefits} availableBoards={benefits?.availableBoards}
   piecePicker={<PieceAccessPicker selected={rewardSkin} data={benefits} error={appearanceError} signedIn={!!account} onSelect={selectSet} onSaved={setBenefits} onRoyalAppearance={openRoyalAppearance}/>}/><NotificationSettings signedIn={!!account}/></>}
 {showRoyalAppearance&&<RoyalAppearanceDialog value={preferences.royalAppearance} onChange={royalAppearance=>setPreferences(current=>({...current,royalAppearance}))} onClose={()=>setShowRoyalAppearance(false)}/>}
 {matchToolsOpen&&<DialogFrame title={t('أدوات المباراة')} onCancel={()=>setMatchToolsOpen(false)}><div className="match-tools-grid"><button className="ghost-btn" onClick={()=>{setPlanning(!planning);setMatchToolsOpen(false)}}>{t(planning?'ارجع للعب':'ارسم أسهم للتخطيط')}</button><button className="ghost-btn" onClick={()=>setAnnotationReset(x=>x+1)}>{t('امسح الأسهم')}</button><button className="ghost-btn" onClick={()=>{setMatchToolsOpen(false);setSection('settings')}}>{t('إعدادات اللعب')}</button><button className="ghost-btn" onClick={()=>{setMatchToolsOpen(false);setShowGuide(true)}}>{t('دليل القطع')}</button><button className="ghost-btn" onClick={()=>setFlipped(v=>!v)}>{t('اقلب الرقعة')}</button><button className="gold-btn" onClick={share}>{t('شارك الغرفة')}</button></div><input className="share-input" aria-label={t('رابط دعوة صاحبك')} readOnly value={shareUrl} onFocus={e=>e.target.select()}/><button className="text-action" onClick={()=>setMatchToolsOpen(false)}>{t('رجوع للرقعة')}</button></DialogFrame>}
 {room&&game?.joined&&game.result&&seat&&section==='play'&&!animation&&!replay&&!showAccount&&!showGuide&&!promotion&&!confirmResign&&!opponentProfile&&!matchToolsOpen&&!showRoyalAppearance&&dismissedResult!==resultKey&&<MatchResult search={matchSearch} ratings={playerRatings} key={game.id+':'+(game.round||1)} game={game} seat={seat} detail={resultDetails[game.result]||''} busy={busy} error={error} signedIn={!!account} reviewPgn={game.result!=='cancelled'&&game.history.length?exportPgn(game):''} onReview={()=>{setDismissedResult(resultKey);setReplay(exportPgn(game))}} onRoyalAppearance={preferencesReady&&rewardSkin==='egyptian'?openRoyalAppearance:undefined} onAction={act} onSignIn={()=>setShowAccount(true)} onClose={()=>setDismissedResult(resultKey)}/>}
 {opponentProfile&&<div className='modal-backdrop' onClick={e=>{if(e.target===e.currentTarget)setOpponentProfile('')}}><div className='modal opponent-profile-modal' role='dialog' aria-modal='true' aria-label={t('بروفايل اللاعب')}><button autoFocus className='ghost-btn profile-close' onClick={()=>setOpponentProfile('')}>{t('رجوع للرقعة')}</button><Profile id={opponentProfile} onOpen={profileWatch} onReview={profileReview} onSignIn={()=>{setOpponentProfile('');setShowAccount(true)}}/></div></div>}{toast&&!inMatch&&<div className='global-toast' role='status'><span>{t(toast)}</span><button className='icon-button' aria-label={t('إغلاق')} onClick={()=>setToast('')}><X size={17}/></button></div>}<MobileNavigation onQuickPlay={!replay?focusQuickPlay:undefined} section={section} hidden={inMatch} isAdmin={!!account?.isAdmin} onSelect={key=>{if(key==='play'){openPlay();return}setReplay(null);if(key==='tournaments')setTournamentId('');if(key==='profile')setProfileId('');if(key==='messages')setMessagePeer('');setSection(key)}}/><MobileApp visible={!inMatch} liveMatch={!!teamLive||hasActiveSeat(game,seat)} updatesPaused={matchSearch.busy||matchSearch.waiting||!!replay||!!teamRoom||!!room||['import-game','classics','shared','training','custom','create-room'].includes(section)||!routeReady||loading||accountStatus==='checking'||!!(resumeRoom&&!game)||!!(teamRoom&&teamLive===null)}/><Footer/>{showAccount&&(accountStatus==='checking'||accountStatus==='error'?<div className='modal-backdrop'><div className='modal' role='dialog' aria-modal='true' aria-label={t('حساب اللاعب')}>{sessionNotice}<button className='ghost-btn' onClick={()=>setShowAccount(false)}>{t('رجوع للرقعة')}</button></div></div>:<AccountPanel liveMatch={teamLive||hasActiveSeat(game,seat)} user={account} onClose={()=>setShowAccount(false)} onSave={u=>{setAccount({...u,isAdmin:account?.isAdmin});setName(u.displayName)}}/>)}
 {showGuide&&<div className="modal-backdrop"><div className="modal" role="dialog" aria-modal="true" aria-label={t("دليل القطع")}><h3>{t(pieceSets.find(set=>set.id===rewardSkin)?.label||'دليل القطع')}</h3><p className="small">{rewardSkin==='ottoman'?t('قطع عاجية وبرونزية بزخارف فيروزي.') :flatSet?t('قطع كلاسيكية بحركات الشطرنج المعتادة.'):(baseStyle(rewardSkin||preferences.pieceStyle)==='egyptian')?t("طقم ملوك مصر: شخصيات مصرية بحركات الشطرنج الكلاسيكية. الرخ برج معبد طويل بقمة مسطحة، والبيدق رأس كبش أقصر ومستدير."):baseStyle(rewardSkin||preferences.pieceStyle)==='sculpted'?t("الشكل فرعوني، والحركة زي الشطرنج الكلاسيكي. علامة البيدق هي رمز القدم D58 للصوت «ب»."):t('الشكل فرعوني، والحركة زي الشطرنج الكلاسيكي.')}</p><div className="piece-guide">{({ottoman:[['k',t('الملكة'),t('السلطانة')],['q',t('الملك'),t('السلطان')],['r',t('الرخ'),t('برج القلعة')],['b',t('الفيل'),t('القبعة المشقوقة')],['n',t('الحصان'),t('الحصان الملكي')],['p',t('البيدق'),t('الجندي الإنكشاري')]],ramesside:[['k',t('الملكة'),t('نفرتاري')],['q',t('الملك'),t('رمسيس الثاني')],['r',t('الرخ'),t('إمحوتب')],['b',t('الفيل'),t('بتاح حتب')],['n',t('الحصان'),t('حورمحب')],['p',t('البيدق'),t('حارس الميدجاي')]],amarna:[['k',t('الملكة'),t('نفرتيتي')],['q',t('الملك'),t('إخناتون')],['r',t('الرخ'),t('معبد آتون')],['b',t('الفيل'),t('مريت آتون')],['n',t('الحصان'),t('الحصان الملكي')],['p',t('البيدق'),t('حارس أخت آتون')]],theban:[['k',t('الملكة'),t('حتشبسوت')],['q',t('الملك'),t('تحتمس الثالث')],['r',t('الرخ'),t('سننموت')],['b',t('الفيل'),t('كاهن آمون')],['n',t('الحصان'),t('حصان طيبة')],['p',t('البيدق'),t('الرامي الملكي')]],classic:[['k',t('الملك'),t('مربع واحد في أي اتجاه')],['q',t('الملكة'),t('مستقيم وقطري لأي مسافة')],['r',t('الرخ'),t('أفقيا ورأسيا')],['b',t('الفيل'),t('قطريا')],['n',t('الحصان'),t('حركة L ويقفز فوق القطع')],['p',t('البيدق'),t('يتقدم للأمام ويأخذ قطريا')]],egyptian:[['k',t("الملك"),t(preferences.royalAppearance.preset==='king-queen'?'توت عنخ آمون · مربع واحد في أي اتجاه':preferences.royalAppearance.king==='ramesside'?'تاج الرعامسة · مربع واحد في أي اتجاه':'نفرتيتي · مربع واحد في أي اتجاه')],['q',t("وزير"),t(preferences.royalAppearance.preset==='king-queen'?'نفرتيتي · مستقيم وقطري':preferences.royalAppearance.queen==='amarna'?'طراز العمارنة · مستقيم وقطري لأي مسافة':'توت عنخ آمون · مستقيم وقطري لأي مسافة')],['r',t("الرخ"),t("برج المعبد · يتحرك أفقيا ورأسيا لأي مسافة")],['b',t("الفيل"),t("الكاهن الفرعوني · قطريا")],['n',t("الحصان"),t("أنوبيس · حركة L ويقفز فوق القطع")],['p',t("البيدق"),t("رأس كبش صغير بقرون ملتفة وقاعدة قصيرة · يتقدم للأمام ويأخذ قطريا")]],sculpted:[['k',t("الملكة"),t("نفرتيتي · مربع واحد في أي اتجاه")],['q',t("الملك"),t("توت عنخ آمون · مستقيم وقطري لأي مسافة")],['r',t("الرخ"),t("بوابة المعبد")],['b',t("الفيل"),t("المسلّة")],['n',t("الحصان"),t("حصان ملكي")],['p',t("البيدق"),t("رمز القدم D58")]],engraved:[['k',t("الملكة"),t("نفرتيتي · مربع واحد في أي اتجاه")],['q',t("الملك"),t("توت عنخ آمون · مستقيم وقطري لأي مسافة")],['r',t("الرخ"),t("بوابة المعبد")],['b',t("الفيل"),t("المسلّة")],['n',t("الحصان"),t("حصان ملكي")],['p',t("البيدق"),t("رمز القدم D58")]]}[flatSet?'classic':baseStyle(rewardSkin) as Exclude<SetId,'glacier'|'kyoto'|'regent'>]).map(([type,label,theme])=><div key={type}><Piece type={type} color="w"/><b>{label}</b><small>{theme}</small></div>)}</div><div className="scene-previews"><button className="ghost-btn" disabled={!!game?.joined&&!game.result} onClick={()=>{setShowGuide(false);setAnimation({key:'preview-queen-'+Date.now(),kind:'victory',color:seat?.color||'w',duration:5200})}}>{t("مشهد الاحتفال")}</button><button className="ghost-btn" disabled={!!game?.joined&&!game.result} onClick={()=>{setShowGuide(false);setAnimation({key:'preview-loss-'+Date.now(),kind:'queen',color:seat?.color||'w',duration:5200})}}>{t("مشهد الخسارة")}</button><button className="ghost-btn" disabled={!!game?.joined&&!game.result} onClick={()=>{setShowGuide(false);setAnimation({key:'preview-resign-'+Date.now(),kind:'resign',color:seat?.color||'w',duration:5200})}}>{t("مشهد الانسحاب")}</button><button className="ghost-btn" disabled={!!game?.joined&&!game.result} onClick={()=>{setShowGuide(false);setAnimation({key:'preview-vizier-'+Date.now(),kind:'vizier',color:seat?.color||'w',duration:5200})}}>{t("مشهد سقوط الملك")}</button></div><button className="gold-btn wide" autoFocus onClick={()=>setShowGuide(false)}>{t("رجوع للرقعة")}</button></div></div>}
 {promotion&&<PromotionDialog color={seat?.color||'w'} disabled={busy} onChoose={p=>attempt(promotion.from,promotion.to,p)} onCancel={()=>setPromotion(null)}/>}
 {confirmResign&&<div className="modal-backdrop"><div className="modal" role="dialog" aria-modal="true" aria-label={t(abortAvailable?"تأكيد إلغاء المباراة":"تأكيد الانسحاب")}><h3>{t(abortAvailable?"تلغي المباراة بدون نقط؟":"تنسحب من المباراة؟")}</h3><p className="small">{t(abortAvailable?"تقدر تلغي قبل أول نقلة ليك. محدش هيكسب أو يخسر نقط.":"الانسحاب بيحسب فوز لصاحبك.")}</p><div className="modal-actions"><button className="gold-btn" disabled={busy} onClick={()=>act(abortAvailable?'abort':'resign')}>{t(abortAvailable?'أيوه، الغي المباراة':'أيوه، انسحب')}</button><button className="ghost-btn" onClick={()=>setConfirmResign(false)}>{t("نكمل")}</button></div></div></div>}
 </div></main></RoyalAppearanceContext.Provider></BoardAccess.Provider></PieceStyleContext.Provider></BoardSound.Provider>
}

'use client';
import {useEffect,useRef,useState} from 'react';
import {Check,Copy,Send,Users,X,RefreshCw} from 'lucide-react';
import {useI18n} from '../../components/i18n';
import type {Friend,Social} from '../../components/social-state';
import {PlayerAvatar} from '../../components/player-avatar';
import {isBotId} from '../../lib/bot-identities';
import {decode,sprintTitle} from '../../lib/sprint-invite';

function useWords(){
 const {language}=useI18n();
 return (en:string,ar:string,fr:string)=>language==='ar'?ar:language==='fr'?fr:en;
}
export function Invite({url}:{url:string}){
 const say=useWords(),dialog=useRef<HTMLDialogElement>(null),nonces=useRef(new Map<string,string>());
 const [copy,setCopy]=useState(''),[status,setStatus]=useState(''),[friends,setFriends]=useState<Friend[]>([]);
 const [query,setQuery]=useState(''),[sending,setSending]=useState(''),[sent,setSent]=useState<string[]>([]),[feedback,setFeedback]=useState('');
 async function copyLink(){
  try{await navigator.clipboard.writeText(url);setCopy('ok')}catch{setCopy('manual')}
 }
 async function load(){
  setStatus('loading');
  try{
   const res=await fetch('/api/social',{cache:'no-store',signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error();
   const data:Social=await res.json();
   if(!data.user){setStatus('guest');return}
   setFriends(data.friends.filter(f=>f.status==='accepted'&&f.public_id&&!isBotId(f.public_id)).sort((a,b)=>Number(b.online)-Number(a.online)));
   setStatus('ready');
  }catch{setStatus('error')}
 }
 async function send(f:Friend){
  if(sending)return;
  const peer=f.public_id;
  setSending(peer);setFeedback('');
  try{
   const nonce=nonces.current.get(peer)??crypto.randomUUID();
   nonces.current.set(peer,nonce);
   const res=await fetch('/api/messages',{method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(15000),body:JSON.stringify({action:'send',peer,nonce,replyTo:null,body:sprintTitle+url})});
   if(!res.ok)throw Error();
   setSent(prev=>[...prev,peer]);setFeedback(say('Sent to ','اتبعت لـ ','Envoyé à ')+f.name);
  }catch{setFeedback(say('Could not send. Try again.','تعذّر الإرسال، جرّب تاني.','Envoi impossible. Réessaie.'))}
  finally{setSending('')}
 }
 const visible=friends.filter(f=>f.name.toLowerCase().includes(query.trim().toLowerCase()));
 const title=say('Challenge friends','تحدّي الأصدقاء','Défier des amis');
 return <>
  <div className="ms-actions ms-invite">
   <button onClick={copyLink}><Copy size={17}/>{say('Copy challenge link','نسخ لينك التحدي','Copier le lien')}</button>
   <button onClick={()=>{setQuery('');dialog.current?.showModal();void load()}}><Users size={17}/>{title}</button>
  </div>
  {copy==='ok'&&<p role="status">{say('Link copied','اتنسخ لينك التحدي','Lien copié')}</p>}
  {copy==='manual'&&<label>{say('Select and copy','حدّد اللينك وانسخه','Sélectionne et copie')}<input dir="ltr" readOnly value={url} onFocus={e=>e.target.select()} onClick={e=>e.currentTarget.select()}/></label>}
  <dialog ref={dialog} aria-label={title} className="ms-picker">
   <div className="ms-line"><strong>{title}</strong><button aria-label={say('Close','إغلاق','Fermer')} onClick={()=>dialog.current?.close()}><X size={18}/></button></div>
   {status==='loading'&&<p>…</p>}
   {status==='error'&&<button onClick={load}>{say('Retry','حاول تاني','Réessayer')}</button>}
   {status==='guest'&&<p><a href="/" target="_blank" rel="noopener">{say('Sign in','سجّل دخول','Connexion')}</a> · {say('Or copy the link without signing in.','أو انسخ اللينك من غير تسجيل.','Ou copie le lien sans compte.')}</p>}
   {status==='ready'&&(friends.length?<><input type="search" placeholder={say('Find a friend','ابحث عن صاحبك','Chercher un ami')} value={query} onChange={e=>setQuery(e.target.value)}/>
    <div role="status">{feedback}</div>
    {!visible.length&&<p>{say('No matches','مفيش نتائج','Aucun résultat')}</p>}
    {visible.map(f=><div key={f.public_id} className="ms-friend">
     <span><PlayerAvatar avatar={f.avatar}/></span><bdi>{f.name}{f.online&&<i/>}</bdi>
     <button disabled={!!sending||sent.includes(f.public_id)} onClick={()=>send(f)}>{sent.includes(f.public_id)?<><Check size={16}/>{say('Sent','تم','Envoyé')}</>:sending===f.public_id?'…':<><Send size={16}/>{say('Send','إرسال','Envoyer')}</>}</button>
    </div>)}</>:<a href="/?section=friends" target="_blank" rel="noopener">{say('Add friends','ضيف أصحابك','Ajouter des amis')}</a>)}
  </dialog>
 </>
}

type Row={name:string|null;guest:string|null;score:number;place:number;total:number};
export function Ranking({race,invited,result}:{race:string;invited:boolean;result:{moves:string[];elapsed:number}|null}){
 const say=useWords(),[last,setLast]=useState(''),[rows,setRows]=useState<Row[]>([]);
 const [page,setPage]=useState(0),[refresh,setRefresh]=useState(0),[error,setError]=useState(''),[loading,setLoading]=useState(false);
 const saved=useRef(false),id=useRef(''),moves=result?.moves,elapsed=result?.elapsed;
 useEffect(()=>{try{const prev=localStorage.getItem('pharchess.lastSprint');if(prev&&decode(prev))setLast(prev)}catch{}},[]);
 useEffect(()=>{
  if(!invited&&!moves)return;
  let active=true;
  async function update(){
   setLoading(true);setError('');
   try{
    if(moves&&!saved.current){
     if(!id.current){
      id.current=crypto.randomUUID();
      try{
       id.current=localStorage.getItem('pharchess.sprint.guest')||id.current;
       localStorage.setItem('pharchess.sprint.guest',id.current);
      }catch{}
     }
     const res=await fetch('/api/sprint',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({race,moves,elapsed,guest:id.current}),signal:AbortSignal.timeout(15000)});
     if(!res.ok)throw Error();
     saved.current=true;
    }
    const res=await fetch('/api/sprint?race='+race+'&offset='+page*50,{cache:'no-store',signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error();
    const list:Row[]=await res.json();
    if(active)setRows(list);
   }catch{if(active)setError(moves&&!saved.current?'save':'load')}
   finally{if(active)setLoading(false)}
  }
  void update();
  return()=>{active=false};
 },[race,invited,moves,elapsed,page,refresh]);
 const retry=say('Refresh','تحديث','Actualiser');
 return <>
  {!result&&<p>{say('Players with the link see your display name and best score. Guests get a number.','اللي معاه اللينك هيشوف اسمك وأفضل نتيجة ليك. الضيف بيظهر برقم.','Ton nom et ton meilleur score sont visibles via le lien. Les invités ont un numéro.')}</p>}
  {!invited&&!result?last&&<a href={'/sprint?race='+last}>{say('Last challenge standings','ترتيب آخر تحدّي','Classement du dernier défi')}</a>:<div className="ms-rank">
   <div className="ms-line"><strong>{say('Challenge standings','ترتيب التحدّي','Classement')} · {rows[0]?.total??0}</strong><button disabled={loading} onClick={()=>setRefresh(r=>r+1)}><RefreshCw size={15}/>{retry}</button></div>
   {error?<p role="alert">{error==='save'?say('Score not saved. Refresh to retry.','النتيجة ماتحفظتش. اضغط تحديث عشان تعيد المحاولة.','Score non enregistré. Actualise pour réessayer.'):say('Refresh to load standings','اضغط تحديث لتحميل الترتيب','Actualise le classement')}</p>:!rows.length&&<p>{loading?'…':say('No finishes yet','لسه محدش خلّص','Aucun résultat')}</p>}
   <div className="ms-scores">{rows.map((r,i)=><div className="ms-line" key={i}><b>{r.place}</b><bdi>{r.name||say('Guest ','ضيف ','Invité ')+r.guest}</bdi><b>{r.score}</b></div>)}</div>
   <div className="ms-actions">{page>0&&<button disabled={loading} onClick={()=>setPage(page-1)}>{say('Previous','السابق','Précédent')}</button>}{(page+1)*50<rows[0]?.total&&<button disabled={loading} onClick={()=>setPage(page+1)}>{say('Next','التالي','Suivant')}</button>}</div>
  </div>}
 </>
}

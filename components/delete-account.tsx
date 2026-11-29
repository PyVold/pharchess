'use client';
import {useEffect,useState} from 'react';
import {useI18n} from './i18n';
export function DeleteAccountForm(){
 const {t}=useI18n(),[user,setUser]=useState<{displayName:string}|null|undefined>(undefined),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 useEffect(()=>{fetch('/api/account',{cache:'no-store'}).then(r=>r.json() as Promise<{user:{displayName:string}|null}>).then(d=>setUser(d.user)).catch(()=>setUser(null))},[]);
 async function remove(){setBusy(true);setError('');try{const r=await fetch('/api/account/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE'})}),d=await r.json() as {error?:string};if(!r.ok)throw Error(d.error||'تعذر حذف الحساب');try{await fetch('/api/auth/signout',{method:'POST'})}catch{}setDone(true)}catch(e){setError((e as Error).message||'تعذر حذف الحساب');setBusy(false)}}
 if(done)return <p role="status" className="small">{t('تم حذف حسابك وبياناتك.')}</p>;
 if(user===undefined)return <p className="small">…</p>;
 if(!user)return <p className="small">{t('سجّل الدخول من الصفحة الرئيسية، وبعدها ارجع لهنا لحذف حسابك.')} <a href="/">{t('الصفحة الرئيسية')}</a></p>;
 return <div><p className="small">{t('اكتب DELETE لتأكيد حذف الحساب نهائيًا. مفيش رجوع.')}</p><input aria-label="DELETE" dir="ltr" value={text} onChange={e=>setText(e.target.value)} autoComplete="off"/><button className="gold-btn wide" disabled={busy||text!=='DELETE'} onClick={remove}>{t(busy?'جاري الحذف…':'احذف حسابي نهائيًا')}</button>{error&&<p role="alert" className="error">{t(error)}</p>}</div>
}

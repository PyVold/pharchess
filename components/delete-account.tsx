'use client';
import {type MouseEvent,useEffect,useState} from 'react';
import {useI18n} from './i18n';

const mail='Osama@ipdevops.com';
const copy={
 ar:{
  title:'حذف حساب PharChess',
  intro:'تقدر تحذف حسابك وبياناتك بنفسك من هنا، أو من التطبيق: الإعدادات ثم الحساب ثم «حذف الحساب». الحذف نهائي.',
  details:'بيتحذف: ملفك الشخصي، تقييماتك، مكافآتك، أصدقاؤك، الحظر، رسائلك المباشرة اللي أنت بعتها، الإشعارات، اشتراكات الإشعارات، وإيميل التواصل. المباريات اللي لعبتها ضد غيرك بتفضل في سجل الخصم باسم «Deleted player». البلاغات اللي قدمتها بتفضل للمراجعة الأمنية بدون ربطها بحسابك. النسخ الاحتياطية بتتمسح تلقائيًا خلال 35 يوم.',
  deleteNow:'احذف دلوقتي',
  noAccess:'مش قادر تدخل؟',
  contactStart:'ابعت إيميل لـ',
  contactEnd:'من نفس إيميل الحساب وهنحذفه خلال 30 يوم.',
  privacy:'سياسة الخصوصية',
 },
 en:{
  title:'Delete your PharChess account',
  intro:'You can delete your account and data here, or in the app: Settings, Account, Delete account. Deletion is permanent.',
  details:'Deleted: your profile, ratings, rewards, friends, blocks, the direct messages you sent, notifications, push subscriptions and email contact. Games you played against others stay in the opponent’s history with your name replaced by “Deleted player”. Reports you filed stay for safety review without a link to your account. Backups are removed automatically within 35 days.',
  deleteNow:'Delete now',
  noAccess:'No access to the app?',
  contactStart:'Email',
  contactEnd:'from your account email and we will delete it within 30 days.',
  privacy:'Privacy Policy',
 },
 fr:{
  title:'Supprimer votre compte PharChess',
  intro:'Vous pouvez supprimer votre compte et vos données ici ou dans l’application : Paramètres, Compte, Supprimer le compte. La suppression est définitive.',
  details:'Supprimés : profil, classements, récompenses, amis, blocages, messages directs envoyés, notifications, abonnements push et contact e-mail. Les parties jouées contre d’autres restent dans l’historique de l’adversaire sous le nom « Deleted player ». Les signalements restent pour la sécurité sans lien avec votre compte. Les sauvegardes sont supprimées automatiquement sous 35 jours.',
  deleteNow:'Supprimer maintenant',
  noAccess:'Vous ne pouvez pas accéder à l’application ?',
  contactStart:'Écrivez à',
  contactEnd:'depuis l’adresse e-mail de votre compte. Nous le supprimerons sous 30 jours.',
  privacy:'Politique de confidentialité',
 },
};

const deletionErrors:Record<string,{en:string;fr:string}>={
 'اكتب DELETE للتأكيد':{en:'Type DELETE to confirm.',fr:'Tapez DELETE pour confirmer.'},
 'الخدمة مش متاحة دلوقتي':{en:'The service is currently unavailable.',fr:'Le service est momentanément indisponible.'},
 'حساب مالك الموقع لا يتحذف من هنا':{en:'The site owner’s account cannot be deleted here.',fr:'Le compte du propriétaire du site ne peut pas être supprimé ici.'},
 'الحساب ده عضو في فريق الإدارة. اطلب إزالة صلاحياته الأول':{en:'Ask to have your admin permissions removed first.',fr:'Demandez d’abord le retrait de vos droits d’administration.'},
 'خلّص مبارياتك الجارية أو انسحب منها الأول':{en:'Finish or resign from your ongoing games first.',fr:'Terminez ou abandonnez d’abord vos parties en cours.'},
 'عندك بطولة لسه شغالة. ألغيها أو سلّمها الأول':{en:'Cancel or transfer your active tournament first.',fr:'Annulez ou transférez d’abord votre tournoi en cours.'},
 'تعذر حذف الحساب. جرّب تاني أو ابعت لنا إيميل':{en:'Could not delete your account. Try again or email us.',fr:'Impossible de supprimer votre compte. Réessayez ou écrivez-nous.'},
};

function returnToSite(event:MouseEvent<HTMLAnchorElement>){
 if(event.button!==0||event.ctrlKey||event.metaKey||event.shiftKey||event.altKey)return;
 if(!document.referrer||window.history.length<2)return;
 if(new URL(document.referrer).origin!==window.location.origin)return;
 event.preventDefault();
 window.history.back();
}

export function DeleteAccountContent(){
 const {language,t}=useI18n();
 const content=copy[language];
 useEffect(()=>{
  const frame=requestAnimationFrame(()=>{document.title=content.title});
  return ()=>cancelAnimationFrame(frame);
 },[content.title]);
 return <main className="legal-page delete-account-page" lang={language} dir={language==='ar'?'rtl':'ltr'}>
  <nav className="delete-account-nav">
   <a href="/" className="delete-account-back" onClick={returnToSite}>
    <span aria-hidden="true">{language==='ar'?'→':'←'}</span>
    {t('رجوع')}
   </a>
   <a href="/">{t('الصفحة الرئيسية')}</a>
  </nav>
  <h1>{content.title}</h1>
  <p>{content.intro}</p>
  <p>{content.details}</p>
  <h2>{content.deleteNow}</h2>
  <DeleteAccountForm/>
  <h2>{content.noAccess}</h2>
  <p>{content.contactStart} <a dir="ltr" href={'mailto:'+mail}>{mail}</a> {content.contactEnd}</p>
  <p><a href="/privacy">{content.privacy}</a></p>
 </main>;
}

function DeleteAccountForm(){
 const {language,t}=useI18n(),[user,setUser]=useState<{displayName:string}|null|undefined>(undefined),[text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[done,setDone]=useState(false);
 useEffect(()=>{fetch('/api/account',{cache:'no-store'}).then(r=>r.json() as Promise<{user:{displayName:string}|null}>).then(d=>setUser(d.user)).catch(()=>setUser(null))},[]);
 async function remove(){
  setBusy(true);
  setError('');
  try{
   const response=await fetch('/api/account/delete',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirm:'DELETE'})});
   if(!response.ok){
    const body=await response.json() as {error?:string};
    setError(body.error||'تعذر حذف الحساب');
    return;
   }
   try{await fetch('/api/auth/signout',{method:'POST'})}catch{}
   setDone(true);
  }catch{
   setError('تعذر حذف الحساب');
  }finally{
   setBusy(false);
  }
 }
 if(done)return <p role="status" className="small">{t('تم حذف حسابك وبياناتك.')}</p>;
 if(user===undefined)return <p className="small">…</p>;
 if(!user)return <p className="small">{t('سجّل الدخول من الصفحة الرئيسية، وبعدها ارجع لهنا لحذف حسابك.')} <a href="/">{t('الصفحة الرئيسية')}</a></p>;
 const errorMessage=language==='ar'?error:deletionErrors[error]?.[language]??t(error);
 return <div><p className="small">{t('اكتب DELETE لتأكيد حذف الحساب نهائيًا. مفيش رجوع.')}</p><input aria-label="DELETE" dir="ltr" value={text} onChange={e=>setText(e.target.value)} autoComplete="off"/><button className="gold-btn wide" disabled={busy||text!=='DELETE'} onClick={remove}>{t(busy?'جاري الحذف…':'احذف حسابي نهائيًا')}</button>{error&&<p role="alert" className="error">{errorMessage}</p>}</div>
}

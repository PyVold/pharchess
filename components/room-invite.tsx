'use client';

import {QRCodeSVG} from 'qrcode.react';
import {siteOrigin} from '../lib/client-runtime';
import {useState} from 'react';
import {post} from './community';
import {useI18n} from './i18n';
import {socialChanged, useSocial, type Friend} from './social-state';

export type InviteTarget = {target:string}|{code:string}|null;

export function InviteTargetField({friends,value,onChange,disabled=false}:{friends:Friend[];value:InviteTarget;onChange:(value:InviteTarget)=>void;disabled?:boolean}){
  const {t}=useI18n();
  return <fieldset className="room-invite-fields" disabled={disabled}>
    <legend>{t('ادعُ لاعب للغرفة')}</legend>
    <label>{t('اختار من الأصدقاء')}
      <select value={value&&'target' in value ? value.target : ''} onChange={event=>onChange(event.target.value ? {target:event.target.value} : null)}>
        <option value="">{t('اختار صديق')}</option>
        {friends.filter(friend=>friend.status==='accepted').map(friend=><option key={friend.public_id} value={friend.public_id}>
          {friend.name}{friend.online?' · '+t('متصل الآن'):''}
        </option>)}
      </select>
    </label>
    <label>{t('أو اكتب كود الصداقة')}
      <input dir="ltr" value={value&&'code' in value ? value.code : ''} onChange={event=>onChange(event.target.value ? {code:event.target.value} : null)}
        minLength={6} maxLength={6} autoComplete="off" autoCapitalize="characters" spellCheck={false}/>
    </label>
  </fieldset>;
}

export function RoomInvite({room}:{room:string}){
  const {t,language}=useI18n();
  const [qr,setQR]=useState(false);
  const label=language==='ar'?'امسح الرمز لدخول الغرفة':language==='fr'?'Scanner pour rejoindre la partie':'Scan to join the room';
  const social=useSocial(true);
  const [value,setValue]=useState<InviteTarget>(null);
  const [busy,setBusy]=useState(false);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  return <form className="room-invite-form" onSubmit={async event=>{
    event.preventDefault();
    if(!value||busy)return;
    setBusy(true);
    setError('');
    setMessage('');
    try{
      await post('/api/social',{action:'invite',room,...value});
      setValue(null);
      setMessage('تم إرسال التحدّي');
      socialChanged();
    }catch(failure){
      setError(failure instanceof Error ? failure.message : 'تعذر الاتصال');
    }finally{
      setBusy(false);
    }
  }}>
    <details onToggle={event=>setQR(event.currentTarget.open)}>
      <summary style={{cursor:'pointer',paddingBlock:10,textAlign:'center'}}>QR · {label}</summary>
      {qr&&<QRCodeSVG title={label} level="M" marginSize={4} size={224} style={{display:'block',margin:'8px auto',maxWidth:'100%',height:'auto'}} value={siteOrigin()+'/?room='+encodeURIComponent(room)+'&join=1'}/>}
    </details>
    <InviteTargetField friends={social?.friends||[]} value={value} disabled={busy} onChange={next=>{setValue(next);setMessage('');setError('')}}/>
    <button type="submit" className="gold-btn" disabled={!value||busy}>{t(busy?'جاري الإرسال…':'ابعت الدعوة')}</button>
    {message&&<p role="status">{t(message)}</p>}
    {error&&<p role="alert" className="error">{t(error)}</p>}
  </form>;
}

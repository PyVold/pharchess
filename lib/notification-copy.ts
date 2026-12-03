export type NoticeLanguage='ar'|'en'|'fr';
type NoticeText={title:string;body:string};
export type NoticePayload=NoticeText & {tag?:string;url:string};
type Foreign='en'|'fr';
type Pair=readonly [string,string];
const scheduled:Record<string,Pair>={
 'عندك ماتش مجدول':['You have a scheduled match','Vous avez un match programmé'],
 'موعد الماتش اتعدّل':['Your match was rescheduled','Votre match a été reprogrammé'],
 'الماتش المجدول اتلغى':['Your scheduled match was cancelled','Votre match programmé a été annulé'],
 'حان موعد الماتش المجدول':['It’s time for your scheduled match','C’est l’heure de votre match programmé'],
};
const tournaments:Record<string,Pair>={
 'خصمك جاهز في البطولة':['Your tournament opponent is ready','Votre adversaire est prêt pour le tournoi'],
 'تم تأكيد تسجيلك في البطولة':['Your tournament registration is confirmed','Votre inscription au tournoi est confirmée'],
 'طلب مشاركة يحتاج موافقة':['A registration request needs approval','Une demande d’inscription attend votre accord'],
 'البطولة بدأت — Tournament started':['The tournament has started','Le tournoi a commencé'],
 'نتائج البطولة جاهزة':['Tournament results are ready','Les résultats du tournoi sont disponibles'],
 'البطولة اتلغت':['The tournament was cancelled','Le tournoi a été annulé'],
 'إعلان جديد في البطولة':['New tournament announcement','Nouvelle annonce du tournoi'],
 'أكد حضورك قبل بداية البطولة':['Check in before the tournament starts','Confirmez votre présence avant le début du tournoi'],
 'جائزة بطولة جديدة في بروفايلك':['New tournament award on your profile','Nouvelle récompense de tournoi sur votre profil'],
};
const pick=(v:Pair,language:Foreign)=>v[language==='en'?0:1];
function table(table:Record<string,Pair>,key:string,lang:Foreign){
 return Object.hasOwn(table,key)?pick(table[key],lang):undefined;
}
function timeControl(raw:string,lang:Foreign){
 if(raw==='بدون وقت')return lang==='en'?'Untimed':'Sans limite de temps';
 const m=/^([\d.]+) (دقيقة|دقايق|أيام لكل نقلة)$/.exec(raw);
 if(!m)return raw;
 const n=Number(m[1]);
 if(!Number.isFinite(n))return raw;
 return m[2]==='أيام لكل نقلة'
  ? lang==='en'?`${n} ${n===1?'day':'days'} per move`:`${n} ${n===1?'jour':'jours'} par coup`
  : `${n} min`;
}
function gameLabel(raw:string,lang:Foreign){
 const prefix='تحدي مع ';
 return raw.startsWith(prefix)?(lang==='en'?'Challenge with ':'Défi contre ')+raw.slice(prefix.length):raw;
}

export function notificationCopy(payload:NoticePayload,language:NoticeLanguage):NoticeText{
 const {title,body,tag=''}=payload;
 if(language==='ar')return {title,body};
 if(tag.startsWith('scheduled-match:'))return {title:table(scheduled,title,language)??title,body};
 if(tag.startsWith('tournament-')){
  const m=/^(Pharaoh Chess|PharChess) · (.+)$/.exec(title);
  const label=m&&table(tournaments,m[2],language);
  return {title:m&&label?m[1]+' · '+label:title,body};
 }
 if(tag==='push-test'&&body==='الإشعارات شغالة — Notifications are working'){
  return {title,body:language==='en'?'Notifications are working.':'Les notifications fonctionnent.'};
 }
 if(title.startsWith('PharChess · ')){
  const actor=title.slice('PharChess · '.length);
  if(tag==='friend-accepted'&&body===actor+' قبل طلب صداقتك')
   return {title,body:language==='en'?`${actor} accepted your friend request.`:`${actor} a accepté votre demande d’amitié.`};
  if(tag.startsWith('friend-')&&body===actor+' أرسل لك طلب صداقة')
   return {title,body:language==='en'?`${actor} sent you a friend request.`:`${actor} vous a envoyé une demande d’amitié.`};
  const prefix=actor+' يتحداك في ماتش ';
  if(tag.startsWith('challenge-')&&body.startsWith(prefix)){
   let raw=body.slice(prefix.length),mode='';
   for(const [key,labels] of [
    ['الملك السري · ',['Secret King','Roi secret']],
    ['فاهمني؟ · ',['Fahmni?','Fahmni?']],
   ] as const)if(raw.startsWith(key)){mode=pick(labels,language)+' · ';raw=raw.slice(key.length);break}
   const invited=language==='en'?`${actor} challenged you to a match.`:`${actor} vous défie dans un match.`;
   return {title,body:invited+' '+mode+timeControl(raw,language)};
  }
 }
 if(tag.startsWith('game-')){
  const turn='دورك في اللعب · ',timer='الوقت قرب يخلص · ';
  if(tag.endsWith('-turn')&&title.startsWith(turn)){
   const rawLabel=title.slice(turn.length),label=gameLabel(rawLabel,language),prefix='دورك في '+rawLabel+' · ';
   const labelTitle=(language==='en'?'Your move':'À vous de jouer')+' · '+label;
   return {title:labelTitle,body:body.startsWith(prefix)?labelTitle+' · '+timeControl(body.slice(prefix.length),language):body};
  }
  if(tag.endsWith('-time')&&title.startsWith(timer)){
   const rawLabel=title.slice(timer.length),label=gameLabel(rawLabel,language),prefix='الحق العب في '+rawLabel+' · متبقي حوالي ';
   const m=body.startsWith(prefix)&&/^(\d+) (ساعة|دقيقة)$/.exec(body.slice(prefix.length));
   const labelTitle=(language==='en'?'Time is running out':'Le temps presse')+' · '+label;
   if(!m)return {title:labelTitle,body};
   const hours=m[2]==='ساعة',n=Number(m[1]);
   const unit=hours?(language==='en'?(n===1?'hour':'hours'):(n===1?'heure':'heures')):'min';
   return {title:labelTitle,body:language==='en'?`About ${n} ${unit} left in ${label}.`:`Il reste environ ${n} ${unit} dans ${label}.`};
  }
 }
 return {title,body}; // Sender names, direct messages, and custom announcements are authored content.
}

export function withPushLocales(payload:NoticePayload){
 const en=notificationCopy(payload,'en'),fr=notificationCopy(payload,'fr');
 return en.title===payload.title&&en.body===payload.body&&fr.title===payload.title&&fr.body===payload.body
  ?payload:{...payload,localized:{en,fr}};
}

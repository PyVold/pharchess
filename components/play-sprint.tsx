import {sprintLink} from '../lib/sprint-invite';
import {useI18n} from './i18n';
export function PlaySprint({body}:{body:string}){
 const {language}=useI18n(),href=sprintLink(body);
 if(!href)return <p dir="auto">{body}</p>;
 return <p>Mate Sprint · 60s<br/><a className="gold-btn" style={{display:'inline-flex',marginTop:6}} href={href}>{language==='ar'?'العب التحدي':language==='fr'?'Relever le défi':'Play challenge'}</a></p>
}

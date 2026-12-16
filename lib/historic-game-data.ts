import {Chess} from 'chess.js';
export type LocalText={ar:string;en:string;fr:string};
export type HistoricGame={id:string;title:LocalText;description:LocalText;pgn:string;source:string};
export type HistoricCatalog={revision:string;games:HistoricGame[];bundledIds?:string[]};
function texts(raw:unknown,max:number,required=false):LocalText{const value=typeof raw==='string'?{ar:raw,en:raw,fr:raw}:raw as Partial<LocalText>;if(!value||typeof value!=='object')throw Error('اكتب عنوان المباراة');const fallback=String(value.ar||value.en||value.fr||'').trim();if(required&&!fallback)throw Error('اكتب عنوان المباراة');const out={ar:String(value.ar||fallback).trim(),en:String(value.en||fallback).trim(),fr:String(value.fr||fallback).trim()};if(Object.values(out).some(s=>s.length>max))throw Error('النص أطول من الحد المسموح');return out}
export function validateHistoric(data:Record<string,unknown>):HistoricGame{
 if(typeof data.pgn!=='string'||data.pgn.length>20000)throw Error('ملف PGN غير صالح أو كبير');const c=new Chess();try{c.loadPgn(data.pgn)}catch{throw Error('نقلات المباراة غير صالحة')}
 const headers=c.getHeaders();if(!c.history().length||c.history().length>600||!headers.White?.trim()||headers.White==='?'||!headers.Black?.trim()||headers.Black==='?'||!['1-0','0-1','1/2-1/2'].includes(headers.Result))throw Error('أضف أسماء اللاعبين ونتيجة المباراة في PGN');
 for(const name of ['WhiteElo','BlackElo'])if(headers[name]&&!/^\d{3,4}$/.test(headers[name]))c.removeHeader(name);
 c.deleteComments();let source=String(data.source||'').trim();if(source){try{const url=new URL(source);if(url.protocol!=='https:'||url.username||url.password||source.length>500)throw Error()}catch{throw Error('المصدر لازم يكون رابط HTTPS صحيح')}}
 return {id:crypto.randomUUID().replaceAll('-','').slice(0,16),title:texts(data.title,100,true),description:texts(data.description||'',600),pgn:c.pgn(),source};
}
export function historicIdentity(pgn:string){const fen=/^\[FEN "([^"\n]+)"\]/m.exec(pgn)?.[1]||'start';return fen+'|'+pgn.replace(/^\[[^\n]*\]\s*/gm,'').replace(/\{[^}]*\}/g,'').replace(/\d+\.(?:\.\.)?|[!?+#]/g,'').replace(/\s+/g,' ').trim()}
export function historicMetadata(pgn:string){const h:Record<string,string>={};for(const m of pgn.matchAll(/^\[(\w+) "(.*)"\]$/gm))h[m[1]]=m[2];const elo=(key:string)=>/^\d{3,4}$/.test(h[key]||'')?h[key]:'';const moves=pgn.replace(/^\[[^\n]*\]\s*/gm,'').replace(/\{[^}]*\}/g,'').replace(/\d+\.(?:\.\.)?|1-0|0-1|1\/2-1\/2|\*/g,'').trim().split(/\s+/).filter(Boolean).length;return {white:(h.White||'').trim(),black:(h.Black||'').trim(),whiteElo:elo('WhiteElo'),blackElo:elo('BlackElo'),year:/\b\d{4}\b/.exec(h.Date||'')?.[0]||'',date:(h.Date||'').replace(/\.\?\?/g,''),event:h.Event,site:h.Site==='?'?'':h.Site,result:h.Result,moves:Math.ceil(moves/2)}}

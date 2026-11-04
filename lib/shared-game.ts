import {Chess} from 'chess.js';
export const validShare=(id:string)=>/^[a-f0-9]{32}$/.test(id);
export const validClassic=(id:string)=>/^historic-\d{2}$/.test(id)||/^[a-f0-9]{16}$/.test(id);
export function publicGamePgn(pgn:unknown){
 if(typeof pgn!=='string'||pgn.length>60000)throw Error('ملف المباراة غير صالح');const c=new Chess();try{c.loadPgn(pgn)}catch{throw Error('ملف المباراة غير صالح')}
 if(!c.history().length||c.history().length>600||!['1-0','0-1','1/2-1/2'].includes(c.getHeaders().Result))throw Error('مشاركة النقلات متاحة للمباريات المنتهية فقط');
 const allowed=new Set(['Event','Site','Date','Round','White','Black','Result','WhiteElo','BlackElo','WhiteType','BlackType','ECO','Opening','TimeControl','SetUp','FEN']);for(const key of Object.keys(c.getHeaders()))if(!allowed.has(key))c.removeHeader(key);c.deleteComments();return c.pgn();
}

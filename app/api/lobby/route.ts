import {expirePendingGames} from '../../../lib/pending-games';
import {joined} from '../../../lib/game';
import {env} from 'cloudflare:workers';
import type {Room} from '../../../lib/game';
export const dynamic='force-dynamic';
export async function GET(){try{if(!env.DB)throw Error();const database=env.DB.withSession('first-primary');await expirePendingGames(database);const rows=await database.prepare("SELECT r.state, c.seconds, c.created FROM challenges c JOIN rooms r ON r.id=c.room_id WHERE c.created>? AND json_extract(r.state,'$.ended') IS NULL ORDER BY c.created DESC LIMIT 24").bind(Date.now()-86400000).all<{state:string;seconds:number;created:number}>();return Response.json({challenges:rows.results.flatMap(row=>{const r:Room=JSON.parse(row.state);return !r.lock&&!joined(r)&&!r.ended?[{id:r.id,name:r.names[r.creatorColor||'w'],creatorColor:r.creatorColor||'w',seconds:row.seconds,increment:(r.clock?.incrementMs||0)/1000,created:row.created}]:[]})},{headers:{'Cache-Control':'no-store'}})}catch{return Response.json({error:'تعذر تحميل التحديات. جرّب تاني'},{status:503})}}

import {env} from 'cloudflare:workers';
import {response} from '../../../lib/community';
import {titleCatalog} from '../../../lib/title-catalog';
export const dynamic='force-dynamic';
export async function GET(){try{const catalog=await titleCatalog(env.DB!.withSession('first-primary'));return response({...catalog,items:catalog.items.filter(t=>!t.deleted)})}catch{return response({error:'تعذر تحميل الألقاب'},503)}}

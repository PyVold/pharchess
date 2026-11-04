import {env} from 'cloudflare:workers';
import {pageShareMetadata,type ShareQuery} from '../lib/share-metadata';
import Home from './home-client';
export const dynamic='force-dynamic';
export async function generateMetadata({searchParams}:{searchParams:Promise<ShareQuery>}){return pageShareMetadata(await searchParams,env.DB?.withSession('first-primary'))}
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){const q=await searchParams;const room=typeof q.room==='string'&&/^[a-f0-9]{12}$/.test(q.room)?q.room:'';return <Home initialRoom={room}/>}

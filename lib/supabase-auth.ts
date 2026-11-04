import {createServerClient} from '@supabase/ssr';
import {cookies} from 'next/headers';
import {env} from 'cloudflare:workers';
export const AUTH_ORIGIN='https://pharchess.com';
export function safeAuthReturn(value:string|null){if(!value||!value.startsWith('/')||value.startsWith('//'))return '/';try{const url=new URL(value,AUTH_ORIGIN);if(url.origin!==AUTH_ORIGIN||url.pathname.startsWith('/api/')||url.pathname.includes('callback')||url.pathname.includes('signout')||url.pathname.includes('signin'))return '/';return url.pathname+url.search}catch{return '/'}}
export async function authClient(){if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return null;const jar=await cookies();return createServerClient(env.SUPABASE_URL,env.SUPABASE_PUBLISHABLE_KEY,{cookieOptions:{secure:true,sameSite:'lax',path:'/',httpOnly:true},cookies:{getAll:()=>jar.getAll(),setAll:items=>{for(const {name,value,options} of items)jar.set(name,value,options)}}})}
export async function googleEnabled(){if(!env.SUPABASE_URL||!env.SUPABASE_PUBLISHABLE_KEY)return false;try{const r=await fetch(env.SUPABASE_URL+'/auth/v1/settings',{headers:{apikey:env.SUPABASE_PUBLISHABLE_KEY},signal:AbortSignal.timeout(5000)});if(!r.ok)return false;const data=await r.json() as {external?:{google?:boolean}};return data.external?.google===true}catch{return false}}

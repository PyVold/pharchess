'use client';
import {useEffect} from 'react';
type Event={kind:'live_view'|'historic_view'|'custom_open'|'custom_start';target?:string;mode?:'local'|'computer';session?:string};
// Serialize the first requests so anonymous views share one server-issued cookie.
let queue=Promise.resolve();const pending=new Set<string>();
export function trackUsage(event:Event){const key=JSON.stringify(event);if(pending.has(key))return;pending.add(key);queue=queue.then(async()=>{try{await fetch('/api/usage',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:key,keepalive:true})}catch{}finally{pending.delete(key)}});}
export function useUsageView(kind:'live_view'|'historic_view'|'custom_open',target='',enabled=true,viewKey=''){useEffect(()=>{if(enabled)trackUsage({kind,target})},[kind,target,enabled,viewKey]);}

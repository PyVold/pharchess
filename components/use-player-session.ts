 'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';
import {PlayerSession} from '../lib/player-session';
import {watchSessionRequests} from '../lib/watch-session-requests';
export function usePlayerSession(){
 const [session]=useState(()=>new PlayerSession()),state=useSyncExternalStore(session.subscribe,session.snapshot,session.snapshot);
 useEffect(()=>{
  let retry:ReturnType<typeof setTimeout>,stopped=false,lastCheck=-Infinity;
  const check=()=>{if(document.hidden||performance.now()-lastCheck<1000)return;lastCheck=performance.now();clearTimeout(retry);void session.check().catch(()=>{if(!stopped)retry=setTimeout(check,5000)})};
  const restore=watchSessionRequests(window,()=>{void session.check().then(user=>{if(!stopped&&!user)window.dispatchEvent(new Event('pharaoh-login-required'))}).catch(()=>{})});
  check();const visible=()=>{if(!document.hidden)check()};
  window.addEventListener('pageshow',check);window.addEventListener('focus',check);window.addEventListener('online',check);document.addEventListener('visibilitychange',visible);
  return()=>{stopped=true;clearTimeout(retry);restore();window.removeEventListener('pageshow',check);window.removeEventListener('focus',check);window.removeEventListener('online',check);document.removeEventListener('visibilitychange',visible)};
 },[session]);
 return {...state,refresh:session.check,setUser:session.setUser};
}

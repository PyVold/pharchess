'use client';
import {createContext,useContext,useEffect,useRef} from 'react';
import {MoveAudio,soundForMove,type MoveSound} from '../lib/move-audio';
import {readPreferences} from '../lib/preferences';

export const BoardSound=createContext<((cue:MoveSound)=>void)|null>(null);

// The main shell owns its audio context. Standalone puzzles unlock on the first move.
export function useBoardSound(){
 const shared=useContext(BoardSound);
 const local=useRef<MoveAudio|null>(null);
 useEffect(()=>()=>{local.current?.dispose();local.current=null},[]);
 return (san:string)=>{
  const cue=soundForMove({check:false,history:[san]});
  if(shared){shared(cue);return}
  const engine=local.current??=new MoveAudio(()=>readPreferences().sound);
  engine.unlock();
  void engine.play(cue);
 };
}

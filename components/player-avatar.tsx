 'use client';
import {isBotId} from '../lib/bot-identities';
import {siteAsset} from '../lib/client-runtime';
import {useState} from 'react';
import {Piece} from './chess-pieces';
export function PlayerAvatar({avatar,player,color='w'}:{avatar?:string;player?:string;color?:'w'|'b'}){const [failed,setFailed]=useState('');const src=siteAsset(isBotId(player)?'/icons/robot.svg':avatar?.startsWith('/api/avatar?id=')?avatar:player?'/api/avatar?player='+encodeURIComponent(player):'');return src&&failed!==src?<img className="player-photo" src={src} alt="" onError={()=>setFailed(src)}/>:<Piece type={avatar&&['k','q','r','b','n','p'].includes(avatar)?avatar:'k'} color={color}/>}

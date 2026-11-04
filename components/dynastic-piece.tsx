import {useId} from 'react';
import atlases from '../data/dynasty-atlases.json';
export function DynasticPiece({set,type,color}:{set:keyof typeof atlases;type:string;color:string}){
 const id=useId().replace(/:/g,''),atlas=atlases[set],column=['q','k','r','b','n','p'].indexOf(type),box=atlas.boxes[color==='w'?0:1][column];if(!box)return null;
 const [x,y,width,height]=box,pad=Math.max(width,height)*.06;
 return <svg className={'piece-dynastic dynasty-'+set} viewBox={`${x-pad} ${y-pad} ${width+pad*2} ${height+pad*2}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true"><defs><clipPath id={'dynasty-'+id}><rect x={x} y={y} width={width} height={height}/></clipPath></defs><image href={atlas.src} width={atlas.width} height={atlas.height} clipPath={`url(#dynasty-${id})`}/></svg>
}

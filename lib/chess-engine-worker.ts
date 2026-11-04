import {search} from './chess-engine';
self.onmessage=(event:MessageEvent<{fen:string;depth:number;id:number}>)=>{try{self.postMessage({id:event.data.id,...search(event.data.fen,event.data.depth,1500)})}catch{self.postMessage({id:event.data.id,error:true})}};

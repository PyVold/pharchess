import type {Color,Game} from '../components/chess-types';

// Selection is local intent, so an opponent move must not clear it.
export function retainSelection(selected:string|null,previous:Game|null,next:Game,color:Color|null):string|null {
 if(!selected||!color||!previous||previous.id!==next.id||(previous.round||1)!==(next.round||1)||next.result)return null;
 const piece=previous.board.find(p=>p.square===selected&&p.color===color);
 return piece&&next.board.some(p=>p.square===selected&&p.color===color&&p.type===piece.type)?selected:null;
}

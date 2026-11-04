import {Chess,validateFen,type Color} from 'chess.js';
export type CustomPiece={square:string;type:string;color:Color};
export function customFen(pieces:CustomPiece[],turn:Color){
 const rows=[];
 for(let rank=8;rank>=1;rank--){let row='',empty=0;for(const file of 'abcdefgh'){const p=pieces.find(p=>p.square===file+rank);if(!p){empty++;continue}if(empty){row+=empty;empty=0}row+=p.color==='w'?p.type.toUpperCase():p.type;}if(empty)row+=empty;rows.push(row)}
 // Arbitrary setups have no castling or en-passant history.
 return rows.join('/')+' '+turn+' - - 0 1';
}
export function validateCustomPosition(pieces:CustomPiece[],turn:Color):string|null{
 if(['w','b'].some(c=>pieces.filter(p=>p.color===c&&p.type==='k').length!==1))return 'حط ملكة واحدة لكل لون';
 if(pieces.some(p=>p.type==='p'&&/[18]$/.test(p.square)))return 'البيدق مينفعش يكون في أول أو آخر صف';
 const kings=pieces.filter(p=>p.type==='k');
 if(Math.abs(kings[0].square.charCodeAt(0)-kings[1].square.charCodeAt(0))<=1&&Math.abs(Number(kings[0].square[1])-Number(kings[1].square[1]))<=1)return 'الملكتين مينفعش يكونوا جنب بعض';
 const fen=customFen(pieces,turn);
 if(!validateFen(fen).ok)return 'التشكيلة غير صالحة';
 // The side that just moved cannot have left its king in check.
 const previous=new Chess(customFen(pieces,turn==='w'?'b':'w'));
 if(previous.isCheck())return 'ملكة الطرف اللي مش عليه الدور مينفعش تكون في كش';
 return null;
}
export function initialCustomPieces():CustomPiece[]{return new Chess().board().flat().filter(p=>p!==null).map(p=>({square:p.square,type:p.type,color:p.color}))}
export function placeCustomPiece(pieces:CustomPiece[],square:string,piece:{type:string;color:Color}|null):CustomPiece[]{
 if(!/^[a-h][1-8]$/.test(square))return pieces;
 let next=pieces.filter(p=>p.square!==square);
 if(piece){if(piece.type==='k')next=next.filter(p=>!(p.type==='k'&&p.color===piece.color));next.push({...piece,square})}return next;
}

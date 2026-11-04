export function victoryFor(result:string|null,color:'w'|'b'|null):boolean{
 return !!color&&result===(color==='w'?'white-win':'black-win');
}

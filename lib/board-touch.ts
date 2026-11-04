/** Safari needs a non-passive touch listener in addition to pointer handlers. */
export function containBoardTouch(board:HTMLElement){
 const prevent=(event:TouchEvent)=>{if(event.touches.length===1&&event.cancelable)event.preventDefault()};
 board.addEventListener('touchstart',prevent,{passive:false});
 board.addEventListener('touchmove',prevent,{passive:false});
 return()=>{board.removeEventListener('touchstart',prevent);board.removeEventListener('touchmove',prevent)};
}

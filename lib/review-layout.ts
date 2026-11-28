/** Fit the board, player names and replay controls above any fixed navigation. */
export function reviewColumnSize({width,height,top,chrome,rail,bottom,minWidth=1}:{minWidth?:number;width:number;height:number;top:number;chrome:number;rail:number;bottom:number}){
 const available=Math.max(1,height-Math.max(0,top)-Math.max(0,bottom)-8);
 return {width:Math.floor(Math.max(1,Math.min(width,Math.max(minWidth,available-Math.max(0,chrome)+Math.max(0,rail))))),height:Math.floor(available)};
}

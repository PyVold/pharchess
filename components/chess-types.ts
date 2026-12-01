export type Color='w'|'b';
export type Man={square:string;type:string;color:Color};
export type Legal={from:string;to:string;promotion:string|null};
export type LiveClock={perMove?:boolean;initialMs:number;incrementMs?:number;remaining:{w:number;b:number};active:Color;running:boolean;delayMs:number};
export type Game={scheduledMatchId?:string;guestMatch?:boolean;guestJoin?:boolean;computers?:{w:boolean;b:boolean};seriesScore?:{w:number;b:number};seriesEpoch?:number;firstReplyDeadline?:number|null;canAbort?:{w:boolean;b:boolean};creatorColor?:Color;tournamentId?:string;tournamentTitle?:string;tournamentRound?:number;spectatorDelayed?:boolean;spectatorDelayMs?:number;id:string;rated?:boolean;created?:number;visibility?:'private'|'public';round?:number;names:{w:string;b:string};joined:boolean;history:string[];version:number;fen:string;board:Man[];turn:Color;check:boolean;result:string|null;draw:Color|null;rematch:Color[];legal:Legal[];pgn:string;last:{from:string;to:string;captured:string|null;color:Color}|null;serverNow:number;sceneUntil:number;clock:LiveClock|null};
export type Seat={token:string;color:Color};
export const labels:Record<string,string>={p:'بيدق',n:'حصان',b:'فيل',r:'رخ',q:'ملك',k:'ملكة'};
export const colorName=(c:Color)=>c==='w'?'الأبيض':'الأسود';

export type ChatMessage={id:string;color:'w'|'b';body:string;created:number};
export type ChatCursor={created:number;id:string};
export function newerMessage(m:ChatCursor,c:ChatCursor){return m.created>c.created||(m.created===c.created&&m.id>c.id)}
export function unreadMessages(messages:ChatMessage[],color:'w'|'b'|undefined,cursor:ChatCursor){return color?messages.filter(m=>m.color!==color&&newerMessage(m,cursor)):[]}
export function latestCursor(messages:ChatMessage[],cursor:ChatCursor){return messages.reduce((c,m)=>newerMessage(m,c)?{created:m.created,id:m.id}:c,cursor)}

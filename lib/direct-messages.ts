import type {Database} from './community';

export const messagePageSize=40;
export const messageLength=1000;
export const isSequence=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0;

const availablePair=`
 f.status='accepted'
 AND NOT EXISTS(SELECT 1 FROM blocks b WHERE
  (b.owner=f.sender AND b.target=f.recipient) OR (b.owner=f.recipient AND b.target=f.sender))
`;

export type MessagePeer={public_id:string;name:string;avatar:string};
export type MessageThread=MessagePeer&{body:string;created:number;unread:number;muted:number};
export type DirectMessage={sequence:number;mine:number;body:string;created:number;reply_to:number|null;reply_body:string|null};
export type MessagePage={peer:MessagePeer;messages:DirectMessage[];hasOlder:boolean;readThrough:number;peerReadThrough:number;muted:boolean};

export async function unreadMessageCount(db:Database,user:string){
 const row=await db.prepare(`
  SELECT COUNT(*) count FROM direct_messages m
  JOIN friendships f ON f.id=m.thread
  LEFT JOIN direct_message_state s ON s.thread=m.thread AND s.user_id=m.recipient
  WHERE m.recipient=? AND m.sequence>COALESCE(s.last_read,0) AND COALESCE(s.muted,0)=0
   AND ${availablePair}
 `).bind(user).first<{count:number}>();
 return row?.count??0;
}

export async function listMessageThreads(db:Database,user:string){
 const result=await db.prepare(`
  SELECT p.public_id, p.avatar, profile.display_name name, last.body, last.created,
   COALESCE(s.muted,0) muted,
   (SELECT COUNT(*) FROM direct_messages m WHERE m.thread=f.id AND m.recipient=?
    AND m.sequence>COALESCE(s.last_read,0)) unread
  FROM friendships f
  JOIN social_profiles p ON p.user_id=CASE WHEN f.sender=? THEN f.recipient ELSE f.sender END
  JOIN player_profiles profile ON profile.user_id=p.user_id
  JOIN direct_messages last ON last.sequence=(SELECT MAX(sequence) FROM direct_messages WHERE thread=f.id)
  LEFT JOIN direct_message_state s ON s.thread=f.id AND s.user_id=?
  WHERE (f.sender=? OR f.recipient=?) AND ${availablePair}
  ORDER BY last.sequence DESC
 `).bind(user,user,user,user,user).all<MessageThread>();
 return result.results;
}

export async function messagePair(db:Database,user:string,peer:string){
 return db.prepare(`
  SELECT f.id thread,p.user_id userId,p.public_id,p.avatar,profile.display_name name
  FROM social_profiles p JOIN player_profiles profile ON profile.user_id=p.user_id
  JOIN friendships f ON f.id=CASE WHEN ?<p.user_id THEN ?||':'||p.user_id ELSE p.user_id||':'||? END
  WHERE p.public_id=? AND ${availablePair}
 `).bind(user,user,user,peer).first<MessagePeer&{thread:string;userId:string}>();
}

export async function loadMessagePage(db:Database,user:string,pair:NonNullable<Awaited<ReturnType<typeof messagePair>>>,before:number|null){
 const [rows,states]=await db.batch([
  db.prepare(`SELECT m.sequence,m.sender=? mine,m.body,m.created,m.reply_to,r.body reply_body
   FROM direct_messages m LEFT JOIN direct_messages r ON r.sequence=m.reply_to AND r.thread=m.thread
   WHERE m.thread=? AND m.sequence<? ORDER BY m.sequence DESC LIMIT ?`)
   .bind(user,pair.thread,before??Number.MAX_SAFE_INTEGER,messagePageSize+1),
  db.prepare('SELECT user_id,last_read,muted FROM direct_message_state WHERE thread=? AND user_id IN (?,?)').bind(pair.thread,user,pair.userId),
 ]);
 const messages=(rows.results as DirectMessage[]).slice(0,messagePageSize).reverse();
 const memberState=states.results as {user_id:string;last_read:number;muted:number}[];
 const read=memberState.find(row=>row.user_id===user),peerRead=memberState.find(row=>row.user_id===pair.userId);
 return {
  peer:{public_id:pair.public_id,name:pair.name,avatar:pair.avatar},
  messages,hasOlder:rows.results.length>messagePageSize,readThrough:Number(read?.last_read||0),
  peerReadThrough:Number(peerRead?.last_read||0),muted:!!read?.muted,
 } satisfies MessagePage;
}

export async function sendDirectMessage(db:Database,user:string,thread:string,recipient:string,nonce:string,body:string,replyTo:number|null){
 return db.prepare(`
  INSERT INTO direct_messages(thread,sender,recipient,nonce,body,reply_to,created)
  SELECT f.id,?,?,?,?,?,? FROM friendships f WHERE f.id=? AND ${availablePair}
   AND (? IS NULL OR EXISTS(SELECT 1 FROM direct_messages WHERE sequence=? AND thread=f.id))
   AND NOT EXISTS(SELECT 1 FROM platform_settings WHERE key='chat_enabled' AND value='false')
   AND NOT EXISTS(SELECT 1 FROM admin_controls WHERE user_id=? AND (chat_until=-1 OR chat_until>?))
  ON CONFLICT(sender,nonce) DO NOTHING
  RETURNING sequence
 `).bind(user,recipient,nonce,body,replyTo,Date.now(),thread,replyTo,replyTo,user,Date.now()).first<{sequence:number}>();
}

export async function markDirectMessagesRead(db:Database,user:string,thread:string,through:number){
 await db.prepare(`
  INSERT INTO direct_message_state(user_id,thread,last_read)
  SELECT ?,thread,MAX(sequence) FROM direct_messages WHERE thread=? AND recipient=? AND sequence<=?
  GROUP BY thread ON CONFLICT(user_id,thread) DO UPDATE SET last_read=MAX(last_read,excluded.last_read)
 `).bind(user,thread,user,through).run();
}

export async function muteDirectMessages(db:Database,user:string,thread:string,muted:boolean){
 await db.prepare(`INSERT INTO direct_message_state(user_id,thread,muted) VALUES(?,?,?)
  ON CONFLICT(user_id,thread) DO UPDATE SET muted=excluded.muted`).bind(user,thread,Number(muted)).run();
}

const previewSegments=new Intl.Segmenter();
const previewLimit=120;

function messagePreview(body:string){
 const text=body.replace(/\s+/g,' ').trim();
 if(text.length<=previewLimit)return text;
 let end=0;
 for(const {index,segment} of previewSegments.segment(text)){
  if(index+segment.length>=previewLimit)break;
  end=index+segment.length;
 }
 return text.slice(0,end).trimEnd()+'…';
}

export async function directMessageNotification(db:Database,sender:string,recipient:string,thread:string,sequence:number){
 const message=await db.prepare(`
  SELECT p.public_id,profile.display_name,message.body FROM direct_messages message
  JOIN social_profiles p ON p.user_id=message.sender
  JOIN player_profiles profile ON profile.user_id=message.sender
  JOIN friendships f ON f.id=message.thread
  LEFT JOIN direct_message_state s ON s.thread=f.id AND s.user_id=message.recipient
  WHERE message.sequence=? AND message.thread=? AND message.sender=? AND message.recipient=? AND ${availablePair}
   AND COALESCE(s.muted,0)=0 AND message.sequence>COALESCE(s.last_read,0)
   AND NOT EXISTS(SELECT 1 FROM direct_messages m WHERE m.thread=f.id AND m.recipient=message.recipient
     AND m.sequence>COALESCE(s.last_read,0) AND m.sequence<message.sequence)
 `).bind(sequence,thread,sender,recipient).first<{public_id:string;display_name:string;body:string}>();
 if(!message)return null;
 return {
  title:message.display_name,
  body:messagePreview(message.body),
  url:'/?section=messages&peer='+encodeURIComponent(message.public_id),
  tag:'message-'+message.public_id,
 };
}

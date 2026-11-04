const text=(value:string)=>new TextEncoder().encode(value);
export const decodePushKey=(value:string)=>Uint8Array.from(atob(value.replace(/-/g,'+').replace(/_/g,'/')),c=>c.charCodeAt(0));
function concat(...parts:Uint8Array[]){const out=new Uint8Array(parts.reduce((n,p)=>n+p.length,0));let at=0;for(const part of parts){out.set(part,at);at+=part.length}return out}
export function validPushKeys(value:unknown):value is {p256dh:string;auth:string}{try{const v=value as {p256dh:string;auth:string};if(typeof v?.p256dh!=='string'||typeof v?.auth!=='string'||v.p256dh.length>100||v.auth.length>32)return false;const key=decodePushKey(v.p256dh);return key.length===65&&key[0]===4&&decodePushKey(v.auth).length===16}catch{return false}}
export async function derivePushKey(ikm:Uint8Array,salt:Uint8Array,info:Uint8Array,length:number){const key=await crypto.subtle.importKey('raw',ikm as BufferSource,'HKDF',false,['deriveBits']);return new Uint8Array(await crypto.subtle.deriveBits({name:'HKDF',hash:'SHA-256',salt:salt as BufferSource,info:info as BufferSource},key,length*8))}
/** RFC 8291 / RFC 8188: a single aes128gcm record with final delimiter 0x02. */
export async function encryptPush(payload:unknown,keys:{p256dh:string;auth:string}){
 if(!validPushKeys(keys))throw Error('Invalid push keys');const plaintext=text(JSON.stringify(payload));if(plaintext.length>3000)throw Error('Push payload too large');
 const ua=decodePushKey(keys.p256dh),auth=decodePushKey(keys.auth),pair=await crypto.subtle.generateKey({name:'ECDH',namedCurve:'P-256'},true,['deriveBits']);
 const server=new Uint8Array(await crypto.subtle.exportKey('raw',pair.publicKey)),receiver=await crypto.subtle.importKey('raw',ua,{name:'ECDH',namedCurve:'P-256'},false,[]);
 const shared=new Uint8Array(await crypto.subtle.deriveBits({name:'ECDH',public:receiver},pair.privateKey,256));
 const ikm=await derivePushKey(shared,auth,concat(text('WebPush: info\0'),ua,server),32),salt=crypto.getRandomValues(new Uint8Array(16));
 const cek=await derivePushKey(ikm,salt,text('Content-Encoding: aes128gcm\0'),16),nonce=await derivePushKey(ikm,salt,text('Content-Encoding: nonce\0'),12);
 const key=await crypto.subtle.importKey('raw',cek,'AES-GCM',false,['encrypt']);const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv:nonce},key,concat(plaintext,new Uint8Array([2]))));
 const header=new Uint8Array(21);header.set(salt);new DataView(header.buffer).setUint32(16,4096);header[20]=server.length;return concat(header,server,encrypted);
}

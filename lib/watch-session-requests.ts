/** Observe account failures once for the whole app. Never retry a mutation. */
export function watchSessionRequests(host:Pick<Window,'fetch'|'location'>,onExpired:()=>void){
 const original=host.fetch;
 const accountPaths=new Set(['/api/avatar','/api/account','/api/profile','/api/social','/api/matchmaking','/api/tournaments','/api/notifications','/api/admin']);
 const observed:typeof fetch=async(input,init)=>{
  const response=await original.call(host,input,init);
  const url=new URL(typeof input==='string'?input:input instanceof URL?input.href:input.url,host.location.href);
  if(url.origin===host.location.origin&&accountPaths.has(url.pathname)){
   if(response.status===401)onExpired();
   else if(response.ok&&['/api/account','/api/profile','/api/social'].includes(url.pathname)&&!url.searchParams.has('id')&&!url.searchParams.has('room')){
    // These public GETs report a guest with user:null instead of HTTP 401.
    try{const data=await response.clone().json() as {user?:unknown};if(data.user===null)onExpired()}catch{}
   }
  }
  return response;
 };
 host.fetch=observed;
 return()=>{if(host.fetch===observed)host.fetch=original};
}

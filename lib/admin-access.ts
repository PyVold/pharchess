import {env} from 'cloudflare:workers';
import {getPlayerUser,type PlayerUser} from '../app/player-auth';
import {permissionKeys,validPermissions,type AdminPermission} from './admin-permission-keys';
export function isOwner(user:PlayerUser|null){return !!user&&user.provider==='chatgpt'&&!!env.SITE_ADMIN_EMAIL&&user.email.toLowerCase()===env.SITE_ADMIN_EMAIL.toLowerCase()}
export async function accessFor(user:PlayerUser|null){
 if(!user)return null;
 if(isOwner(user))return {user,owner:true,role:'owner',permissions:[...permissionKeys]};
 const row=await env.DB!.withSession('first-primary').prepare('SELECT role,permissions FROM admin_members WHERE user_id=?').bind(user.userId).first<{role:string;permissions:string}>();
 if(!row)return null;
 let permissions:unknown;try{permissions=JSON.parse(row.permissions)}catch{return null}
 return validPermissions(permissions)?{user,owner:false,role:row.role,permissions}:null;
}
export async function getAdminAccess(){return accessFor(await getPlayerUser())}
export function can(access:Awaited<ReturnType<typeof accessFor>>,permission:AdminPermission){return !!access&&(access.owner||access.permissions.includes(permission))}

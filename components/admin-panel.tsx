'use client';
import {AdminConsole} from './admin-console';
export function AdminPanel(props:{onTournaments?:()=>void;onProfile?:(id:string)=>void}={}){return <AdminConsole {...props}/> }

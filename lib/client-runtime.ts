export type NativeRuntime={siteOrigin:string;share:(data:{title?:string;text?:string;url?:string})=>Promise<void>;sharePgn:(pgn:string,id:string)=>Promise<void>;haptic:()=>void;shareFile?:(contents:string,name:string)=>Promise<void>};
declare global{interface Window{__PHARAOH_NATIVE__?:NativeRuntime}}
export function nativeRuntime(){return typeof window==='undefined'?undefined:window.__PHARAOH_NATIVE__}
export function siteOrigin(){return nativeRuntime()?.siteOrigin||(typeof location==='undefined'?'':location.origin)}

export function siteAsset(path:string){return path.startsWith('/api/')&&nativeRuntime()?siteOrigin()+path:path}

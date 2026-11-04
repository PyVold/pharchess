/** Decode through the browser's image element when ImageBitmap is missing or rejects a photo. */
export async function avatarImage(file:File):Promise<Blob>{
 let source:CanvasImageSource,width=0,height=0,cleanup=()=>{};
 try{
  if(typeof createImageBitmap!=='function')throw Error('fallback');
  const bitmap=await createImageBitmap(file);source=bitmap;width=bitmap.width;height=bitmap.height;cleanup=()=>bitmap.close();
 }catch{
  const url=URL.createObjectURL(file),image=new Image();
  try{await new Promise<void>((resolve,reject)=>{image.onload=()=>resolve();image.onerror=()=>reject(Error('تعذر قراءة الصورة. جرّب صورة JPG أو PNG'));image.src=url});source=image;width=image.naturalWidth;height=image.naturalHeight;cleanup=()=>URL.revokeObjectURL(url)}catch(e){URL.revokeObjectURL(url);throw e}
 }
 try{
  if(!width||!height)throw Error('تعذر قراءة الصورة. جرّب صورة JPG أو PNG');
  const canvas=document.createElement('canvas');canvas.width=canvas.height=256;
  const context=canvas.getContext('2d');if(!context)throw Error('تعذر تجهيز الصورة');
  context.fillStyle='#ffffff';context.fillRect(0,0,256,256);
  const size=Math.min(width,height);context.drawImage(source,(width-size)/2,(height-size)/2,size,size,0,0,256,256);
  return await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('تعذر تجهيز الصورة')),'image/jpeg',.85));
 }finally{cleanup()}
}

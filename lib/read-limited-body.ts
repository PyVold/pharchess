export async function readLimitedBody(request:Request,max:number) {
 if (Number(request.headers.get('Content-Length')||0)>max) return null;
 const reader=request.body?.getReader();
 if (!reader) return null;
 const chunks:Uint8Array[]=[];
 let size=0;
 for (;;) {
  const {done,value}=await reader.read();
  if (done) break;
  if (size+value.length>max) {await reader.cancel();return null;}
  chunks.push(value);size+=value.length;
 }
 const result=new Uint8Array(size);
 let offset=0;
 for (const chunk of chunks) {result.set(chunk,offset);offset+=chunk.length;}
 return result;
}

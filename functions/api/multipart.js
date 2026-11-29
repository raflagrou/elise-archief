const json=(d,s=200)=>new Response(JSON.stringify(d),{status:s,headers:{'content-type':'application/json','cache-control':'no-store'}});
const admin=(r,e)=>(r.headers.get('authorization')||'')===`Bearer ${e.ADMIN_TOKEN}`;
const clean=x=>String(x||'').trim().slice(0,250);
export async function onRequest({request,env}){
 if(!admin(request,env)) return json({error:'Niet gemachtigd'},401);
 const url=new URL(request.url);
 try{
  if(request.method==='POST'){
   const b=await request.json();
   if(b.action==='create'){
    const id=crypto.randomUUID(), production=clean(b.production), name=clean(b.fileName), safe=name.replace(/[^a-zA-Z0-9._-]+/g,'-'), key=`${production}/${id}-${safe}`, contentType=clean(b.contentType)||'application/octet-stream';
    const upload=await env.MEDIA.createMultipartUpload(key,{httpMetadata:{contentType}});
    return json({key,uploadId:upload.uploadId,record:{id,production,title:clean(b.title)||name,type:clean(b.type)||'Video',fileName:name,contentType,size:Number(b.size)||0,external:String(b.external)==='true',created:new Date().toISOString()}});
   }
   if(b.action==='complete'){
    const upload=env.MEDIA.resumeMultipartUpload(b.key,b.uploadId);
    const obj=await upload.complete(b.parts);
    const r=b.record;
    await env.DB.prepare('INSERT INTO media (id,production_id,title,type,file_name,object_key,content_type,size,external,created_at) VALUES (?,?,?,?,?,?,?,?,?,?)').bind(r.id,r.production,r.title,r.type,r.fileName,b.key,r.contentType,r.size,r.external?1:0,r.created).run();
    return json({ok:true,id:r.id,etag:obj.httpEtag});
   }
   if(b.action==='abort'){await env.MEDIA.resumeMultipartUpload(b.key,b.uploadId).abort();return json({ok:true});}
  }
  if(request.method==='PUT'&&url.searchParams.get('action')==='part'){
   const upload=env.MEDIA.resumeMultipartUpload(url.searchParams.get('key'),url.searchParams.get('uploadId'));
   const part=await upload.uploadPart(Number(url.searchParams.get('partNumber')),request.body);
   return json({partNumber:part.partNumber,etag:part.etag});
  }
  return json({error:'Ongeldige actie'},400);
 }catch(e){return json({error:e.message||'Multipart upload mislukt'},500)}
}

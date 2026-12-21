globalThis.NotesExt=Object.freeze({
 BASE:'https://notes-web-production-d842044c.up.railway.app',
 videoId(value){
  try{
   const u=new URL(String(value));
   if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
   let id;
   if(u.hostname==='youtu.be')id=u.pathname.split('/')[1];
   else if(['youtube.com','www.youtube.com','m.youtube.com','music.youtube.com'].includes(u.hostname)){
    if(u.pathname==='/watch')id=u.searchParams.get('v');
    else if(/^\/(?:shorts|live|embed)\//.test(u.pathname))id=u.pathname.split('/')[2];
   }
   return /^[\w-]{11}$/.test(id||'')?id:null;
  }catch{return null}
 },
 url(id){return 'https://www.youtube.com/watch?v='+id},
 validKey(key){return typeof key==='string'&&/^ynx_[a-f0-9]{64}$/.test(key)},
 title(value){return typeof value==='string'?value.trim().replace(/\s+-\s+YouTube\s*$/i,'').slice(0,500):''}
});

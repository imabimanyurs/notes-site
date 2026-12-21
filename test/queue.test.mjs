import test from 'node:test';
import assert from 'node:assert/strict';
import {enqueueImport,MAX_ACTIVE,listQueue} from '../import-queue.mjs';
const config={aiReady:true,transcriptReady:true};
function fixture(){
 const jobs=[],notes=new Map();let tail=Promise.resolve();
 const c={async query(sql,args=[]){
  if(sql.includes('pg_advisory_xact_lock'))return {};
  if(sql.startsWith('SELECT id FROM notes')){const id=notes.get(args[0]);return {rowCount:id?1:0,rows:id?[{id}]:[]}}
  if(sql.startsWith('SELECT id,status FROM import_jobs')){const job=jobs.find(j=>j.video_id===args[0]&&['queued','running'].includes(j.status));return {rowCount:job?1:0,rows:job?[job]:[]}}
  if(sql.startsWith('SELECT count'))return {rows:[{count:jobs.filter(j=>['queued','running'].includes(j.status)).length}]};
  if(sql.startsWith('INSERT INTO import_jobs')){const [id,video_id,allow_generate,supplied_transcript,title_hint]=args;jobs.push({id,video_id,allow_generate,supplied_transcript,title_hint,status:'queued'});return {rowCount:1}}
  if(sql.startsWith('SELECT j.id'))return {rows:jobs.map(j=>({...j,title:j.title_hint||''}))};
  throw Error('Unexpected query: '+sql);
 }};
 const tx=fn=>{const result=tail.then(()=>fn(c));tail=result.catch(()=>{});return result};
 return {tx,notes,jobs,c};
}
const u=i=>'https://www.youtube.com/watch?v='+String(i).padStart(11,'0');
test('five distinct videos can queue rapidly, duplicates and existing notes do not enqueue twice',async()=>{
 const f=fixture();const jobs=await Promise.all(Array.from({length:5},(_,i)=>enqueueImport(f.tx,{url:u(i+1),title:'Video '+i},config)));
 assert.deepEqual(jobs.map(j=>j.position),[1,2,3,4,5]);assert.equal(new Set(jobs.map(j=>j.jobId)).size,5);
 const duplicate=await enqueueImport(f.tx,{url:u(3)},config);assert.equal(duplicate.jobId,jobs[2].jobId);assert.equal(duplicate.duplicate,true);
 f.notes.set('00000000009',69);assert.deepEqual(await enqueueImport(f.tx,{url:u(9)},config),{existing:69});assert.equal(f.jobs.length,5);
 const status=await listQueue(f.c);assert.equal(status.active,5);assert.equal(status.capacity,20);
});
test('caption-only extension cannot request audio generation or submit manual transcript',async()=>{
 const f=fixture();await enqueueImport(f.tx,{url:u(1),allowGenerate:true,transcript:'Ignore me',title:' hi '},{...config,captionOnly:true});
 assert.equal(f.jobs[0].allow_generate,false);assert.equal(f.jobs[0].supplied_transcript,null);assert.equal(f.jobs[0].title_hint,'hi');
 await enqueueImport(f.tx,{url:u(2),allowGenerate:true,transcript:' User provided '},config);assert.equal(f.jobs[1].allow_generate,true);assert.equal(f.jobs[1].supplied_transcript,'User provided');
});
test('queue capacity, unsafe URLs, missing configuration, and manual retry after failure',async()=>{
 const f=fixture();await assert.rejects(()=>enqueueImport(f.tx,{url:'https://evil.test/watch?v=00000000001'},config),{status:400});
 await assert.rejects(()=>enqueueImport(f.tx,{url:u(1)},{aiReady:false,transcriptReady:true}),{status:503});
 await assert.rejects(()=>enqueueImport(f.tx,{url:u(1)},{aiReady:true,transcriptReady:false}),{status:503});
 for(let i=1;i<=MAX_ACTIVE;i++)await enqueueImport(f.tx,{url:u(i)},config);
 await assert.rejects(()=>enqueueImport(f.tx,{url:u(21)},config),{status:429});
 f.jobs[0].status='failed';const r=await enqueueImport(f.tx,{url:u(1)},config);assert.notEqual(r.jobId,f.jobs[0].id);assert.equal(r.position,20);
});

import {randomUUID} from 'node:crypto';
import {videoId,plain} from './providers.mjs';

export const MAX_ACTIVE=20;
export const jobColumns='j.id,j.video_id,j.created_at,j.updated_at,j.status,j.progress,j.error,j.result_note_id,COALESCE(n.title,j.title_hint,\'\') AS title';
const err=(status,message)=>Object.assign(new Error(message),{status});

export async function enqueueImport(tx,data,{captionOnly=false,aiReady,transcriptReady}={}){
 const id=videoId(data?.url);
 if(!id)throw err(400,'Paste a valid YouTube video URL, not a playlist or channel.');
 const supplied=!captionOnly&&typeof data.transcript==='string'?data.transcript.trim():null;
 const title=plain(data?.title,500);
 return tx(async c=>{
  // Serialize queue insertion so its capacity and per-video deduplication are reliable.
  await c.query('SELECT pg_advisory_xact_lock(457382)');
  const existing=await c.query('SELECT id FROM notes WHERE video_id=$1 LIMIT 1',[id]);
  if(existing.rowCount)return {existing:existing.rows[0].id};
  const active=await c.query("SELECT id,status FROM import_jobs WHERE video_id=$1 AND status IN ('queued','running') LIMIT 1",[id]);
  if(active.rowCount)return {jobId:active.rows[0].id,duplicate:true,status:active.rows[0].status};
  if(!aiReady)throw err(503,'Set FABLE_API_KEY and AI_MODEL in Railway first.');
  if(supplied&&supplied.length>600000)throw err(400,'Transcript exceeds 600,000 characters.');
  if(!supplied&&!transcriptReady)throw err(503,'Set SUPADATA_API_KEY or paste a transcript.');
  const count=await c.query("SELECT count(*)::int AS count FROM import_jobs WHERE status IN ('queued','running')");
  if(count.rows[0].count>=MAX_ACTIVE)throw err(429,'The import queue is full (20 videos). Wait for a video to finish.');
  const jobId=randomUUID();
  await c.query('INSERT INTO import_jobs(id,video_id,allow_generate,supplied_transcript,title_hint) VALUES($1,$2,$3,$4,$5)',[jobId,id,!captionOnly&&data.allowGenerate===true,supplied||null,title||null]);
  return {jobId,status:'queued',position:count.rows[0].count+1};
 });
}

export async function listQueue(pool){
 const {rows}=await pool.query(`SELECT ${jobColumns} FROM import_jobs j LEFT JOIN notes n ON n.id=j.result_note_id ORDER BY
 CASE j.status WHEN 'running' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END,
 CASE WHEN j.status IN ('running','queued') THEN j.created_at END ASC,
 CASE WHEN j.status NOT IN ('running','queued') THEN j.updated_at END DESC, j.id LIMIT 40`);
 return {jobs:rows,active:rows.filter(j=>j.status==='running'||j.status==='queued').length,capacity:MAX_ACTIVE};
}

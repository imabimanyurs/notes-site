'use strict';
const $=id=>document.getElementById(id),{BASE,videoId,url,title}=NotesExt;
let currentVideo=null,connected=false,refreshing=false;
const send=async(type,args={})=>{const r=await chrome.runtime.sendMessage({type,...args});if(!r?.ok)throw Object.assign(new Error(r?.error||'Extension could not connect.'),{code:r?.code});return r};
function status(message,error=false){const el=$('status');el.hidden=!message;el.textContent=message||'';el.classList.toggle('error',error)}
function open(url){chrome.tabs.create({url})}
function render(r){
 connected=!!r.connected;$('connect').hidden=connected;$('connected').hidden=!connected;$('connection').textContent=connected?'Connected to your library':'Not connected';$('connection').classList.toggle('connected',connected);
 if(!connected){if(r.message)status(r.message,true);return}
 $('current').hidden=!currentVideo;$('addCurrent').hidden=!currentVideo;
 $('queueCount').textContent=(r.active||0)+' active';
 const jobs=$('jobs');jobs.replaceChildren();
 const items=(r.jobs||[]).slice(0,7);
 if(!items.length){const p=document.createElement('p');p.className='empty';p.textContent='No imports yet. Add a video to get started.';jobs.append(p)}
 for(const j of items){
  if(!/^[\w-]{11}$/.test(j.video_id||''))continue;
  const row=document.createElement('div');row.className='job';
  const img=document.createElement('img');img.src='https://i.ytimg.com/vi/'+j.video_id+'/default.jpg';img.alt='';img.referrerPolicy='no-referrer';
  const copy=document.createElement('div'),name=document.createElement('p'),state=document.createElement('p');
  name.className='job-title';name.textContent=j.title||('Video '+j.video_id);name.title=name.textContent;
  state.className='job-state '+j.status;state.textContent=j.status==='queued'?'Waiting in queue':j.status==='running'?(j.progress||'Processing'):j.status==='completed'?'Saved to library':j.status==='cancelled'?'Cancelled':'Import failed';state.title=j.error||state.textContent;
  copy.append(name,state);row.append(img,copy);
  if(j.status==='completed'&&Number.isSafeInteger(j.result_note_id)){const b=document.createElement('button');b.type='button';b.className='icon';b.title='Open note';b.setAttribute('aria-label','Open saved note');b.textContent='↗';b.onclick=()=>open(BASE+'/?note='+j.result_note_id);row.append(b)}
  jobs.append(row)
 }
}
async function refresh(){if(refreshing)return;refreshing=true;$('refresh').disabled=true;try{render(await send('status'));$('retryConnection').hidden=true;return true}catch(e){status(e.message,true);$('retryConnection').hidden=false;return false}finally{refreshing=false;$('refresh').disabled=false}}
async function add(video,button){button.disabled=true;status('Adding to queue…');try{const r=await send('queue',{video});status(r.message);await refresh();return true}catch(e){status(e.message,true);if(e.code==='unauthorized'||e.code==='not_connected')await refresh();return false}finally{button.disabled=false}}
$('openLibrary').onclick=()=>open(BASE+'/');$('getKey').onclick=$('openSettings').onclick=()=>open(BASE+'/?connect=extension');
$('connectForm').onsubmit=async e=>{e.preventDefault();$('connectButton').disabled=true;status('Connecting…');try{const result=await send('connect',{key:$('key').value.trim()});$('key').value='';render(result);status('Connected. You can now queue videos from YouTube.')}catch(e){status(e.message,true)}finally{$('connectButton').disabled=false}};
$('disconnect').onclick=async()=>{try{render(await send('disconnect'));status('Disconnected on this browser. Revoke the key in Notes to invalidate it everywhere.')}catch(e){status(e.message,true)}};
$('addCurrent').onclick=()=>currentVideo&&add(currentVideo,$('addCurrent'));
$('pasteForm').onsubmit=async e=>{e.preventDefault();const id=videoId($('pasteUrl').value.trim());if(!id){status('Paste a valid YouTube video link.',true);return}if(await add({url:url(id),title:''},$('pasteAdd')))$('pasteUrl').value=''};
$('refresh').onclick=$('retryConnection').onclick=refresh;
(async()=>{try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const id=videoId(tab?.url);if(id){currentVideo={url:url(id),title:title(tab.title)||'YouTube video'};$('thumb').src='https://i.ytimg.com/vi/'+id+'/mqdefault.jpg';$('videoTitle').textContent=currentVideo.title}}catch{}await refresh();setInterval(()=>{if(connected)refresh()},6000)})();

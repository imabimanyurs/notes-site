importScripts('shared.js');
const {BASE,videoId,url,validKey,title}=NotesExt;
const secureStorage=chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'});
const allowedPopup=chrome.runtime.getURL('popup.html');
const prefKey='notesAccessKey';
const contextIds=['notes-save-link','notes-save-page'];
const videoPatterns=['https://www.youtube.com/watch*','https://youtube.com/watch*','https://www.youtube.com/shorts/*','https://youtube.com/shorts/*','https://www.youtube.com/live/*','https://youtube.com/live/*','https://youtu.be/*'];
const ytPatterns=['https://www.youtube.com/*','https://youtube.com/*'];
chrome.runtime.onInstalled.addListener(()=>{
 chrome.contextMenus.removeAll(()=>{
  chrome.contextMenus.create({id:contextIds[0],title:'Add video to YouTube Notes',contexts:['link'],documentUrlPatterns:ytPatterns,targetUrlPatterns:videoPatterns});
  chrome.contextMenus.create({id:contextIds[1],title:'Add this video to YouTube Notes',contexts:['page','video'],documentUrlPatterns:videoPatterns});
 });
});
async function loadKey(){await secureStorage;const obj=await chrome.storage.local.get(prefKey);return obj[prefKey]||null}
async function request(path,key,body){
 if(!validKey(key))throw Object.assign(new Error('Connect the extension first.'),{code:'not_connected'});
 if(!['/api/extension/queue','/api/extension/import'].includes(path))throw Error('Invalid request');
 let r;
 try{r=await fetch(BASE+path,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+key,...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),credentials:'omit',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)})}
 catch{throw Error('Could not reach your notes app. Check your connection and try again.')}
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw Object.assign(new Error(data.error||'Notes app returned '+r.status),{code:r.status===401?'unauthorized':'request_error'});
 return data;
}
async function queueVideo(input){
 const id=videoId(input?.url);
 if(!id)throw Error('Choose a valid YouTube video.');
 const key=await loadKey();
 const r=await request('/api/extension/import',key,{url:url(id),title:title(input.title)});
 await chrome.action.setBadgeBackgroundColor({color:'#3558d4'}).catch(()=>{});
 await chrome.action.setBadgeText({text:'✓'}).catch(()=>{});
 return {...r,message:r.existing?'Already in your notes library.':r.duplicate?'Already in the import queue.':'Added to your notes queue.'};
}
function isPopup(sender){return sender.id===chrome.runtime.id&&sender.url===allowedPopup}
function isYouTube(sender){try{return sender.id===chrome.runtime.id&&!!sender.tab&&['https://www.youtube.com','https://youtube.com'].includes(new URL(sender.url).origin)}catch{return false}}
chrome.runtime.onMessage.addListener((message,sender,respond)=>{
 const popup=isPopup(sender),youtube=isYouTube(sender);
 if(!popup&&!youtube)return false;
 if(!message||typeof message.type!=='string')return false;
 if(!popup&&message.type!=='queue')return false;
 (async()=>{
  switch(message.type){
   case 'queue':return await queueVideo(message.video);
   case 'status':{
    const key=await loadKey();if(!key)return {connected:false};
    try{return {connected:true,...await request('/api/extension/queue',key)}}
    catch(e){if(e.code==='unauthorized'){await chrome.storage.local.remove(prefKey);return {connected:false,message:'Your access key was revoked. Connect again.'}}throw e}
   }
   case 'connect':{
    const key=String(message.key||'').trim();
    if(!validKey(key))throw Error('Paste the full connection key from your Notes app.');
    const queue=await request('/api/extension/queue',key);
    await secureStorage;await chrome.storage.local.set({[prefKey]:key});await chrome.action.setBadgeText({text:''}).catch(()=>{});
    return {connected:true,...queue};
   }
   case 'disconnect':await secureStorage;await chrome.storage.local.remove(prefKey);await chrome.action.setBadgeText({text:''}).catch(()=>{});return {connected:false};
   default:throw Error('Invalid request.');
  }
 })().then(result=>respond({ok:true,...result})).catch(e=>respond({ok:false,error:e.message,code:e.code||'error'}));
 return true;
});
chrome.contextMenus.onClicked.addListener(async(info,tab)=>{
 if(!contextIds.includes(info.menuItemId))return;
 const target=info.menuItemId===contextIds[0]?info.linkUrl:info.pageUrl||tab?.url;
 let result;
 try{result={ok:true,...await queueVideo({url:target,title:info.menuItemId===contextIds[1]?tab?.title:''})}}
 catch(e){result={ok:false,error:e.message};await chrome.action.setBadgeText({text:'!'}).catch(()=>{});await chrome.action.setBadgeBackgroundColor({color:'#b72940'}).catch(()=>{})}
 if(tab?.id)await chrome.tabs.sendMessage(tab.id,{type:'queueFeedback',...result}).catch(()=>{});
});

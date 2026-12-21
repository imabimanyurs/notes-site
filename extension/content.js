(()=>{
 'use strict';
 const {videoId,url,title}=NotesExt;
 const CARD='ytd-rich-item-renderer,ytd-video-renderer,ytd-grid-video-renderer,ytd-compact-video-renderer,ytd-playlist-video-renderer,ytd-reel-item-renderer,yt-lockup-view-model,ytm-shorts-lockup-view-model,ytd-rich-grid-media';
 const MENU_CONTAINER='ytd-menu-renderer,yt-lockup-view-model,yt-lockup-metadata-view-model';
 const POPUP_SELECTORS=[
  'ytd-menu-popup-renderer tp-yt-paper-listbox',
  'ytd-menu-popup-renderer #items',
  'ytd-menu-popup-renderer',
  'yt-menu-popup-renderer yt-list-view-model',
  'yt-menu-popup-renderer',
  'ytd-popup-container yt-list-view-model',
  'ytd-popup-container [role="menu"]',
  'yt-sheet-view-model yt-list-view-model',
  'yt-sheet-view-model [role="menu"]'
 ];
 const marker='data-yn-extension-menu';
 let current=null,timer=null,observer=null,toastTimer=null;
 function videoFromCard(card){
  // Prefer the active card's thumbnail and title links. Never scan unrelated cards.
  const links=card.querySelectorAll('a#thumbnail[href],a#video-title-link[href],a#video-title[href],a.yt-lockup-view-model__content-image[href],a[href*="/watch?"],a[href^="/shorts/"],a[href^="/live/"]');
  for(const a of links){
   const id=videoId(a.href);if(!id)continue;
   const t=card.querySelector('#video-title,#video-title-link,.yt-lockup-metadata-view-model__title,yt-lockup-metadata-view-model h3,h3 a');
   return {url:url(id),title:title(t?.textContent||a.getAttribute('title')||a.getAttribute('aria-label')||'')};
  }
  return null;
 }
 function clickedMenu(target){
  const b=target.closest('button,yt-icon-button,tp-yt-paper-icon-button,[role="button"]');
  if(!b)return null;
  const text=(b.getAttribute('aria-label')||b.getAttribute('title')||'').toLowerCase();
  const inMenu=b.closest('ytd-menu-renderer,yt-lockup-view-model .yt-lockup-metadata-view-model__menu-button,yt-lockup-metadata-view-model .yt-lockup-metadata-view-model__menu-button');
  const overflow=(/more actions|more options|action menu|more menu/.test(text)||text==='more'&&!!inMenu)||b.id==='button'&&b.closest('ytd-menu-renderer')||b.getAttribute('aria-haspopup')==='menu'||b.getAttribute('aria-haspopup')==='true'&&b.closest(MENU_CONTAINER);
  // Avoid catching watch-page Like/Share/Subscribe buttons housed in a menu renderer.
  if(!overflow&&!(inMenu&&b.closest('#button-shape,yt-icon-button#button')))return null;
  const card=b.closest(CARD);
  if(card)return videoFromCard(card);
  if(b.closest('ytd-watch-metadata,ytd-video-primary-info-renderer,#actions-inner')){
   const id=videoId(location.href);if(id)return {url:url(id),title:title(document.title)};
  }
  return null;
 }
 const isVisible=el=>{if(!el.isConnected||el.closest('[hidden]'))return false;const style=getComputedStyle(el);const r=el.getBoundingClientRect();return style.display!=='none'&&style.visibility!=='hidden'&&r.width>0&&r.height>0};
 function cleanup(){document.querySelectorAll('['+marker+']').forEach(el=>el.remove());if(observer){observer.disconnect();observer=null}clearTimeout(timer)}
 function stopPending(){if(observer){observer.disconnect();observer=null}clearTimeout(timer)}
 function nativePopup(){
  for(const selector of POPUP_SELECTORS){
   const candidates=[...document.querySelectorAll(selector)].filter(isVisible);
   if(candidates.length)return candidates[candidates.length-1];
  }
  return null;
 }
 function insertMenu(context){
  if(current!==context||Date.now()>context.until)return false;
  const popup=nativePopup();if(!popup)return false;
  if(popup.querySelector('['+marker+']'))return true;
  const button=document.createElement('button');button.type='button';button.setAttribute(marker,'');button.setAttribute('role','menuitem');button.setAttribute('aria-label','Add to YouTube Notes');
  // A separate, clearly labeled extension action; inherits light/dark foreground.
  button.style.cssText='display:flex;align-items:center;gap:15px;width:100%;min-height:40px;padding:8px 14px;border:0;background:transparent;color:var(--yt-spec-text-primary,inherit);font:500 14px Roboto,Arial,sans-serif;line-height:20px;text-align:left;cursor:pointer;box-sizing:border-box;';
  const symbol=document.createElement('span');symbol.textContent='＋';symbol.setAttribute('aria-hidden','true');symbol.style.cssText='display:grid;place-items:center;width:24px;height:24px;flex:none;font-size:22px;line-height:1;font-weight:400;color:inherit;';
  const label=document.createElement('span');label.textContent='Add to YouTube Notes';
  button.append(symbol,label);button.addEventListener('mouseenter',()=>{button.style.background='var(--yt-spec-badge-chip-background,rgba(128,128,128,.15))'});button.addEventListener('mouseleave',()=>{button.style.background='transparent'});
  button.addEventListener('click',async e=>{
   e.preventDefault();e.stopPropagation();if(!e.isTrusted||button.disabled)return;button.disabled=true;label.textContent='Adding to queue…';
   try{const r=await chrome.runtime.sendMessage({type:'queue',video:context.video});if(r?.ok){label.textContent=r.existing?'Already saved':r.duplicate?'Already queued':'Added to queue ✓';feedback(r.message,true)}else{label.textContent='Add to YouTube Notes';button.disabled=false;feedback(r?.error||'Could not add video.',false)}}catch{label.textContent='Add to YouTube Notes';button.disabled=false;feedback('Reload this YouTube tab and try again.',false)}
  });
  popup.append(button);stopPending();return true;
 }
 document.addEventListener('click',e=>{
  if(!e.isTrusted)return;
  const target=e.target instanceof Element?e.target:null;if(!target||target.closest('['+marker+']'))return;
  const video=clickedMenu(target);
  if(!video){if(current){cleanup();current=null}return}
  cleanup();const context={video,until:Date.now()+2000};current=context;
  // Wait for YouTube's asynchronously opened menu; bound observation to 2s.
  observer=new MutationObserver(()=>{if(current===context)insertMenu(context)});
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','style','aria-hidden','opened']});
  requestAnimationFrame(()=>{if(current===context)insertMenu(context)});
  timer=setTimeout(()=>{stopPending()},2100);
 },true);
 document.addEventListener('yt-navigate-start',()=>{cleanup();current=null});
 function feedback(message,ok=true){
  let host=toastHost;
  if(!toastNode||!toastNode.isConnected){
   if(host?.isConnected)host.remove();
   host=document.createElement('div');host.id='yn-companion-toast';host.style.cssText='position:fixed;bottom:22px;right:22px;z-index:2147483647;pointer-events:none;';
   const root=host.attachShadow({mode:'closed'});const node=document.createElement('div');node.setAttribute('role','status');node.style.cssText='background:#202228;color:#f1f3f5;border:1px solid #414551;padding:13px 16px;border-radius:10px;box-shadow:0 12px 42px #0005;font:500 13px/1.5 Arial,sans-serif;max-width:340px;display:flex;align-items:center;gap:10px;';
   root.append(node);document.documentElement.append(host);toastNode=node;toastHost=host;
  }
  toastNode.textContent=(ok?'✓  ':'!  ')+message;clearTimeout(toastTimer);toastTimer=setTimeout(()=>{toastHost?.remove();toastHost=null;toastNode=null},5000)
 }
 let toastNode=null,toastHost=null;
 chrome.runtime.onMessage.addListener((m,sender)=>{if(sender.id===chrome.runtime.id&&m?.type==='queueFeedback')feedback(m.ok?m.message:m.error,m.ok)});
})();

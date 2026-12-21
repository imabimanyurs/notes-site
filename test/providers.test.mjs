import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {videoId,canonicalUrl,transcriptText,splitText,validateNote} from '../providers.mjs';
test('canonicalizes supported YouTube links; rejects other domains',()=>{
 for(const u of ['https://youtu.be/dQw4w9WgXcQ?t=4','https://www.youtube.com/watch?v=dQw4w9WgXcQ','https://youtube.com/shorts/dQw4w9WgXcQ','https://youtube.com/live/dQw4w9WgXcQ'])assert.equal(videoId(u),'dQw4w9WgXcQ');
 for(const u of ['https://youtube.com.evil.com/watch?v=dQw4w9WgXcQ','https://example.com/?v=dQw4w9WgXcQ','https://www.youtube.com/playlist?list=abc','javascript:alert(1)'])assert.equal(videoId(u),null);
 assert.equal(canonicalUrl('dQw4w9WgXcQ'),'https://www.youtube.com/watch?v=dQw4w9WgXcQ');
});
test('transcript formats, offsets and chunks',()=>{
 const r=transcriptText({content:[{text:'Hello',offset:123000,duration:1000}],lang:'en'});assert.equal(r.text,'[00:02:03] Hello');assert.equal(r.duration,124);
 assert.equal(transcriptText({content:'text'}).text,'text');
 assert.deepEqual(splitText('a'.repeat(15),10),['a'.repeat(10),'a'.repeat(5)]);
});
test('note validation rejects incomplete or malformed data',()=>{
 assert.throws(()=>validateNote({title:'A'}));
 assert.deepEqual(validateNote({title:'A',core:'C',category:'Tech',points:['p']}),{title:'A',core:'C',category:'Tech',points:['p'],author:'',tldr:''});
});
test('migration seed has all 68 unique IDs and preserves legacy content',()=>{
 const context={window:{}};vm.runInNewContext(fs.readFileSync(new URL('../migration/legacy-notes.js',import.meta.url),'utf8'),context,{timeout:1000});
 const notes=context.window.NOTES;assert.equal(notes.length,68);assert.equal(new Set(notes.map(n=>n.id)).size,68);
 assert.equal(Math.max(...notes.map(n=>n.id)),68);assert.ok(notes.every(n=>n.title&&n.category&&Array.isArray(n.points)));
});

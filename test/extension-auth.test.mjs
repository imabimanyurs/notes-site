import test from 'node:test';
import assert from 'node:assert/strict';
import {createExtensionAuth} from '../extension-auth.mjs';
function fixture(){
 let row=null;
 const pool={async query(sql,args=[]){
  if(sql.startsWith('SELECT created_at'))return {rowCount:row?1:0,rows:row?[{created_at:row.created_at}]:[]};
  if(sql.startsWith('INSERT')){row={token_hash:args[0],created_at:'today'};return{}}
  if(sql.startsWith('DELETE')){row=null;return{}}
  if(sql.startsWith('SELECT 1'))return {rowCount:row?.token_hash===args[0]?1:0};
  throw Error('Unknown query');
 }};
 return {pool,row:()=>row};
}
const req=(token,origin)=>({headers:{authorization:'Bearer '+token,...(origin?{origin}:{})}});
test('extension key is hashed, validated, rotated and revoked; web origins rejected',async()=>{
 const f=fixture(),auth=createExtensionAuth(f.pool,'strong-password');
 assert.equal((await auth.info()).connected,false);
 const {token}=await auth.issue();assert.match(token,/^ynx_[a-f0-9]{64}$/);assert.notEqual(f.row().token_hash,token);
 assert.equal((await auth.info()).connected,true);
 assert.equal(await auth.authenticated(req(token,'chrome-extension://'+'a'.repeat(32))),true);
 assert.equal(await auth.authenticated(req(token,'https://www.youtube.com')),false);
 assert.equal(await auth.authenticated(req(token+'a')),false);
 assert.equal(await createExtensionAuth(f.pool,'other-password').authenticated(req(token)),false);
 const second=await auth.issue();assert.notEqual(second.token,token);assert.equal(await auth.authenticated(req(token)),false);assert.equal(await auth.authenticated(req(second.token)),true);
 await auth.revoke();assert.equal(await auth.authenticated(req(second.token)),false);
});
test('limited extension write rate',()=>{const a=createExtensionAuth(fixture().pool,'password');for(let i=0;i<20;i++)assert.equal(a.allowWrite(),true);assert.equal(a.allowWrite(),false)});

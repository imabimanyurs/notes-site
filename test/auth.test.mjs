import test from 'node:test';
import assert from 'node:assert/strict';
import {createAuth,passwordMatches} from '../auth.mjs';

const password='test-password-12345';
function fixture(){
 const sessions=new Map();
 const pool={async query(sql,args=[]){
  if(sql.startsWith('SELECT'))return {rowCount:sessions.has(args[0])&&sessions.get(args[0])>Date.now()?1:0};
  if(sql.startsWith('INSERT')){sessions.set(args[0],Date.now()+args[1]*1000);return {rowCount:1};}
  if(sql.startsWith('DELETE FROM app_sessions WHERE expires_at')){for(const [token,expiry] of sessions)if(expiry<=Date.now())sessions.delete(token);return {};}
  if(sql.startsWith('DELETE')){sessions.delete(args[0]);return {};}
  throw Error('Unexpected SQL');
 }};
 const req=(cookie)=>({headers:cookie?{cookie}:{}});
 const res=()=>({headers:{},setHeader(k,v){this.headers[k]=v}});
 return {pool,sessions,req,res,auth:createAuth(pool,password,true)};
}
test('password input is strict and bounded',()=>{
 assert.equal(passwordMatches(password,password),true);
 for(const p of ['wrong','',null,{},'x'.repeat(5000)])assert.equal(passwordMatches(p,password),false);
});
test('correct password sets secure random cookie; sessions persist, expire and revoke',async()=>{
 const f=fixture(),r=f.res();
 assert.equal(await f.auth.authenticated(f.req()),false);
 assert.equal(await f.auth.login('wrong',f.req(),r),401);
 assert.equal(r.headers['Set-Cookie'],undefined);
 assert.equal(await f.auth.login(password,f.req(),r),200);
 const cookie=r.headers['Set-Cookie'];assert.match(cookie,/^__Host-notes_session=[a-f0-9]{64}; Path=\/; HttpOnly; SameSite=Lax; Max-Age=604800; Secure$/);
 const pair=cookie.split(';')[0];const token=pair.split('=')[1];assert.ok(!f.sessions.has(token));
 assert.equal(await f.auth.authenticated(f.req(pair)),true);
 assert.equal(await createAuth(f.pool,password,true).authenticated(f.req(pair)),true);
 assert.equal(await createAuth(f.pool,'changed-password',true).authenticated(f.req(pair)),false);
 assert.equal(await f.auth.authenticated(f.req(pair+'a')),false);
 for(const key of f.sessions.keys())f.sessions.set(key,Date.now()-1);
 assert.equal(await f.auth.authenticated(f.req(pair)),false);
 const r2=f.res();await f.auth.login(password,f.req(pair),r2);
 const pair2=r2.headers['Set-Cookie'].split(';')[0];
 await f.auth.logout(f.req(pair2),r2);
 assert.match(r2.headers['Set-Cookie'],/Max-Age=0/);
 assert.equal(await f.auth.authenticated(f.req(pair2)),false);
});
test('bad password attempts are throttled',async()=>{
 const f=fixture();
 for(let i=0;i<10;i++)assert.equal(await f.auth.login('wrong',f.req(),f.res()),401);
 assert.equal(await f.auth.login(password,f.req(),f.res()),429);
});

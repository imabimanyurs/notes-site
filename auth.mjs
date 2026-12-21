import {createHash,createHmac,randomBytes,timingSafeEqual} from 'node:crypto';

const SESSION_SECONDS=7*24*60*60;
const hash=value=>createHash('sha256').update(value).digest();
export function passwordMatches(input,password){
 return typeof input==='string' && input.length<=4096 && timingSafeEqual(hash(input),hash(password));
}
export function createAuth(pool,password,secure=true){
 const cookieName=secure?'__Host-notes_session':'notes_session';
 const digest=token=>createHmac('sha256',password).update('notes-session-v1:'+token).digest('hex');
 const tokenFrom=req=>{
  const cookies=String(req.headers.cookie||'').split(';').map(value=>value.trim());
  const cookie=cookies.find(value=>value.startsWith(cookieName+'='));
  const token=cookie?.slice(cookieName.length+1);
  return /^[a-f0-9]{64}$/.test(token||'')?token:null;
 };
 const cookie=(token,seconds)=>cookieName+'='+token+'; Path=/; HttpOnly; SameSite=Lax; Max-Age='+seconds+(secure?'; Secure':'');
 // Single-owner app: rate-limit failed sign-ins globally, including behind a proxy.
 let failures=0,resetAt=0;
 function limited(){if(Date.now()>=resetAt){failures=0;resetAt=Date.now()+60000;}return failures>=10;}
 return {
  async authenticated(req){
   const token=tokenFrom(req);
   if(!token)return false;
   const result=await pool.query('SELECT 1 FROM app_sessions WHERE token_hash=$1 AND expires_at>now()',[digest(token)]);
   return result.rowCount===1;
  },
  async login(input,req,res){
   if(limited())return 429;
   if(!passwordMatches(input,password)){failures++;return 401;}
   failures=0;
   const old=tokenFrom(req);
   if(old)await pool.query('DELETE FROM app_sessions WHERE token_hash=$1',[digest(old)]);
   await pool.query('DELETE FROM app_sessions WHERE expires_at<=now()');
   const token=randomBytes(32).toString('hex');
   await pool.query('INSERT INTO app_sessions(token_hash,expires_at) VALUES($1,now()+($2::int * interval \'1 second\'))',[digest(token),SESSION_SECONDS]);
   res.setHeader('Set-Cookie',cookie(token,SESSION_SECONDS));
   return 200;
  },
  async logout(req,res){
   const token=tokenFrom(req);
   if(token)await pool.query('DELETE FROM app_sessions WHERE token_hash=$1',[digest(token)]);
   res.setHeader('Set-Cookie',cookie('',0));
  }
 };
}

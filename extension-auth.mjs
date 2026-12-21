import {createHmac,randomBytes} from 'node:crypto';

export function createExtensionAuth(pool,password){
 const digest=token=>createHmac('sha256',password).update('notes-extension-v1:'+token).digest('hex');
 let windowStart=0,writes=0;
 function allowWrite(){const now=Date.now();if(now-windowStart>=60000){windowStart=now;writes=0}if(writes>=20)return false;writes++;return true}
 return {
  async info(){
   const r=await pool.query('SELECT created_at FROM extension_keys WHERE id=1');
   return {connected:!!r.rowCount,createdAt:r.rows[0]?.created_at||null};
  },
  async issue(){
   const token='ynx_'+randomBytes(32).toString('hex');
   await pool.query('INSERT INTO extension_keys(id,token_hash,created_at) VALUES(1,$1,now()) ON CONFLICT (id) DO UPDATE SET token_hash=EXCLUDED.token_hash,created_at=now()',[digest(token)]);
   return {token};
  },
  async revoke(){await pool.query('DELETE FROM extension_keys WHERE id=1')},
  async authenticated(req){
   const origin=req.headers.origin;
   if(origin&&!/^chrome-extension:\/\/[a-p]{32}$/.test(origin))return false;
   const m=String(req.headers.authorization||'').match(/^Bearer (ynx_[a-f0-9]{64})$/);
   if(!m)return false;
   const r=await pool.query('SELECT 1 FROM extension_keys WHERE id=1 AND token_hash=$1',[digest(m[1])]);
   return r.rowCount===1;
  },
  allowWrite
 };
}

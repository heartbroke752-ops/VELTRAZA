import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {get,put,BlobPreconditionFailedError} from '@vercel/blob'

const schema=readFileSync(new URL('./drizzle/0000_private_drive.sql',import.meta.url),'utf8')
const path='drive/current.json'
const storage={
  async read(){
    const file=await get(path,{access:'private',useCache:false})
    if(!file)return {}
    if(!file.blob.etag)throw Error('Missing room version')
    return {etag:file.blob.etag,row:await new Response(file.stream).json()}
  },
  async write(row,etag){
    await put(path,JSON.stringify(row),{access:'private',addRandomSuffix:false,
      contentType:'application/json',...(etag?{ifMatch:etag}:{allowOverwrite:false})})
  }
}

// Run the same SQL as the Worker against a transient copy of the single room.
// Only return a claim after its versioned write succeeds. A racing request
// must re-evaluate the seat, credentials and expiry against the winning row.
export function roomDatabase(store=storage){
  async function execute(sql,args){
    for(let attempt=0;attempt<5;attempt++){
      const {row,etag}=await store.read()
      const db=new DatabaseSync(':memory:')
      let result,next
      try{
        db.exec(schema)
        if(row){
          const cols=db.prepare('PRAGMA table_info(private_drive)').all().map(c=>c.name)
          db.prepare('INSERT INTO private_drive VALUES ('+cols.map(()=>'?').join(',')+')').run(...cols.map(k=>row[k]))
        }
        result=db.prepare(sql).get(...args)
        if(!result||sql.startsWith('SELECT'))return result
        next=db.prepare('SELECT * FROM private_drive').get()??null
      }finally{db.close()}
      // Polls without new data need only refresh presence periodically.
      if(row&&next&&row.room===next.room&&Object.keys(next).every(k=>
        next[k]===row[k]||(k.endsWith('_seen')&&Math.abs(next[k]-row[k])<12000)))return result
      try{await store.write(next,etag);return result}
      catch(e){
        if(!(e instanceof BlobPreconditionFailedError)&&etag)throw e
        if(attempt===4)throw e
        await new Promise(resolve=>setTimeout(resolve,20+Math.random()*60))
      }
    }
  }
  return {prepare:sql=>({bind:(...args)=>({first:()=>execute(sql,args)})})}
}

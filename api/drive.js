import {roomDatabase} from '../server/room-store.js'
import {exchange} from '../server/index.js'
import {createClient} from '@libsql/client/web'
import {readFileSync} from 'node:fs'

const schema=readFileSync(new URL('../server/drizzle/0000_private_drive.sql',import.meta.url),'utf8')
  .replace('CREATE TABLE private_drive','CREATE TABLE IF NOT EXISTS private_drive')
let client, ready

// Reuse the Worker's single-statement, atomic seat claims across instances.
export function database(connection){
  return {prepare(sql){
    return {bind(...args){
      return {async first(){
        const {rows}=await connection.execute({sql,args})
        return rows[0]??null
      }}
    }}
  }}
}

export default {
  async fetch(request){
    const {TURSO_DATABASE_URL:url,TURSO_AUTH_TOKEN:authToken,STRADA_HOST_SHA256}=process.env
    if(process.env.BLOB_READ_WRITE_TOKEN&&!url)return exchange(request,{DB:roomDatabase(),STRADA_HOST_SHA256})
    if(request.method!=='POST'||!url||!authToken||!STRADA_HOST_SHA256)return exchange(request,{})
    try{
      client??=createClient({url,authToken})
      ready??=client.execute(schema).catch(error=>{ready=null;throw error})
      await ready
      return exchange(request,{DB:database(client),STRADA_HOST_SHA256})
    }catch{
      return exchange(request,{})
    }
  }
}

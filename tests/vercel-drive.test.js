import test from 'node:test'
import assert from 'node:assert/strict'
import {createClient} from '@libsql/client'
import {readFileSync} from 'node:fs'
import handler,{database} from '../api/drive.js'
import {exchange} from '../server/index.js'
import {PrivateLink,normalizeCode,roomText} from '../src/private-link.js'
import {randomKey,sha} from '../tools/drive-preview.mjs'

test('Vercel lobby accepts a formatted code and relays both seats through libSQL',async t=>{
  const db=createClient({url:'file::memory:'})
  const url='https://game.example/api/drive'
  assert.equal((await handler.fetch(new Request(url))).status,405)
  await db.execute(readFileSync(new URL('../server/drizzle/0000_private_drive.sql',import.meta.url),'utf8'))
  const host=randomKey()
  const original=globalThis.fetch
  const a=new PrivateLink({direct:false})
  const b=new PrivateLink({direct:false,seat:1,code:normalizeCode(roomText(a.code))})
  t.after(()=>{a.stop();b.stop();globalThis.fetch=original;db.close()})
  globalThis.fetch=(path,opts)=>{
    assert.equal(path,'/api/drive')
    return exchange(new Request(url,opts),{DB:database(db),STRADA_HOST_SHA256:sha('host/'+host)})
  }
  await a.begin('create',{host,setup:{sector:1,weather:1,sky:0,car:2}})
  await b.begin('join')
  const lobby=await a.call('sync')
  assert.match(lobby.pin,/^\d{4}$/)
  assert.equal(lobby.pin,b.pin)
  const approved=await a.call('admit',{pin:lobby.pin})
  assert.ok(approved.start>0)
  assert.equal((await b.call('sync',{frame:'guest'})).start,approved.start)
  assert.equal((await a.call('sync',{frame:'host'})).frame,'guest')
  assert.equal((await b.call('resume')).frame,'host')
  await b.leave()
  await assert.rejects(a.call('sync'),/closed/)
})

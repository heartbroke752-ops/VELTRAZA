import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.location={search:'?map=milan'}
const {sections,roadPoint,heading,tunnelShade,CHUNK,LENGTH}=await import('../src/route.js')
const {cityBlock}=await import('../src/milan.js')
const {newRoom,roomText,normalizeCode}=await import('../src/private-link.js')
const {lookouts}=await import('../src/lookouts.js')

test('Milan invites retain their route after formatting and paste',()=>{
  const code=newRoom()
  assert.match(code,/^ML[A-HJ-NP-Z2-9]{10}$/)
  assert.equal(normalizeCode(roomText(code).toLowerCase()),code)
  assert.equal(normalizeCode('https://example.org/?map=milan#join='+code),code)
})

test('Milan streams bounded blocks with clear traffic lanes across all six districts',()=>{
  assert.equal(sections[0].name,'Duomo')
  assert.equal(sections.at(-1).name,'Navigli')
  assert.equal(lookouts.length,8)
  for(let start=0;start<=LENGTH;start+=CHUNK){
    const mesh=cityBlock(start),g=mesh.geometry,a=g.attributes.position.array
    assert.ok(g.index.count/3<12000)
    assert.equal(tunnelShade(start),0)
    for(let i=0;i<a.length;i+=3){
      assert.ok(Number.isFinite(a[i]+a[i+1]+a[i+2]))
      if(a[i+1]<3.25||a[i+1]>7)continue
      let d=start+40
      for(let j=0;j<5;j++){
        const p=roadPoint(d),t=heading(d)
        d+=(a[i]-p.x)*Math.sin(t)-(a[i+2]-p.z)*Math.cos(t)
      }
      const p=roadPoint(d)
      assert.ok(Math.hypot(a[i]-p.x,a[i+2]-p.z)>4.48,'Obstruction near '+d)
    }
    g.dispose()
  }
})

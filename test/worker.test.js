import test from 'node:test'
import assert from 'node:assert/strict'
import {facebook,channelUrl,collect} from '../extension/scan.js'

test('only configured pages and supported account URLs',()=>{
  assert.equal(channelUrl(facebook).i,0)
  for(const [url,i] of [['https://www.youtube.com/@example',2],['https://www.tiktok.com/@example',1],['https://www.instagram.com/example/',3]]){
    const ref=channelUrl(url)
    assert.equal(ref.i,i)
    assert.deepEqual(channelUrl(ref.url),ref)
  }
  assert.equal(channelUrl('https://www.facebook.com/profile.php?id=999'),undefined)
  const data=collect(channelUrl(facebook),[{metrics:['1.5K followers','12 posts'],clips:[
    {url:'https://www.facebook.com/reel/22',candidates:['12 views','99 views']},
    {url:'https://www.instagram.com/reel/abc/',candidates:['22 views']},
    {url:'https://www.facebook.com/reel/76',candidates:['0 views']}
  ]}])
  assert.equal(data.followers,1500)
  assert.equal(data.posts,12)
  assert.deepEqual(data.clips.map(c=>c.views),[0])
})

test('automatic worker visits Facebook and Reels, retries offline and leaves selected tab open',async t=>{
  t.mock.method(globalThis,'setInterval',()=>0)
  const contents={},visited=[],removed=[],alarms=[],sent=[]
  const event=()=>({addListener(fn){this.fn=fn},removeListener(){this.fn=null}})
  const active=event(),installed=event(),onAlarm=event()
  let url,selected=false,offline=true
  globalThis.chrome={
    storage:{local:{get:async()=>structuredClone(contents),set:async patch=>Object.assign(contents,structuredClone(patch))},onChanged:event()},
    runtime:{onStartup:event(),onInstalled:installed,onMessage:event()},
    alarms:{onAlarm,create:async(name,opts)=>alarms.push([name,opts]),get:async()=>undefined},
    tabs:{onActivated:active,create:async args=>{
      assert.equal(args.active,false)
      visited.push(url=args.url)
      return {id:123}
    },get:async()=>({status:'complete',url,active:selected}),update:async(id,args)=>visited.push(url=args.url),remove:async id=>removed.push(id)},
    scripting:{executeScript:async()=>[{result:{metrics:['ผู้ติดตาม 45 คน'],clips:[{url:'https://www.facebook.com/reel/234',candidates:['2.3K views']}]}}]}
  }
  t.after(()=>{delete globalThis.chrome})
  t.mock.method(globalThis,'setTimeout',fn=>{queueMicrotask(fn)})
  t.mock.method(globalThis,'fetch',async(addr,opts)=>{
    assert.equal(addr,'http://127.0.0.1:4173/api/chrome-scan')
    if(offline)throw Error('offline')
    sent.push(JSON.parse(opts.body))
    return {ok:true}
  })
  await import('../extension/worker.js')
  await installed.fn()
  assert.deepEqual(visited.slice(0, 2),[facebook,facebook+'&sk=reels_tab'])
  assert.ok(removed.includes(123))
  assert.ok(alarms.some(a => a[0] === 'wang.hourly' && a[1].periodInMinutes === 60))
  assert.ok(alarms.some(a => a[0] === 'retry'))
  assert.equal(contents.pending[facebook].clips.length,1)
  offline=false
  await onAlarm.fn({name:'retry'})
  assert.equal(sent[0].clips[0].views,2300)
  assert.equal(sent[0].followers,45)
  assert.deepEqual(contents.pending,{})
  selected=true
  const removedBefore = removed.length
  await onAlarm.fn({name:'wang.hourly'})
  assert.equal(removed.length, removedBefore)
  assert.ok(sent.some(s => s.error === true))
})

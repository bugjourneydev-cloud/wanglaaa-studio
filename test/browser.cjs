const pw = require('playwright'),
  assert = require('node:assert/strict'),
  fs = require('fs'),
  cp = require('child_process')
const dir = 'test-output/' + Date.now()
fs.mkdirSync(dir, { recursive: true })
const start = () =>
  cp.spawn(process.execPath, ['server.js'], {
    env: {
      ...process.env,
      PORT: '4192',
      STUDIO_MODE: 'demo',
      STUDIO_DATA: dir,
    },
  })
let service = start()
const url = 'http://127.0.0.1:4192/'
;(async () => {
  await new Promise((r) => service.stdout.once('data', r))
  const b = await pw.chromium.launch({
    channel: 'chrome',
    args: ['--disable-gpu'],
  })
  try {
    const p = await b.newPage(),
      errors = []
    p.on('response', async (r) => {
      if (r.status() >= 400) console.log(r.status(), r.url(), await r.text())
    })
    p.on('pageerror', (e) => {
      console.error(e)
      errors.push(e)
    })
    p.setDefaultTimeout(12000)
    await p.goto(url)
    await p.waitForSelector('.cards')
    for (const width of [320, 736, 1024, 1380]) {
      await p.setViewportSize({ width, height: 1000 })
      await p.waitForTimeout(120)
      console.log(
        'width',
        width,
        await p.evaluate(() => document.body.scrollWidth),
      )
      if (width === 1380 && process.env.PREVIEW)
        await p.screenshot({ path: 'preview.png', fullPage: true })
      assert.equal(await p.evaluate(() => document.body.scrollWidth), width)
    }
    const video = fs.readFileSync('test/sample.mp4')
    console.log('test mp4 bytes', video.length)
    assert.ok(video.length > 100)
    await p.selectOption('select', { index: 1 })
    await p.click('[data-add]')
    await p.setInputFiles('input[type=file]', {
      name: 'sample.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from(video),
    })
    await p.fill('[name=time]', '16:45')
    await p.click('form button')
    await p.waitForSelector('.job a')
    assert.match(await p.innerText('#wdview'), /16:45/)
    await p.reload()
    await p.waitForSelector('.job a')
    await p.click('[data-cancel]')
    await p.waitForSelector('text=ยกเลิกแล้ว')
    await p.click('aside [data-go="3"]')
    await p.locator('form input').first().fill('test')
    await p.locator('form button').first().click()
    await p.waitForSelector('text=จำลองตอบแล้ว')
    await p.click('#wdnew')
    await p.setInputFiles('input[type=file]', {
      name: 'instant.mp4',
      mimeType: 'video/mp4',
      buffer: Buffer.from(video),
    })
    await p.check('[name=instant]')
    await p.click('form button')
    await p.waitForSelector('text=จำลองเสร็จแล้ว')
    for (const views of [1200, 2400]) {
      await p.goto('about:blank')
      await p.goto(
        url +
          '#import=' +
          encodeURIComponent(
            JSON.stringify({
              title: 'Test',
              url: 'https://youtube.com/shorts/abcdefghijkl'.slice(0, -1),
              views,
            }),
          ),
      )
      await p.click('[data-confirm]')
      await p.waitForTimeout(400)
      console.log(await p.innerText('#notice'))
      await p.waitForSelector('text=บันทึกยอดจาก Chrome แล้ว')
    }
    assert.match(await p.innerText('#wdview'), /1 คลิป · 2,400/)
    const state = await (await fetch(url + 'api/state')).json()
    assert.equal(state.imports.length, 1)
    assert.equal(state.imports[0].views, 2400)
    assert.equal(state.jobs.length, 2)
    assert.equal(state.clips[0].comments.length, 0)
    const readJSON = (file) =>
      JSON.parse(fs.readFileSync(dir + '/' + file, 'utf8'))
    assert.equal(readJSON('chrome.json')[0].views, 2400)
    assert.equal(readJSON('demo/jobs.json').length, 2)
    assert.equal(readJSON('demo/answers.json')[0].sent, true)
    assert.deepEqual(readJSON('demo/channels.json'), [null, null, null, null])
    const stopped = new Promise((r) => service.once('exit', r))
    service.kill()
    await stopped
    service = start()
    await new Promise((r) => service.stdout.once('data', r))
    await p.reload()
    await p.waitForSelector('.cards')
    assert.deepEqual(await (await fetch(url + 'api/state')).json(), state)
    console.log('JSON persisted across server restart')
    const { facebook, channelUrl, inspectChannel, collect } = await import(
      '../extension/scan.js'
    )
    const sample = await b.newPage()
    await sample.setContent(
      '<main><span>ผู้ติดตาม 1.2 หมื่น คน</span><a href="https://www.facebook.com/reel/123456"><span>ยอดวิว 9,876 ครั้ง</span></a><a href="https://www.facebook.com/reel/67890"><span>15 ถูกใจ</span></a></main>',
    )
    const page = await sample.evaluate(inspectChannel, 0)
    const data = collect(channelUrl(facebook), [page, page])
    assert.equal(data.followers, 12000)
    assert.equal(data.clips.length, 1)
    assert.equal(data.clips[0].views, 9876)
    const send = (origin, values) =>
      fetch(url + 'api/chrome-scan', {
        method: 'POST',
        headers: {
          Origin: origin,
          'X-Wang-Scan': '1',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(values),
      })
    const ext = 'chrome-extension://' + 'a'.repeat(32)
    assert.equal((await send('https://invalid.example', data)).status, 403)
    assert.equal(
      (await send(ext, { ...data, observed: Date.now() })).status,
      200,
    )
    assert.equal(
      (
        await send(ext, {
          source: facebook,
          clips: [],
          observed: Date.now(),
          error: true,
        })
      ).status,
      200,
    )
    assert.equal(readJSON('sources.json')[0].followers, 12000)
    assert.equal(readJSON('chrome.json').find((c) => c.i === 0).views, 9876)
    await p.reload()
    await p.waitForSelector('text=9,876 วิว')
    console.log('Facebook sample → JSON → dashboard passed')
    assert.deepEqual(errors, [])
    console.log('passed')
  } finally {
    await b.close()
  }
})()
  .catch((e) => {
    console.error(e)
    process.exitCode = 1
  })
  .finally(() => service.kill())

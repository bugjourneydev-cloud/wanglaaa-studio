import test from 'node:test'
import assert from 'node:assert/strict'
import { parseViews, clipUrl } from '../extension/views.js'
import { parseScheduleText } from '../extension/scan.js'
test('Thai and English counts', () => {
  for (const [s, n] of [
    ['การดู 1.2 หมื่น ครั้ง', 12000],
    ['1.5M views', 1500000],
    ['ยอดวิว ๑๒,๕๐๐', 12500],
    ['0 views', 0],
    ['1.7 ล้าน', 1700000],
  ]) {
    assert.equal(parseViews(s)?.views, n, s)
  }
  for (const s of ['1M views 234 likes', '-15', 'x', '9,8', '1,2M'])
    assert.equal(parseViews(s), undefined)
})
test('only supported clip URLs without tracking parameters', () => {
  const urls = [
    'https://www.facebook.com/reel/123',
    'https://www.tiktok.com/@sample/video/123',
    'https://youtu.be/abcdefghijk',
    'https://www.instagram.com/reel/sample/',
  ]
  urls.forEach((u, i) => {
    const v = clipUrl(u + '?extra=123')
    assert.equal(v.i, i)
    assert.ok(!v.url.includes('extra'))
    assert.deepEqual(clipUrl(v.url), v)
  })
  for (const s of [
    'https://youtube.com.evil.test/watch?v=abcdefghijk',
    'https://www.tiktok.com/',
    'javascript:alert(1)',
    'http://youtube.com/shorts/abcdefghijk',
  ])
    assert.equal(clipUrl(s), undefined)
})
test('parses Thai and English scheduled date/time strings into 24-hour Thailand schedule', () => {
  const refNow = Date.parse('2026-12-24T01:00:00+07:00')
  assert.deepEqual(
    parseScheduleText('กำหนดเวลาแล้ว · 27 ธ.ค. 2569 เวลา 19:30 น.', refNow),
    {
      date: '2026-12-27',
      time: '19:30',
      due: Date.parse('2026-12-27T19:30:00+07:00'),
    },
  )
  assert.deepEqual(
    parseScheduleText('Scheduled for Dec 28, 2026 at 6:15 PM', refNow),
    {
      date: '2026-12-28',
      time: '18:15',
      due: Date.parse('2026-12-28T18:15:00+07:00'),
    },
  )
  assert.deepEqual(
    parseScheduleText('พรุ่งนี้ เวลา 20:00', refNow),
    {
      date: '2026-12-25',
      time: '20:00',
      due: Date.parse('2026-12-25T20:00:00+07:00'),
    },
  )
})

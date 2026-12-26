import { createServer } from 'node:http'
import { jsonFile } from './storage.js'
import {
  mkdirSync,
  createReadStream,
  createWriteStream,
  rmSync,
  existsSync,
  statSync,
} from 'node:fs'
import { join } from 'node:path'
import { pipeline } from 'node:stream/promises'
import { execFile } from 'node:child_process'
import { syncChannel, publish, reply, enabled } from './platforms.js'
import { clipUrl, parseViews } from './extension/views.js'
import { channelUrl } from './extension/scan.js'

const port = Number(process.env.PORT || 4173),
  host = '127.0.0.1:' + port
const demo = process.env.STUDIO_MODE !== 'live'
const dir = join(process.env.STUDIO_DATA || 'data', demo ? 'demo' : 'live')
mkdirSync(dir, { recursive: true })
const queue = jsonFile(join(dir, 'jobs.json'), [])
const answers = jsonFile(join(dir, 'answers.json'), [])
const stats = jsonFile(join(dir, 'channels.json'), [null, null, null, null])
const inbox = jsonFile(join(dir, '..', 'chrome.json'), [])
const scans = jsonFile(join(dir, '..', 'sources.json'), [])
const chromeTasks = jsonFile(join(dir, '..', 'chrome-tasks.json'), [])
const externalScheduled = jsonFile(join(dir, '..', 'scheduled.json'), [])
const externalScheduledMeta = jsonFile(
  join(dir, '..', 'scheduled-meta.json'),
  [],
)

const allJobs = () => queue.read().sort((a, b) => a.due - b.due)
const media = (id) => join(dir, id + '.mp4')
const thai = (t) => new Date(t + 25200000).toISOString().slice(0, 16)
const saveStatuses = (j) =>
  queue.update((rows) => {
    const target = rows.find((row) => row.id === j.id)
    if (target) {
      target.statuses = j.statuses
      target.errors = j.errors || {}
    }
  })
const valid = (ok, msg) => {
  if (!ok) throw Object.assign(new Error(msg), { status: 400 })
}
const read = async (req, limit = 16000) => {
  let raw = ''
  req.setEncoding('utf8')
  for await (const part of req) {
    raw += part
    valid(raw.length <= limit, 'ข้อมูลยาวเกินไป')
  }
  try {
    return JSON.parse(raw)
  } catch {
    valid(false, 'รูปแบบข้อมูลไม่ถูกต้อง')
  }
}

const uploadPages = [
  'https://business.facebook.com/latest/reels_composer',
  'https://www.tiktok.com/tiktokstudio/upload',
  'https://studio.youtube.com/',
  'https://business.facebook.com/latest/reels_composer',
]

function findChromeBinary() {
  const candidates = [
    join(
      process.env.ProgramFiles || 'C:\\Program Files',
      'Google\\Chrome\\Application\\chrome.exe',
    ),
    join(
      process.env.LOCALAPPDATA || '',
      'Google\\Chrome\\Application\\chrome.exe',
    ),
    join(
      process.env['ProgramFiles(x86)'] || 'C:\\Program Files (x86)',
      'Google\\Chrome\\Application\\chrome.exe',
    ),
  ]
  return candidates.find((p) => p && existsSync(p))
}

let lastExtensionPollAt = 0

function openInChromeProfile3(targetUrl) {
  if (process.env.STUDIO_NO_BROWSER === '1' || port === 4192) return false
  // If Chrome Extension v1.4+ is alive and polling /api/chrome-tasks, let the Extension manage tabs cleanly so we never spawn duplicate tabs!
  if (Date.now() - lastExtensionPollAt < 45000) return true
  const bin = findChromeBinary()
  if (!bin) return false
  try {
    execFile(bin, ['--profile-directory=Profile 3', targetUrl], () => {})
    return true
  } catch {
    return false
  }
}

function available() {
  return demo ? [true, false, true, true] : enabled()
}

const isPlaceholderTitle = (title) =>
  !title || /^(คลิป\s+|WangLaaa\s*·|@wang\.laaa\s*·)/i.test(title.trim())

function importExternalScheduled(body) {
  const number = (n) => Number.isSafeInteger(n) && n >= 0
  valid(
    body &&
      Array.isArray(body.items) &&
      body.items.length <= 250 &&
      number(body.observed),
    'รูปแบบคิวตั้งเวลาไม่ถูกต้อง',
  )
  const checkedPlats = new Set(
    (Array.isArray(body.checked) ? body.checked : [])
      .filter((c) => c?.ok && [0, 1, 2, 3].includes(c.i))
      .map((c) => c.i),
  )
  if (checkedPlats.has(0)) checkedPlats.add(3)

  const cleaned = body.items
    .filter(
      (it) =>
        it &&
        [0, 1, 2, 3].includes(it.i) &&
        typeof it.title === 'string' &&
        /^\d{4}-\d{2}-\d{2}$/.test(it.date || '') &&
        /^\d{2}:\d{2}$/.test(it.time || '') &&
        number(it.due),
    )
    .map((it) => ({
      id: String(it.id || it.i + ':' + it.date + ':' + it.time).slice(0, 140),
      i: it.i,
      title: it.title.trim().slice(0, 160),
      date: it.date,
      time: it.time,
      due: it.due,
      url: typeof it.url === 'string' ? it.url.slice(0, 300) : '',
      observed: body.observed,
      source: 'platform',
    }))

  externalScheduled.update((rows) => {
    const minDue = Date.now() - 24 * 3600 * 1000
    const kept = rows.filter(
      (r) => r.due >= minDue && !checkedPlats.has(r.i),
    )
    const byKey = new Map(
      kept.map((r) => [r.i + '|' + r.date + '|' + r.time + '|' + r.title, r]),
    )
    for (const item of cleaned) {
      byKey.set(
        item.i + '|' + item.date + '|' + item.time + '|' + item.title,
        item,
      )
    }
    rows.length = 0
    rows.push(...[...byKey.values()].sort((a, b) => a.due - b.due))
  })

  externalScheduledMeta.update((rows) => {
    rows.length = 0
    rows.push({
      observed: body.observed,
      checked: Array.isArray(body.checked) ? body.checked : [],
      count: cleaned.length,
    })
  })
}

async function syncFacebookScheduledViaGraph() {
  const token = process.env.FB_PAGE_TOKEN
  const pageId = process.env.FB_PAGE_ID
  if (!token || !pageId) return 0
  try {
    const ver = process.env.GRAPH_VERSION || 'v24.0'
    const u = `https://graph.facebook.com/${ver}/${encodeURIComponent(pageId)}/scheduled_posts?fields=id,message,scheduled_publish_time,permalink_url&limit=50`
    const res = await fetch(u, {
      headers: { Authorization: 'Bearer ' + token },
      signal: AbortSignal.timeout(12000),
    })
    if (!res.ok) return 0
    const data = await res.json()
    const items = (data.data || [])
      .filter((p) => Number.isFinite(p.scheduled_publish_time))
      .map((p) => {
        const due = p.scheduled_publish_time * 1000
        const [date, time] = thai(due).split('T')
        return {
          id: 'fb-api:' + p.id,
          i: 0,
          title: (p.message || 'Facebook โพสต์ตั้งเวลา')
            .split('\n')[0]
            .slice(0, 140),
          date,
          time,
          due,
          url:
            p.permalink_url ||
            'https://business.facebook.com/latest/posts/scheduled_posts',
        }
      })
    if (items.length) {
      importExternalScheduled({
        observed: Date.now(),
        checked: [{ i: 0, ok: true }],
        items,
      })
    }
    return items.length
  } catch {
    return 0
  }
}

function importScan(body) {
  const source = channelUrl(body?.source)
  const number = (n) => Number.isSafeInteger(n) && n >= 0
  valid(
    source &&
      Array.isArray(body.clips) &&
      body.clips.length <= 200 &&
      number(body.observed) &&
      body.observed <= Date.now() + 60000,
    'รูปแบบผลการอ่านไม่ถูกต้อง',
  )
  const entries = body.clips.map((clip) => {
    const ref = clipUrl(clip.url)
    valid(
      ref &&
        ref.i === source.i &&
        number(clip.views) &&
        typeof clip.title === 'string' &&
        clip.title.length <= 180,
      'ตรวจสอบคลิป',
    )
    const cleanComments = Array.isArray(clip.comments)
      ? clip.comments
          .filter(
            (c) =>
              c &&
              typeof c.id === 'string' &&
              typeof c.text === 'string' &&
              c.text.trim(),
          )
          .slice(0, 50)
          .map((c) => ({
            id: c.id.slice(0, 140),
            author:
              typeof c.author === 'string' ? c.author.slice(0, 80) : undefined,
            text: c.text.slice(0, 500),
            canReply: c.canReply !== false,
          }))
      : undefined
    return {
      ...ref,
      views: clip.views,
      title: clip.title,
      estimate: !!clip.estimate,
      source: source.url,
      updated: body.observed,
      ...(cleanComments ? { comments: cleanComments } : {}),
      ...(number(clip.commentsTotal)
        ? { commentsTotal: clip.commentsTotal }
        : {}),
    }
  })
  if (entries.length)
    inbox.update((rows) => {
      const indices = new Map(rows.map((row, i) => [row.url, i]))
      for (const entry of entries) {
        const idx = indices.get(entry.url)
        if (idx === undefined) {
          indices.set(entry.url, rows.length)
          rows.push(entry)
        } else if (rows[idx].updated <= entry.updated) {
          const prev = rows[idx]
          rows[idx] = {
            ...prev,
            ...entry,
            title:
              isPlaceholderTitle(entry.title) && !isPlaceholderTitle(prev.title)
                ? prev.title
                : entry.title,
            comments: entry.comments ?? prev.comments,
            commentsTotal: entry.commentsTotal ?? prev.commentsTotal,
          }
        }
      }
    })
  scans.update((rows) => {
    const idx = rows.findIndex((r) => r.i === source.i || r.url === source.url)
    const prev = rows[idx]
    if (prev?.observed > body.observed) return
    const result = {
      ...prev,
      ...source,
      ...(typeof body.name === 'string' && body.name.trim()
        ? { name: body.name.trim().slice(0, 100) }
        : {}),
      observed: body.observed,
      found: number(body.total) ? body.total : entries.length,
      discovered: number(body.discovered) ? body.discovered : entries.length,
      scanning: !!body.scanning,
      interrupted: !!body.interrupted,
      error: !!body.error,
    }
    for (const key of ['followers', 'posts', 'views'])
      if (number(body[key])) {
        result[key] = body[key]
        result[key + 'Estimate'] = !!body[key + 'Estimate']
        result[key + 'At'] = body.observed
      }
    if (idx < 0) rows.push(result)
    else rows[idx] = result
  })
}

async function refreshYouTubeDirect() {
  const headers = {
    'User-Agent':
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
    'Accept-Language': 'th-TH,th;q=0.9,en;q=0.8',
  }
  const walk = (obj, fn) => {
    if (!obj || typeof obj !== 'object') return
    fn(obj)
    for (const v of Object.values(obj)) walk(v, fn)
  }
  const handle = process.env.YT_HANDLE || '@WangLaaa'
  const base = 'https://www.youtube.com/' + handle.replace(/^\/+/, '')
  const aboutHtml = await (
    await fetch(base + '/about', {
      headers,
      signal: AbortSignal.timeout(15000),
    })
  ).text()
  const aboutMatch = aboutHtml.match(/var ytInitialData = (\{.+?\});<\/script>/)
  valid(aboutMatch, 'อ่านหน้าช่อง YouTube ไม่สำเร็จ')
  const aboutData = JSON.parse(aboutMatch[1])
  let ytAbout = null
  walk(aboutData, (o) => {
    if (o.aboutChannelViewModel) ytAbout = o.aboutChannelViewModel
  })
  const followers =
    parseViews(
      ytAbout?.subscriberCountText
        ?.replace(/^(?:ผู้ติดตาม|subscribers?)\s*/i, '')
        .replace(/\s*(?:คน|subscribers?)$/i, ''),
    )?.views ?? null
  const posts =
    parseViews(
      ytAbout?.videoCountText
        ?.replace(/^วิดีโอ\s*/, '')
        .replace(/\s*รายการ$/, ''),
    )?.views ?? null
  const totalViews =
    parseViews(
      ytAbout?.viewCountText?.replace(/^การดู\s*/, '').replace(/\s*ครั้ง$/, ''),
    )?.views ?? null

  const ytIds = new Map()
  const vHtml = await (
    await fetch(base + '/videos', {
      headers,
      signal: AbortSignal.timeout(15000),
    })
  ).text()
  const vMatch = vHtml.match(/var ytInitialData = (\{.+?\});<\/script>/)
  if (vMatch) {
    walk(JSON.parse(vMatch[1]), (o) => {
      if (
        o.lockupViewModel?.contentId &&
        o.lockupViewModel?.metadata?.lockupMetadataViewModel
      ) {
        const vid = o.lockupViewModel.contentId
        const m = o.lockupViewModel.metadata.lockupMetadataViewModel
        let viewStr = ''
        walk(m.metadata, (p) => {
          if (
            p.accessibilityLabel &&
            /การดู|views/i.test(p.accessibilityLabel)
          ) {
            viewStr = p.accessibilityLabel
          }
        })
        const pv = parseViews(viewStr.replace(/\s*ครั้ง$/, '')) || {
          views: 0,
          estimate: false,
        }
        ytIds.set(vid, {
          title: (m.title?.content || 'คลิป ' + vid).slice(0, 180),
          views: pv.views,
          estimate: pv.estimate,
        })
      }
    })
  }
  const sHtml = await (
    await fetch(base + '/shorts', {
      headers,
      signal: AbortSignal.timeout(15000),
    })
  ).text()
  const sApiKey = sHtml.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
  const sClientVer =
    sHtml.match(/"INNERTUBE_CLIENT_VERSION":"([^"]+)"/)?.[1] ||
    '2.20241201.00.00'
  const sMatch = sHtml.match(/var ytInitialData = (\{.+?\});<\/script>/)
  const parseShortsTree = (tree) => {
    const tokens = []
    walk(tree, (o) => {
      if (o.shortsLockupViewModel) {
        const s = o.shortsLockupViewModel
        const vid = s.onTap?.innertubeCommand?.reelWatchEndpoint?.videoId
        const title = s.overlayMetadata?.primaryText?.content || 'คลิป ' + vid
        const a11y = s.accessibilityText || ''
        const viewPart =
          a11y.match(
            /การดู\s+([\d,.]+\s*(?:พันล้าน|ล้าน|แสน|หมื่น|พัน|[kmb])?)\s*ครั้ง/i,
          )?.[1] ||
          s.overlayMetadata?.secondaryText?.content ||
          '0'
        const pv = parseViews(viewPart) || { views: 0, estimate: false }
        if (vid && !ytIds.has(vid)) {
          ytIds.set(vid, {
            title: title.slice(0, 180),
            views: pv.views,
            estimate: pv.estimate,
          })
        }
      }
      const t =
        o.continuationItemRenderer?.continuationEndpoint?.continuationCommand
          ?.token
      if (t) tokens.push(t)
    })
    return tokens
  }
  let nextTokens = sMatch ? parseShortsTree(JSON.parse(sMatch[1])) : []
  const seen = new Set()
  while (nextTokens.length && sApiKey) {
    const token = nextTokens.shift()
    if (seen.has(token)) continue
    seen.add(token)
    const r = await fetch(
      'https://www.youtube.com/youtubei/v1/browse?key=' + sApiKey,
      {
        method: 'POST',
        headers: { ...headers, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          context: {
            client: {
              clientName: 'WEB',
              clientVersion: sClientVer,
              hl: 'th',
              gl: 'TH',
            },
          },
          continuation: token,
        }),
        signal: AbortSignal.timeout(15000),
      },
    )
    if (!r.ok) continue
    for (const mt of parseShortsTree(await r.json())) {
      if (!seen.has(mt)) nextTokens.push(mt)
    }
  }

  // Fetch exact views & unanswered comments for recent 18 videos + remaining listing stats
  const entriesList = [...ytIds.entries()]
  const now = Date.now()
  const clips = []
  let idx = 0
  const workers = Array.from({ length: 6 }, async () => {
    while (idx < entriesList.length) {
      const currentIdx = idx++
      const [vid, info] = entriesList[currentIdx]
      let views = info.views
      let estimate = info.estimate
      const comments = []
      let commentsTotal = 0
      if (currentIdx < 25) {
        try {
          const wHtml = await (
            await fetch('https://www.youtube.com/watch?v=' + vid, {
              headers,
              signal: AbortSignal.timeout(12000),
            })
          ).text()
          const exact = wHtml.match(/"viewCount":"(\d+)"/)
          if (exact) {
            views = Number(exact[1])
            estimate = false
          }
          const apiKey = wHtml.match(/"INNERTUBE_API_KEY":"([^"]+)"/)?.[1]
          const initM = wHtml.match(/var ytInitialData = (\{.+?\});<\/script>/)
          if (initM && apiKey) {
            let cToken = null
            walk(JSON.parse(initM[1]), (o) => {
              const t =
                o.continuationItemRenderer?.continuationEndpoint
                  ?.continuationCommand?.token
              if (t && !cToken) cToken = t
            })
            if (cToken) {
              const cRes = await fetch(
                'https://www.youtube.com/youtubei/v1/next?key=' + apiKey,
                {
                  method: 'POST',
                  headers: { ...headers, 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    context: {
                      client: {
                        clientName: 'WEB',
                        clientVersion: sClientVer,
                        hl: 'th',
                        gl: 'TH',
                      },
                    },
                    continuation: cToken,
                  }),
                  signal: AbortSignal.timeout(12000),
                },
              )
              if (cRes.ok) {
                const cData = await cRes.json()
                const entities = new Map()
                walk(cData, (o) => {
                  if (o.commentEntityPayload?.properties?.commentId) {
                    entities.set(
                      o.commentEntityPayload.properties.commentId,
                      o.commentEntityPayload,
                    )
                  }
                })
                walk(cData, (o) => {
                  if (o.commentThreadRenderer) {
                    const cid =
                      o.commentThreadRenderer.commentViewModel?.commentViewModel
                        ?.commentId
                    const ent = entities.get(cid)
                    if (!ent) return
                    commentsTotal++
                    if (ent.author?.isCreator) return
                    const hasCreatorReply =
                      !!o.commentThreadRenderer.replies?.commentRepliesRenderer
                        ?.viewRepliesCreatorThumbnail
                    if (!hasCreatorReply) {
                      comments.push({
                        id: '2:' + cid,
                        author: ent.author?.displayName || 'ผู้ชม',
                        text: (
                          ent.properties?.content?.content ||
                          '(สติกเกอร์ / อิโมจิ YouTube)'
                        ).slice(0, 500),
                        canReply: true,
                      })
                    }
                  }
                })
              }
            }
          }
        } catch {}
      }
      clips.push({
        url: 'https://www.youtube.com/watch?v=' + vid,
        title: info.title.replace(/\s+/g, ' ').trim().slice(0, 180),
        views,
        estimate,
        comments,
        commentsTotal,
      })
    }
  })
  await Promise.all(workers)
  importScan({
    source: base + '/shorts',
    name: 'ว่างล้าาา WangLaaa',
    followers,
    posts,
    views: totalViews,
    observed: now,
    total: clips.length,
    discovered: clips.length,
    clips,
  })
}

function buildUnifiedChannels(synced, scanRows, importedClips) {
  return [0, 1, 2, 3].map((i) => {
    const apiCh = synced[i]
    const scanCh = scanRows.find((s) => s.i === i)
    const chClips = importedClips.filter((c) => c.i === i)
    if (!apiCh && !scanCh && !chClips.length) return null
    const summedViews = chClips.reduce((sum, c) => sum + (c.views || 0), 0)
    return {
      name:
        apiCh?.name ||
        scanCh?.name ||
        ['WangLaaa', '@wang.laaa', 'ว่างล้าาา WangLaaa', '@wang.laaa'][i],
      url: scanCh?.url || null,
      followers: apiCh?.followers ?? scanCh?.followers ?? null,
      followersEstimate: !!scanCh?.followersEstimate && apiCh?.followers == null,
      followersAt:
        Math.max(apiCh?.updated || 0, scanCh?.followersAt || 0) ||
        scanCh?.observed ||
        null,
      posts: apiCh?.posts ?? scanCh?.posts ?? (chClips.length || null),
      views:
        apiCh?.views ??
        (chClips.length ? Math.max(scanCh?.views || 0, summedViews) : scanCh?.views ?? null),
      viewsEstimate: chClips.some((c) => c.estimate) && apiCh?.views == null,
      clipCount: chClips.length,
      updated: Math.max(apiCh?.updated || 0, scanCh?.observed || 0) || null,
    }
  })
}

function snapshot() {
  const synced = stats.read()
  const scanRows = scans.read()
  const imported = inbox.read().sort((a, b) => b.updated - a.updated)
  const hasRealChromeData = scanRows.length > 0 || imported.length > 0

  let clips
  if (!demo && synced.some(Boolean)) {
    // Merge API clips with Chrome imported clips
    const apiClips = synced.flatMap((c) => c?.clips || [])
    const seen = new Set(apiClips.map((c) => c.url))
    const extra = imported
      .filter((c) => !seen.has(c.url))
      .map((c) => ({
        i: c.i,
        url: c.url,
        title: c.title,
        views: c.views,
        estimate: !!c.estimate,
        updated: c.updated,
        commentsTotal: c.commentsTotal ?? (c.comments?.length || 0),
        comments: Array.isArray(c.comments) ? c.comments.map((x) => ({ ...x })) : [],
        incomplete: !Array.isArray(c.comments) && (c.commentsTotal || 0) > 0,
      }))
    clips = [...apiClips, ...extra]
  } else if (hasRealChromeData && (!demo || process.env.PORT !== '4192')) {
    clips = imported.map((c) => ({
      i: c.i,
      url: c.url,
      title: c.title,
      views: c.views,
      estimate: !!c.estimate,
      updated: c.updated,
      commentsTotal: c.commentsTotal ?? (c.comments?.length || 0),
      comments: Array.isArray(c.comments)
        ? c.comments.map((x) => ({ ...x, canReply: x.canReply !== false }))
        : [],
      incomplete: !Array.isArray(c.comments) && (c.commentsTotal || 0) > 0,
    }))
  } else if (demo) {
    clips = [
      ['กาแฟแก้วแรกของวัน', 38410, 'ใช้เมล็ดกาแฟจากที่ไหนครับ'],
      ['เที่ยวทะเลวันเดียว', 92800, null],
      ['มื้อเช้า 5 นาที', 24760, 'ใช้กระทะขนาดไหนคะ'],
      ['คาเฟ่เปิดใหม่', 16520, 'ร้านอยู่แถวไหนคะ'],
    ].map(([title, views, text], i) => ({
      title,
      views,
      i,
      comments: text ? [{ id: 'demo' + i, text, canReply: i !== 3 }] : [],
      incomplete: !text,
    }))
  } else {
    clips = []
  }

  const sent = new Set(
    answers
      .read()
      .filter((a) => a.sent)
      .map((a) => a.id),
  )
  for (const c of clips) {
    c.comments = (c.comments || []).filter((a) => !sent.has(a.id))
  }

  const unifiedChannels = buildUnifiedChannels(synced, scanRows, imported)
  const useRealDashboard =
    hasRealChromeData && (!demo || process.env.PORT !== '4192')

  const extSched = externalScheduled
    .read()
    .filter((r) => r.due >= Date.now() - 12 * 3600 * 1000)
    .sort((a, b) => a.due - b.due)
  const extMeta = externalScheduledMeta.read()[0] || null

  return {
    demo,
    realData: useRealDashboard,
    available: available(),
    clips,
    channels: useRealDashboard
      ? unifiedChannels
      : synced.map((c) => c && { ...c, clips: undefined }),
    jobs: allJobs().map((j) => ({
      ...j,
      hasFile: existsSync(media(j.id)),
    })),
    externalScheduled: extSched,
    externalScheduledMeta: extMeta,
    scans: scanRows,
    imports: imported,
  }
}

function enqueueScanScheduledTask() {
  chromeTasks.update((rows) => {
    for (let k = rows.length - 1; k >= 0; k--) {
      if (
        rows[k].type === 'scan-scheduled' &&
        ['pending', 'dispatched'].includes(rows[k].status)
      ) {
        rows.splice(k, 1)
      }
    }
    rows.push({
      id: crypto.randomUUID(),
      type: 'scan-scheduled',
      status: 'pending',
      created: Date.now(),
    })
  })
}

function enqueueScanFollowersTask() {
  chromeTasks.update((rows) => {
    for (let k = rows.length - 1; k >= 0; k--) {
      if (
        rows[k].type === 'scan-followers' &&
        ['pending', 'dispatched'].includes(rows[k].status)
      ) {
        rows.splice(k, 1)
      }
    }
    rows.push({
      id: crypto.randomUUID(),
      type: 'scan-followers',
      status: 'pending',
      created: Date.now(),
    })
  })
}

function enqueueNativeScheduleTasks(job, targetPlatformIds) {
  const wanted = new Set(targetPlatformIds)
  const groups = []
  // Group Facebook (0) + Instagram (3) into a single Meta Business Suite Reels Composer tab!
  const metaTargets = [0, 3].filter((p) => wanted.has(p))
  if (metaTargets.length) {
    groups.push({
      taskKey: 'meta',
      i: 0,
      targets: metaTargets,
      url: uploadPages[0],
    })
  }
  if (wanted.has(1)) {
    groups.push({
      taskKey: 'tiktok',
      i: 1,
      targets: [1],
      url: uploadPages[1],
    })
  }
  if (wanted.has(2)) {
    groups.push({
      taskKey: 'youtube',
      i: 2,
      targets: [2],
      url: uploadPages[2],
    })
  }

  chromeTasks.update((rows) => {
    const cutoff = Date.now() - 3600000
    for (const grp of groups) {
      for (let k = rows.length - 1; k >= 0; k--) {
        const r = rows[k]
        if (
          r.created < cutoff ||
          (r.type === 'publish' &&
            (r.taskKey === grp.taskKey || r.i === grp.i) &&
            ['pending', 'dispatched'].includes(r.status))
        ) {
          rows.splice(k, 1)
        }
      }
      rows.push({
        id: crypto.randomUUID(),
        type: 'publish',
        taskKey: grp.taskKey,
        jobId: job.id,
        i: grp.i,
        targets: grp.targets,
        title: job.title,
        caption: job.caption,
        captions: job.captions || {},
        privacy: job.privacy,
        date: job.date,
        time: job.time,
        due: job.due,
        autoConfirm: !!job.autoConfirm,
        reelFormat: '9:16',
        status: 'pending',
        created: Date.now(),
      })
    }
  })

  for (const grp of groups) {
    openInChromeProfile3(grp.url)
  }
}

function recordScheduledOnCalendar(job, platIds) {
  if (!platIds.length) return
  const now = Date.now()
  externalScheduled.update((rows) => {
    for (const p of platIds) {
      const dup = rows.some(
        (r) => r.i === p && r.date === job.date && r.time === job.time,
      )
      if (!dup) {
        rows.push({
          id: 'native:' + job.id + ':' + p,
          i: p,
          title: job.title,
          date: job.date,
          time: job.time,
          due: job.due,
          url: uploadPages[p],
          observed: now,
          source: 'platform',
        })
      }
    }
    rows.sort((a, b) => a.due - b.due)
  })
}

function finalizeJobIfAllScheduled(jobId) {
  const j = allJobs().find((row) => row.id === jobId)
  if (!j) return false
  // Record ONLY the platforms that genuinely succeeded onto the calendar immediately
  const succeededPlats = j.ids.filter((i) =>
    ['scheduled_on_platform', 'posted', 'accepted'].includes(j.statuses[i]),
  )
  if (succeededPlats.length) {
    recordScheduledOnCalendar(j, succeededPlats)
  }
  const terminal = ['scheduled_on_platform', 'posted', 'accepted', 'cancelled']
  const allDone = j.ids.every((i) => terminal.includes(j.statuses[i]))
  if (allDone) {
    // Delete temporary local .mp4 ONLY when every selected platform is confirmed done (never delete while any platform failed or is still waiting!)
    rmSync(media(j.id), { force: true })
    if (succeededPlats.length) enqueueScanScheduledTask()
    return true
  }
  return false
}

const platNames = ['Facebook', 'TikTok', 'YouTube', 'Instagram']

function detectServerConflicts(dueMs, targetIds) {
  const wanted = new Set(targetIds)
  const clashes = []
  const seenKey = new Set()
  const windowMs = 30 * 60 * 1000
  for (const ext of externalScheduled.read()) {
    if (!wanted.has(ext.i) || !Number.isFinite(ext.due)) continue
    if (Math.abs(ext.due - dueMs) <= windowMs) {
      const key = `${ext.i}|${ext.date}|${ext.time}|${ext.title}`
      if (!seenKey.has(key)) {
        seenKey.add(key)
        clashes.push(
          `${platNames[ext.i]} ซ้ำกับ “${ext.title}” (${ext.time} น.)`,
        )
      }
    }
  }
  for (const job of allJobs()) {
    if (!Number.isFinite(job.due) || Math.abs(job.due - dueMs) > windowMs)
      continue
    for (const p of job.ids || []) {
      if (
        !wanted.has(p) ||
        !['scheduled_on_platform', 'posted', 'accepted'].includes(
          job.statuses?.[p],
        )
      )
        continue
      const key = `${p}|${job.date}|${job.time}|${job.title}`
      if (!seenKey.has(key)) {
        seenKey.add(key)
        clashes.push(
          `${platNames[p]} ซ้ำกับ “${job.title}” (${job.time} น.)`,
        )
      }
    }
  }
  return clashes
}

async function upload(req) {
  let meta
  try {
    meta = JSON.parse(decodeURIComponent(req.headers['x-job']))
  } catch {
    valid(false, 'ข้อมูลคิวไม่ถูกต้อง')
  }
  const {
    title,
    caption,
    captions,
    ids,
    instant,
    when,
    privacy,
    autoConfirm,
    nativeSchedule,
    allowConflict,
  } = meta || {}
  valid(
    typeof title === 'string' &&
      title.trim() &&
      title.length <= 100 &&
      typeof caption === 'string' &&
      caption.length <= 2000,
    'ตรวจสอบชื่อและคำบรรยาย',
  )
  const cleanCaptions = {}
  if (captions && typeof captions === 'object') {
    for (const k of [0, 1, 2, 3]) {
      if (typeof captions[k] === 'string' && captions[k].trim()) {
        valid(captions[k].length <= 2200, 'แคปชันแยกช่องยาวเกินไป')
        cleanCaptions[k] = captions[k].trim()
      }
    }
  }
  valid(
    Array.isArray(ids) &&
      ids.length &&
      new Set(ids).size === ids.length &&
      ids.every((i) => [0, 1, 2, 3].includes(i)),
    'เลือกช่องทางให้ถูกต้อง',
  )
  valid(
    typeof instant === 'boolean' &&
      ['private', 'unlisted', 'public'].includes(privacy),
    'ตรวจสอบการเผยแพร่',
  )
  const isNativeSchedule = nativeSchedule !== false && port !== 4192
  const due = instant ? Date.now() : Date.parse(when + ':00+07:00')
  if (isNativeSchedule) {
    const [, mmPart] = String(when || '').split(':')
    valid(
      ['00', '15', '30', '45'].includes(mmPart),
      'กรุณาเลือกนาทีเป็น 00, 15, 30 หรือ 45 เพื่อให้ตรงกันทุกแพลตฟอร์ม',
    )
    valid(
      Number.isFinite(due) &&
        thai(due) === when &&
        due >= Date.now() + 24 * 60 * 1000,
      'ต้องตั้งเวลาล่วงหน้าอย่างน้อย 25 นาทีตามข้อกำหนดของแพลตฟอร์ม',
    )
    if (!allowConflict) {
      const clashes = detectServerConflicts(due, ids)
      valid(
        clashes.length === 0,
        'เวลาชนกับคิวที่ตั้งไว้แล้ว: ' + clashes.join(', '),
      )
    }
  } else {
    valid(
      instant || (Number.isFinite(due) && thai(due) === when && due > Date.now()),
      'เลือกเวลาล่วงหน้า',
    )
  }
  valid(meta.demo === demo, 'โหมดเปลี่ยนไป โปรดโหลดใหม่')
  const ready = available()
  valid(
    Array.isArray(meta.auto) &&
      JSON.stringify(meta.auto) === JSON.stringify(ids.filter((i) => ready[i])),
    'สิทธิ์เปลี่ยนไป โปรดโหลดใหม่',
  )
  const id = crypto.randomUUID(),
    file = media(id)
  const size = Number(req.headers['content-length'])
  valid(
    size >= 12 &&
      size <= 512 * 1024 * 1024 &&
      req.headers['content-type'] === 'video/mp4',
    'รองรับไฟล์ MP4 สูงสุด 512 MB',
  )
  try {
    await pipeline(req, createWriteStream(file, { flags: 'wx' }))
    const { open } = await import('node:fs/promises')
    const fd = await open(file, 'r'),
      buf = Buffer.alloc(12)
    try {
      await fd.read(buf, 0, 12, 0)
    } finally {
      await fd.close()
    }
    valid(
      buf.toString('ascii', 4, 8) === 'ftyp' && statSync(file).size === size,
      'ไฟล์ MP4 ไม่ถูกต้อง',
    )
    const statuses = Object.fromEntries(
      ids.map((i) => [
        i,
        isNativeSchedule
          ? 'staging_schedule'
          : ready[i]
            ? 'queued'
            : 'manual',
      ]),
    )
    const [date, time] = thai(due).split('T')
    const createdJob = {
      id,
      title,
      caption,
      captions: cleanCaptions,
      ids,
      privacy,
      autoConfirm: !!autoConfirm,
      nativeSchedule: isNativeSchedule,
      date,
      time,
      due,
      statuses,
      errors: {},
    }
    queue.update((rows) => rows.push(createdJob))
    // Immediately dispatch to platforms to set Native Schedule NOW (no waiting for due time!)
    if (isNativeSchedule) {
      enqueueNativeScheduleTasks(createdJob, ids)
    }
  } catch (e) {
    rmSync(file, { force: true })
    throw e
  }
  return { id }
}

let busy = false
function recoverQueue() {
  for (const j of allJobs()) {
    if (!j.ids.some((i) => j.statuses[i] === 'sending')) continue
    for (const i of j.ids)
      if (j.statuses[i] === 'sending') j.statuses[i] = 'check'
    saveStatuses(j)
  }
}

async function tick() {
  if (busy) return
  busy = true
  try {
    for (const j of allJobs()) {
      // Native schedule jobs are uploaded immediately at creation time, never held for local timer!
      if (j.nativeSchedule) continue
      if (j.due > Date.now()) break
      for (const i of j.ids) {
        const current = allJobs().find((row) => row.id === j.id)
        if (current?.statuses[i] !== 'queued') continue
        current.statuses[i] = 'sending'
        saveStatuses(current)
        let result = 'check'
        try {
          if (!existsSync(media(j.id))) result = 'missing'
          else if (!demo && enabled()[i]) {
            if (Date.now() - j.due > 15 * 60 * 1000) result = 'manual'
            else result = await publish(i, j, media(j.id))
          } else if (demo) {
            result = 'simulated'
          } else {
            result = 'manual'
          }
        } catch {
          result = 'check'
        }
        const latest = allJobs().find((row) => row.id === j.id)
        if (latest) {
          latest.statuses[i] = result
          saveStatuses(latest)
        }
      }
    }
  } catch {
    console.error('อ่านหรือบันทึก jobs.json ไม่สำเร็จ โปรดตรวจสอบไฟล์')
  } finally {
    busy = false
  }
}

const types = {
  '/': 'text/html',
  '/ui.js': 'text/javascript',
  '/style.css': 'text/css',
  '/navy.css': 'text/css',
}

const server = createServer(async (req, res) => {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'self'; style-src 'self' 'unsafe-inline'; media-src 'self' blob:; frame-ancestors 'none'; base-uri 'none'",
  )
  const path = req.url
  const json = (v, code = 200) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8' })
    res.end(JSON.stringify(v))
  }
  const isExtensionReq =
    req.headers.host === host &&
    /^chrome-extension:\/\/[a-p]{32}$/.test(req.headers.origin || '') &&
    req.headers['x-wang-scan'] === '1'

  try {
    if (
      path === '/api/chrome-scheduled' &&
      req.method === 'POST' &&
      isExtensionReq &&
      req.headers['content-type'] === 'application/json'
    ) {
      lastExtensionPollAt = Date.now()
      importExternalScheduled(await read(req, 128000))
      return json({ ok: true })
    }
    if (
      path === '/api/chrome-scan' &&
      req.method === 'POST' &&
      isExtensionReq &&
      req.headers['content-type'] === 'application/json'
    ) {
      lastExtensionPollAt = Date.now()
      importScan(await read(req, 256000))
      return json({ ok: true })
    }
    if (
      path === '/api/chrome-tasks' &&
      req.headers.host === host &&
      req.headers['x-wang-scan'] === '1'
    ) {
      lastExtensionPollAt = Date.now()
      if (req.method === 'GET') {
        const pending = chromeTasks
          .read()
          .filter((t) => t.status === 'pending')
          .slice(0, 4)
        if (pending.length) {
          const ids = new Set(pending.map((p) => p.id))
          chromeTasks.update((rows) => {
            for (const r of rows)
              if (ids.has(r.id)) r.status = 'dispatched'
          })
        }
        return json({ tasks: pending })
      }
      if (req.method === 'POST' && isExtensionReq) {
        const update = await read(req)
        let matchedTask = null
        chromeTasks.update((rows) => {
          const found = rows.find((r) => r.id === update?.id)
          if (found) {
            found.status = String(update.status || 'done').slice(0, 40)
            if (typeof update?.error === 'string') {
              found.error = update.error.slice(0, 240)
            }
            matchedTask = { ...found }
          }
        })
        if (matchedTask?.type === 'publish' && matchedTask.jobId) {
          const j = allJobs().find((row) => row.id === matchedTask.jobId)
          if (j) {
            j.errors = j.errors || {}
            const targets = Array.isArray(matchedTask.targets)
              ? matchedTask.targets
              : [matchedTask.i]
            const perPlat =
              update?.platformResults && typeof update.platformResults === 'object'
                ? update.platformResults
                : null
            for (const p of targets) {
              if (!j.ids.includes(p)) continue
              const pRes = perPlat?.[p]
              const rawSt = pRes?.status || update.status
              const nextStatus =
                rawSt === 'scheduled_on_platform'
                  ? 'scheduled_on_platform'
                  : rawSt === 'failed'
                    ? 'failed'
                    : 'staged_on_platform'
              j.statuses[p] = nextStatus
              if (nextStatus === 'failed') {
                j.errors[p] = String(
                  pRes?.error ||
                    update.error ||
                    'แนบไฟล์หรือตั้งเวลาบนแพลตฟอร์มไม่สำเร็จ',
                ).slice(0, 240)
              } else {
                delete j.errors[p]
              }
            }
            saveStatuses(j)
            finalizeJobIfAllScheduled(j.id)
          }
        }
        return json({ ok: true })
      }
    }
    if (
      /^\/files\/[a-f0-9-]{36}$/.test(path) &&
      req.method === 'GET' &&
      req.headers.host === host &&
      existsSync(media(path.slice(7)))
    ) {
      res.setHeader('Content-Type', 'video/mp4')
      res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*')
      res.setHeader(
        'Content-Disposition',
        'attachment; filename="wang-video.mp4"',
      )
      return await pipeline(createReadStream(media(path.slice(7))), res)
    }

    if (
      req.headers.host !== host ||
      (req.headers['sec-fetch-site'] === 'cross-site' && path !== '/') ||
      (req.method !== 'GET' && req.headers.origin !== 'http://' + host)
    )
      return json({ error: 'เข้าถึงได้เฉพาะในเครื่อง' }, 403)
    if (req.method === 'GET') {
      if (Object.hasOwn(types, path)) {
        res.setHeader('Content-Type', types[path] + '; charset=utf-8')
        return await pipeline(
          createReadStream('public' + (path === '/' ? '/index.html' : path)),
          res,
        )
      }
      if (path === '/api/state') return json(snapshot())
      if (path === '/api/sample-video') {
        const samplePath = existsSync('test/vertical-reel-sample.mp4')
          ? 'test/vertical-reel-sample.mp4'
          : 'test/sample.mp4'
        if (existsSync(samplePath)) {
          res.setHeader('Content-Type', 'video/mp4')
          return await pipeline(createReadStream(samplePath), res)
        }
      }
    }
    if (req.method !== 'POST') return json({ error: 'ไม่พบรายการ' }, 404)
    if (path === '/api/jobs') {
      const result = await upload(req)
      void tick()
      return json(result, 201)
    }
    const body = await read(req)
    valid(body?.demo === demo, 'โปรดโหลดหน้าใหม่')
    if (path === '/api/import') {
      const ref = clipUrl(body.url)
      valid(
        ref &&
          Number.isSafeInteger(body.views) &&
          body.views >= 0 &&
          typeof body.title === 'string' &&
          body.title.trim() &&
          body.title.length <= 180,
        'ตรวจสอบลิงก์ ชื่อคลิป และยอดวิว',
      )
      inbox.update((rows) => {
        const entry = {
          ...ref,
          title: body.title,
          views: body.views,
          estimate: !!body.estimate,
          updated: Date.now(),
        }
        const index = rows.findIndex((row) => row.url === ref.url)
        if (index < 0) rows.push(entry)
        else rows[index] = { ...rows[index], ...entry }
      })
    } else if (path === '/api/refresh-youtube') {
      await refreshYouTubeDirect()
    } else if (path === '/api/sync-followers') {
      await refreshYouTubeDirect().catch(() => {})
      enqueueScanFollowersTask()
    } else if (path === '/api/sync-scheduled') {
      await syncFacebookScheduledViaGraph()
      enqueueScanScheduledTask()
    } else if (path === '/api/remove-external-scheduled') {
      externalScheduled.update((rows) => {
        const idx = rows.findIndex((r) => r.id === body.id)
        if (idx >= 0) rows.splice(idx, 1)
      })
    } else if (path === '/api/chrome-publish') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(
        j &&
          j.ids.includes(body.i) &&
          existsSync(media(j.id)),
        'ไฟล์ MP4 ถูกลบไปแล้วหลังตั้งเวลาสำเร็จ (หากต้องการส่งใหม่กรุณาอัปโหลดใหม่)',
      )
      j.errors = j.errors || {}
      // Retry only the requested platform (or both FB+IG only if both are still unscheduled)
      const targets =
        (body.i === 0 || body.i === 3) &&
        j.ids.includes(0) &&
        j.ids.includes(3) &&
        j.statuses[0] !== 'scheduled_on_platform' &&
        j.statuses[3] !== 'scheduled_on_platform'
          ? [0, 3]
          : [body.i]
      if (typeof body.autoConfirm === 'boolean') j.autoConfirm = body.autoConfirm
      enqueueNativeScheduleTasks(j, targets)
      for (const t of targets) {
        j.statuses[t] = 'staging_schedule'
        delete j.errors[t]
      }
      saveStatuses(j)
    } else if (path === '/api/chrome-preview-all') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(
        j && existsSync(media(j.id)),
        'ไฟล์ MP4 ถูกลบไปแล้วหลังตั้งเวลาสำเร็จ',
      )
      j.errors = j.errors || {}
      const targetIds = Array.isArray(body.ids)
        ? body.ids.filter((i) => j.ids.includes(i))
        : j.ids.filter(
            (i) =>
              !['scheduled_on_platform', 'posted', 'accepted', 'cancelled'].includes(
                j.statuses[i],
              ),
          )
      valid(targetIds.length > 0, 'ไม่มีช่องทางที่ต้องส่งซ้ำ')
      enqueueNativeScheduleTasks(j, targetIds)
      for (const i of targetIds) {
        j.statuses[i] = 'staging_schedule'
        delete j.errors[i]
      }
      saveStatuses(j)
    } else if (path === '/api/mark-posted') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(j, 'ไม่พบรายการคิว')
      j.errors = j.errors || {}
      const targets =
        body.all === true
          ? j.ids.filter((p) => j.statuses[p] !== 'cancelled')
          : [body.i].filter((p) => j.ids.includes(p))
      valid(targets.length > 0, 'ไม่พบช่องทางที่เลือก')
      for (const t of targets) {
        j.statuses[t] = 'scheduled_on_platform'
        delete j.errors[t]
      }
      saveStatuses(j)
      finalizeJobIfAllScheduled(j.id)
    } else if (path === '/api/mark-failed') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(j && j.ids.includes(body.i), 'ไม่พบรายการคิว')
      j.errors = j.errors || {}
      j.statuses[body.i] = 'failed'
      j.errors[body.i] = String(
        body.reason || 'ผู้ใช้ระบุว่ายังตั้งเวลาช่องนี้ไม่สำเร็จ',
      ).slice(0, 240)
      saveStatuses(j)
    } else if (path === '/api/reschedule') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(j, 'ไม่พบรายการคิว')
      const newDate = String(body.date || '').trim()
      const newTime = String(body.time || '').trim()
      valid(/^\d{4}-\d{2}-\d{2}$/.test(newDate), 'รูปแบบวันที่ไม่ถูกต้อง')
      valid(
        /^(?:[01]\d|2[0-3]):(?:00|15|30|45)$/.test(newTime),
        'เลือกเวลา 24 ชม. เป็นช่วงละ 15 นาที (00, 15, 30, 45)',
      )
      const dueMs = Date.parse(`${newDate}T${newTime}:00+07:00`)
      valid(
        Number.isFinite(dueMs) && dueMs >= Date.now() + 25 * 60000,
        'ต้องตั้งเวลาล่วงหน้าอย่างน้อย 25 นาที (เวลา 24 ชม.)',
      )
      queue.update((rows) => {
        const target = rows.find((row) => row.id === j.id)
        if (target) {
          target.date = newDate
          target.time = newTime
          target.due = dueMs
        }
      })
      externalScheduled.update((rows) => {
        for (const r of rows) {
          if (String(r.id || '').startsWith('native:' + j.id + ':')) {
            r.date = newDate
            r.time = newTime
            r.due = dueMs
          }
        }
        rows.sort((a, b) => a.due - b.due)
      })
      if (body.republish && existsSync(media(j.id))) {
        const updated = allJobs().find((row) => row.id === j.id)
        const targets = updated.ids.filter(
          (p) => updated.statuses[p] !== 'cancelled',
        )
        if (targets.length) {
          updated.errors = updated.errors || {}
          enqueueNativeScheduleTasks(updated, targets)
          for (const t of targets) {
            updated.statuses[t] = 'staging_schedule'
            delete updated.errors[t]
          }
          saveStatuses(updated)
        }
      }
    } else if (path === '/api/sync') {
      valid(!demo && [0, 1, 2, 3].includes(body.i), 'ไม่สามารถซิงก์ได้')
      const data = await syncChannel(body.i)
      stats.update((rows) => {
        rows[body.i] = { ...data, updated: Date.now() }
      })
    } else if (path === '/api/reply') {
      const snap = snapshot()
      const c = snap.clips.find((clip) =>
        clip.comments.some((a) => a.id === body.id && a.canReply),
      )
      const targetComment = c?.comments.find((a) => a.id === body.id)
      valid(
        c &&
          targetComment &&
          typeof body.text === 'string' &&
          body.text.trim() &&
          body.text.length <= 1000,
        'ไม่พบสิทธิ์ตอบ หรือข้อความไม่ถูกต้อง',
      )
      answers.update((rows) => {
        valid(
          !rows.some((a) => a.id === body.id),
          'ส่งแล้วหรือรอตรวจสอบที่คลิปต้นทาง',
        )
        rows.push({
          id: body.id,
          text: body.text.trim(),
          at: Date.now(),
          sent: false,
        })
      })
      if (!demo && enabled()[c.i]) {
        await reply(c.i, body.id, body.text)
      } else if (c.url) {
        chromeTasks.update((rows) => {
          rows.push({
            id: crypto.randomUUID(),
            type: 'reply',
            i: c.i,
            url: c.url,
            author: targetComment.author || '',
            commentText: targetComment.text,
            replyText: body.text.trim(),
            status: 'pending',
            created: Date.now(),
          })
        })
        openInChromeProfile3(c.url)
      }
      answers.update((rows) => {
        const found = rows.find((a) => a.id === body.id)
        if (found) found.sent = true
      })
    } else if (path === '/api/delete-job') {
      const j = allJobs().find((row) => row.id === body.id)
      valid(j, 'ไม่พบรายการคิว')
      queue.update((rows) => {
        const idx = rows.findIndex((r) => r.id === body.id)
        if (idx >= 0) rows.splice(idx, 1)
      })
      rmSync(media(body.id), { force: true })
    } else if (path === '/api/cancel') {
      const j = allJobs().find((j) => j.id === body.id)
      valid(
        j &&
          j.ids.includes(body.i) &&
          [
            'queued',
            'manual',
            'chrome_ready',
            'previewed',
            'staging_schedule',
            'staged_on_platform',
            'failed',
          ].includes(j.statuses[body.i]),
        'ยกเลิกไม่ได้ โปรดตรวจสถานะอีกครั้ง',
      )
      j.statuses[body.i] = 'cancelled'
      saveStatuses(j)
      finalizeJobIfAllScheduled(j.id)
    } else return json({ error: 'ไม่พบรายการ' }, 404)
    json(snapshot())
  } catch (e) {
    if (!res.destroyed)
      json(
        {
          error: e.status
            ? e.message
            : 'ทำรายการไม่สำเร็จ ตรวจสอบสิทธิ์และสถานะในแพลตฟอร์มต้นทาง',
        },
        e.status || 502,
      )
  }
})

server.listen(port, '127.0.0.1', () => {
  recoverQueue()
  console.log('http://' + host)
  setInterval(tick, 5000)
  void tick()
})

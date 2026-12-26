import {
  facebook,
  defaultSources,
  channelUrl,
  inspectChannel,
  inspectClipPage,
  inspectScheduledPage,
  parseScheduleText,
  collect,
} from './scan.js'
import { clipUrl } from './views.js'

const store = chrome.storage.local
const delay = (ms) => new Promise((r) => setTimeout(r, ms))
const clock = () => new Date().toLocaleString('th-TH')
const alarm = 'wang.hourly'
const actionAlarm = 'wang.actions'
const STUDIO_API = 'http://127.0.0.1:4173'

async function report(text) {
  await store.set({ last: clock() + ' · ' + text })
}

async function scanClipComments(clips, i, maxClips = 6) {
  const targets = clips.slice(0, maxClips)
  if (!targets.length) return
  let tab
  try {
    tab = await chrome.tabs.create({ url: targets[0].url, active: false })
    for (let idx = 0; idx < targets.length; idx++) {
      const clip = targets[idx]
      if (idx > 0) await chrome.tabs.update(tab.id, { url: clip.url })
      for (let w = 0; w < 10; w++) {
        await delay(900)
        const cur = await chrome.tabs.get(tab.id).catch(() => null)
        if (!cur || cur.active) return
        if (cur.status === 'complete') break
      }
      await delay(1400)
      const cur = await chrome.tabs.get(tab.id).catch(() => null)
      if (!cur || cur.active) return
      const [{ result } = {}] = await chrome.scripting
        .executeScript({
          target: { tabId: tab.id },
          func: inspectClipPage,
          args: [i, []],
        })
        .catch(() => [{}])
      if (!result || result.blocked) continue
      if (
        result.title &&
        (!clip.title || /^(คลิป|WangLaaa|@wang\.laaa)/i.test(clip.title))
      ) {
        clip.title = result.title
      }
      if (Array.isArray(result.comments)) clip.comments = result.comments
      if (Number.isInteger(result.commentsTotal))
        clip.commentsTotal = result.commentsTotal
    }
  } finally {
    if (tab) {
      const cur = await chrome.tabs.get(tab.id).catch(() => null)
      if (cur && !cur.active && !cur.pinned)
        await chrome.tabs.remove(tab.id).catch(() => {})
    }
  }
}

async function scanPage(source, options = {}) {
  const tab = await chrome.tabs.create({ url: source.url, active: false })
  const links = new Map()
  const metrics = new Set()
  let channelName = null
  function snapshot() {
    return collect(source, [
      { name: channelName, clips: [...links.values()], metrics: [...metrics] },
    ])
  }
  let touched = false
  const onActive = (info) => {
    if (info.tabId === tab.id) touched = true
  }
  chrome.tabs.onActivated.addListener(onActive)
  async function inspect() {
    const current = await chrome.tabs.get(tab.id)
    if (touched || current.active || current.pinned)
      throw Error('หยุดอ่านเมื่อเลือกแท็บที่กำลังตรวจ')
    if (current.status !== 'complete') return
    if (new URL(current.url).origin !== new URL(source.url).origin)
      throw Error('ตรวจสอบการเข้าสู่ระบบ')
    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: inspectChannel,
      args: [source.i],
    })
    if (result.blocked) throw Error('ต้องเข้าสู่ระบบใน Chrome')
    if (result.name && !channelName) channelName = result.name
    for (const t of result.metrics || []) metrics.add(t)
    for (const clip of result.clips || []) {
      const ref = clipUrl(clip.url)
      if (ref?.i !== source.i) continue
      const previous = links.get(ref.url)
      if (!previous || clip.candidates.length) links.set(ref.url, clip)
    }
    return result
  }
  async function waitForPage() {
    for (let attempt = 0; attempt < 12; attempt++) {
      await delay(1250)
      const page = await inspect()
      if (page && (page.clips.length || page.metrics.length || page.reels))
        return page
    }
    return null
  }
  try {
    const initial = await waitForPage()
    if (options.followersOnly) {
      return { ...snapshot(), interrupted: touched }
    }
    if (source.i === 0 && !touched) {
      const u = new URL(initial?.reels || facebook + '&sk=reels_tab', facebook)
      if (
        u.origin === new URL(facebook).origin &&
        (/\/reels\/?$/.test(u.pathname) ||
          u.searchParams.get('sk') === 'reels_tab')
      ) {
        await chrome.tabs.update(tab.id, { url: u.href })
        await waitForPage()
      }
    }
    const scrollCurrentTab = async () => {
      let idle = 0,
        round = 0
      while (!touched && idle < 5) {
        const before = links.size
        const [{ result: position } = {}] = await chrome.scripting
          .executeScript({
            target: { tabId: tab.id },
            func: () => {
              const el = document.scrollingElement
              if (!el) return { moved: false, bottom: true }
              const top = el.scrollTop
              window.scrollBy(0, Math.max(400, innerHeight * 0.85))
              return {
                moved: el.scrollTop !== top,
                bottom: el.scrollTop + innerHeight >= el.scrollHeight - 3,
              }
            },
          })
          .catch(() => [{}])
        await delay(idle ? 2500 : 1450)
        if (touched) break
        await inspect()
        idle =
          links.size === before && (!position?.moved || position.bottom)
            ? idle + 1
            : 0
        if (++round % 6 === 0) {
          const partial = snapshot()
          await report(
            'พบ ' +
              links.size +
              ' คลิป · อ่านยอดได้ ' +
              partial.clips.length +
              ' คลิป',
          )
          try {
            await deliver({ ...partial, observed: Date.now(), scanning: true })
          } catch {}
        }
      }
    }
    await scrollCurrentTab()
    if (source.i === 2 && !touched && chrome.tabs.update) {
      const sibling = source.url.endsWith('/shorts')
        ? source.url.replace(/\/shorts$/, '/videos')
        : source.url.replace(/\/videos$/, '/shorts')
      if (sibling !== source.url) {
        await chrome.tabs.update(tab.id, { url: sibling })
        await waitForPage()
        await scrollCurrentTab()
      }
    }
    const finalSnap = { ...snapshot(), interrupted: touched }
    if (options.withComments && !touched && finalSnap.clips.length) {
      await scanClipComments(
        finalSnap.clips,
        source.i,
        options.maxCommentClips || 5,
      )
    }
    return finalSnap
  } finally {
    chrome.tabs.onActivated.removeListener(onActive)
    const current = await chrome.tabs.get(tab.id).catch(() => null)
    if (
      current &&
      !touched &&
      !current.active &&
      !current.pinned &&
      current.url?.startsWith(new URL(source.url).origin + '/')
    )
      await chrome.tabs.remove(tab.id).catch(() => {})
  }
}

async function deliver(data) {
  const total = data.clips.length
  for (let offset = 0; offset < Math.max(total, 1); offset += 50) {
    await sendBatch({
      ...data,
      clips: data.clips.slice(offset, offset + 50),
      total,
      scanning: !!data.scanning || offset + 50 < total,
    })
  }
}

async function sendBatch(data) {
  const res = await fetch(STUDIO_API + '/api/chrome-scan', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Wang-Scan': '1' },
    body: JSON.stringify(data),
    credentials: 'omit',
    redirect: 'error',
    signal: AbortSignal.timeout(8000),
  })
  if (!res.ok) throw Error('เปิด WANG Studio เวอร์ชันล่าสุด')
}

async function flush() {
  const { pending = {} } = await store.get('pending')
  for (const [key, item] of Object.entries(pending)) {
    await deliver(item)
    delete pending[key]
    await store.set({ pending })
  }
}

// Scheduled posts scanner across Meta Business Suite (FB + IG), TikTok Studio, and YouTube Studio
const scheduledSources = [
  {
    i: 0,
    label: 'Meta Business Suite (Facebook & Instagram Scheduled)',
    url: 'https://business.facebook.com/latest/posts/scheduled_posts',
  },
  {
    i: 1,
    label: 'TikTok Studio Scheduled',
    url: 'https://www.tiktok.com/tiktokstudio/content',
  },
  {
    i: 2,
    label: 'YouTube Studio Scheduled',
    url: 'https://studio.youtube.com/',
  },
]

let scanningScheduled = false
async function scanExternalSchedules() {
  if (scanningScheduled || !chrome.tabs?.query) return
  scanningScheduled = true
  const collected = []
  const checkedPlatforms = []
  try {
    await report('กำลังดึงคิวตั้งเวลาล่วงหน้าจากทั้ง 4 แพลตฟอร์ม…')
    for (const src of scheduledSources) {
      let tab = null
      let createdByUs = false
      try {
        const allTabs = await chrome.tabs.query({})
        const hostOrigin = new URL(src.url).origin
        const existing = allTabs.find(
          (t) =>
            !t.active && (t.url || '').startsWith(src.url.split('?')[0]),
        )
        if (existing) {
          tab = existing
        } else {
          tab = await chrome.tabs.create({ url: src.url, active: false })
          createdByUs = true
        }
        for (let w = 0; w < 16; w++) {
          await delay(800)
          const cur = await chrome.tabs.get(tab.id).catch(() => null)
          if (!cur || cur.status === 'complete') break
        }
        await delay(2600)
        const cur = await chrome.tabs.get(tab.id).catch(() => null)
        if (!cur || !(cur.url || '').startsWith(hostOrigin)) {
          checkedPlatforms.push({
            i: src.i,
            ok: false,
            reason: 'ต้องเข้าสู่ระบบ',
          })
          continue
        }
        if (src.i === 2 && !/\/videos/.test(cur.url)) {
          const [{ result: contentHref } = {}] = await chrome.scripting
            .executeScript({
              target: { tabId: tab.id },
              func: () => {
                const a = document.querySelector(
                  'a[href*="/videos/upload"], a#menu-paper-icon-item-1, a[href*="/videos"]',
                )
                return a?.href || null
              },
            })
            .catch(() => [{}])
          if (contentHref) {
            await chrome.tabs.update(tab.id, { url: contentHref })
            await delay(3000)
          }
        }
        const [{ result } = {}] = await chrome.scripting
          .executeScript({
            target: { tabId: tab.id },
            func: inspectScheduledPage,
            args: [src.i],
          })
          .catch(() => [{}])
        if (!result || result.blocked) {
          checkedPlatforms.push({
            i: src.i,
            ok: false,
            reason: 'ต้องเข้าสู่ระบบ',
          })
          continue
        }
        checkedPlatforms.push({ i: src.i, ok: true })
        const now = Date.now()
        for (const item of result.items || []) {
          const parsed = parseScheduleText(item.rawDate, now)
          if (!parsed) continue
          if (parsed.due < now - 12 * 3600 * 1000) continue
          collected.push({
            id: item.extId,
            i: item.i,
            title: item.title,
            date: parsed.date,
            time: parsed.time,
            due: parsed.due,
            url: item.url,
          })
        }
      } catch {
        checkedPlatforms.push({ i: src.i, ok: false, reason: 'อ่านไม่สำเร็จ' })
      } finally {
        if (tab && createdByUs) {
          const cur = await chrome.tabs.get(tab.id).catch(() => null)
          if (cur && !cur.active && !cur.pinned) {
            await chrome.tabs.remove(tab.id).catch(() => {})
          }
        }
      }
    }
    await fetch(STUDIO_API + '/api/chrome-scheduled', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Wang-Scan': '1' },
      body: JSON.stringify({
        observed: Date.now(),
        checked: checkedPlatforms,
        items: collected,
      }),
      credentials: 'omit',
      signal: AbortSignal.timeout(8000),
    })
    await report(
      'ซิงก์ปฏิทินตั้งเวลาแล้ว · พบโพสต์ล่วงหน้า ' +
        collected.length +
        ' รายการ',
    )
  } catch {
    await report('ซิงก์ปฏิทินตั้งเวลาไม่สำเร็จ กรุณาเปิด WANG Studio')
  } finally {
    scanningScheduled = false
  }
}

// Native Platform Scheduling (Meta Business Suite for FB+IG, TikTok Studio, YouTube Studio)
const uploadPages = [
  'https://business.facebook.com/latest/reels_composer',
  'https://www.tiktok.com/tiktokstudio/upload',
  'https://studio.youtube.com/',
  'https://business.facebook.com/latest/reels_composer',
]

async function waitForUploadTab(plat, initialTabId, fallbackUrl) {
  let tabId = initialTabId
  if (!tabId) {
    const existing = await chrome.tabs.query({})
    const hostMatchers = [
      (u) => u.includes('business.facebook.com/latest/reels_composer'),
      (u) =>
        u.includes('tiktok.com/tiktokstudio/upload') ||
        u.includes('tiktok.com/creator'),
      (u) => u.includes('studio.youtube.com'),
      (u) => u.includes('business.facebook.com/latest/reels_composer'),
    ]
    const staleTabs = existing.filter(
      (t) => !t.pinned && hostMatchers[plat]?.(t.url || t.pendingUrl || ''),
    )
    const created = await chrome.tabs.create({
      url: fallbackUrl,
      active: true,
    })
    tabId = created.id
    // Close previous upload tabs of the same platform so tabs never pile up and never trigger beforeunload "Leave site?" dialogs
    for (const old of staleTabs) {
      if (old.id !== tabId) {
        await chrome.tabs.remove(old.id).catch(() => {})
      }
    }
  }
  for (let w = 0; w < 25; w++) {
    const cur = await chrome.tabs.get(tabId).catch(() => null)
    if (!cur || cur.status === 'complete') break
    await delay(700)
  }
  await delay(3000)
  return tabId
}

// Updates floating WANG Studio status banner in top frame (frameId 0)
async function updateTopBanner(tabId, meta, stepText, tone = 'work') {
  await chrome.scripting
    .executeScript({
      target: { tabId, frameIds: [0] },
      world: 'MAIN',
      args: [meta, stepText, tone],
      func: (m, txt, stateTone) => {
        const targets = Array.isArray(m.targets) ? m.targets : [m.i]
        const label =
          m.i === 0 || m.i === 3
            ? [
                targets.includes(0) ? 'Facebook Reels' : '',
                targets.includes(3) ? 'Instagram Reels' : '',
              ]
                .filter(Boolean)
                .join(' + ') + ' (Meta Business Suite)'
            : m.i === 1
              ? 'TikTok Studio (9:16)'
              : 'YouTube Shorts (9:16)'
        let banner = document.getElementById('wang-stage-banner')
        if (!banner) {
          banner = document.createElement('div')
          banner.id = 'wang-stage-banner'
          banner.style.cssText =
            'position:fixed;bottom:18px;right:18px;z-index:2147483647;background:linear-gradient(145deg,#0f224a,#08132d);color:#fff;padding:15px 17px;border-radius:14px;box-shadow:0 10px 30px rgba(0,0,0,.45);font:13px/1.55 system-ui,sans-serif;max-width:390px;border:1.5px solid #4d82ff'
          banner.innerHTML =
            '<div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:4px">' +
            '<b style="color:#9ec5ff">WANG Studio · ตั้งเวลาบนแพลตฟอร์ม</b>' +
            '<span id="wang-mode-pill" style="padding:2px 8px;border-radius:99px;font-size:11px;font-weight:600"></span></div>' +
            '<div id="wang-target-line" style="font-size:12px;color:#dce7ff;margin-bottom:6px"></div>' +
            '<div id="wang-step" style="font-size:12.5px"></div>' +
            '<div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap">' +
            '<button id="wang-close" style="background:#1e315c;color:#c7d7f8;border:0;padding:5px 10px;border-radius:8px;cursor:pointer">ซ่อนป้ายนี้</button>' +
            '</div>'
          document.body.appendChild(banner)
          banner.querySelector('#wang-close').onclick = () => banner.remove()
        }
        const pill = document.getElementById('wang-mode-pill')
        const tLine = document.getElementById('wang-target-line')
        const stepEl = document.getElementById('wang-step')
        if (tLine) {
          tLine.innerHTML =
            label +
            '<br>กำหนดเวลา: <b>' +
            m.date +
            ' เวลา ' +
            m.time +
            ' น. (24 ชม.)</b>'
        }
        if (pill) {
          if (stateTone === 'ok') {
            pill.textContent = 'ตั้งเวลาสำเร็จ ✓'
            pill.style.background = '#0d5e3a'
            pill.style.color = '#8ef7c8'
            banner.style.borderColor = '#2fd08a'
          } else if (stateTone === 'stage') {
            pill.textContent = 'รอกดปุ่ม Schedule ยืนยัน'
            pill.style.background = '#4a3a10'
            pill.style.color = '#ffe08a'
            banner.style.borderColor = '#f5b841'
          } else if (stateTone === 'fail') {
            pill.textContent = 'ไม่สำเร็จ ✗'
            pill.style.background = '#6e1423'
            pill.style.color = '#ffb8c4'
            banner.style.borderColor = '#ff5c77'
          } else {
            pill.textContent = 'กำลังดำเนินการ…'
            pill.style.background = '#1b3a7a'
            pill.style.color = '#b8d4ff'
          }
        }
        if (stepEl) {
          stepEl.textContent = txt
          stepEl.style.color =
            stateTone === 'ok'
              ? '#8ef7c8'
              : stateTone === 'fail'
                ? '#ff9aa9'
                : '#ffdf8e'
        }
      },
    })
    .catch(() => {})
}

// Finds which frame (main page or embedded iframe, especially on TikTok Studio) holds the actual uploader UI
async function resolveUploadFrameId(tabId, plat) {
  for (let attempt = 0; attempt < 10; attempt++) {
    const frames = await chrome.scripting
      .executeScript({
        target: { tabId, allFrames: true },
        world: 'MAIN',
        args: [plat],
        func: (p) => {
          const hasLogin = /\/(login|checkpoint|challenge|signin)(\/|$)/i.test(
            location.pathname,
          )
          const fileInputs = document.querySelectorAll('input[type="file"]').length
          const hasTtSelect = !!document.querySelector(
            '[data-e2e="select_video_button"], [class*="upload-card"], [class*="upload-btn"]',
          )
          const bodyTxt = (document.body?.innerText || '').slice(0, 4000)
          const hasUploadWords =
            /เลือกวิดีโอ|select video|เพิ่มวิดีโอ|add video|สร้างคลิป reels|create reel/i.test(
              bodyTxt,
            )
          return {
            href: location.href,
            hasLogin,
            score:
              (fileInputs > 0 ? 10 : 0) +
              (hasTtSelect ? 8 : 0) +
              (hasUploadWords ? 4 : 0) +
              (p === 2 && location.hostname === 'studio.youtube.com' ? 6 : 0),
          }
        },
      })
      .catch(() => [])
    const best = frames
      .filter((f) => f && f.result)
      .sort((a, b) => (b.result.score || 0) - (a.result.score || 0))[0]
    if (best && ((best.result.score >= 10 || best.result.hasLogin) || (attempt >= 4 && best.result.score >= 4))) {
      return { frameId: best.frameId || 0, hasLogin: !!best.result.hasLogin }
    }
    await delay(1000)
  }
  return { frameId: 0, hasLogin: false }
}

// Streams MP4 bytes in safe 2.5 MB chunks into window.__wangVideoBytes in the target frame's MAIN world
async function streamVideoToFrame(tabId, frameId, buf, meta) {
  await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    world: 'MAIN',
    args: [buf.byteLength],
    func: (totalLen) => {
      window.__wangVideoBytes = new Uint8Array(totalLen)
      window.__wangVideoOffset = 0
    },
  })
  const chunkSize = 2560 * 1024 // 2.5 MB per IPC chunk
  const totalChunks = Math.max(1, Math.ceil(buf.byteLength / chunkSize))
  for (let idx = 0; idx < totalChunks; idx++) {
    const start = idx * chunkSize
    const slice = buf.subarray(start, Math.min(buf.byteLength, start + chunkSize))
    let binary = ''
    const step = 0x8000
    for (let k = 0; k < slice.length; k += step) {
      binary += String.fromCharCode(...slice.subarray(k, k + step))
    }
    const b64Chunk = btoa(binary)
    await chrome.scripting.executeScript({
      target: { tabId, frameIds: [frameId] },
      world: 'MAIN',
      args: [b64Chunk],
      func: (b64) => {
        const bin = atob(b64)
        const target = window.__wangVideoBytes
        let off = window.__wangVideoOffset || 0
        for (let i = 0; i < bin.length; i++) target[off + i] = bin.charCodeAt(i)
        window.__wangVideoOffset = off + bin.length
      },
    })
    if (totalChunks > 1) {
      const pct = Math.round(((idx + 1) / totalChunks) * 100)
      await updateTopBanner(
        tabId,
        meta,
        `กำลังส่งไฟล์วิดีโอ MP4 เข้าหน้าแพลตฟอร์ม (${pct}%)…`,
        'work',
      )
    }
  }
}

async function injectPublishHelper(tabId, platform, job, videoBytes) {
  if (!videoBytes || !videoBytes.byteLength) {
    await updateTopBanner(
      tabId,
      job,
      '✗ ไม่พบไฟล์วิดีโอ MP4 จากเซิร์ฟเวอร์ WANG Studio',
      'fail',
    )
    return {
      status: 'failed',
      error: 'ไม่พบไฟล์ MP4 ต้นฉบับในเครื่อง กรุณาเลือกไฟล์อัปโหลดใหม่',
    }
  }

  await updateTopBanner(
    tabId,
    job,
    'กำลังตรวจสอบหน้าอัปโหลดและการเข้าสู่ระบบ…',
    'work',
  )

  const { frameId, hasLogin } = await resolveUploadFrameId(tabId, platform)
  if (hasLogin) {
    const platName =
      platform === 1
        ? 'TikTok Studio'
        : platform === 2
          ? 'YouTube Studio'
          : 'Meta Business Suite'
    const errMsg = `ยังไม่ได้ล็อกอิน ${platName} ใน Chrome Profile 3`
    await updateTopBanner(tabId, job, '✗ ' + errMsg, 'fail')
    return { status: 'failed', error: errMsg }
  }

  try {
    await streamVideoToFrame(tabId, frameId, videoBytes, job)
  } catch {
    const errMsg = 'ส่งไฟล์ MP4 เข้าแท็บเบราว์เซอร์ไม่สำเร็จ'
    await updateTopBanner(tabId, job, '✗ ' + errMsg, 'fail')
    return { status: 'failed', error: errMsg }
  }

  await updateTopBanner(
    tabId,
    job,
    'กำลังแนบไฟล์ Reels 9:16 และกรอกวันเวลาตั้งโพสต์…',
    'work',
  )

  const [{ result } = {}] = await chrome.scripting.executeScript({
    target: { tabId, frameIds: [frameId] },
    world: 'MAIN',
    args: [platform, job],
    func: async (plat, meta) => {
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
      const visible = (el) =>
        !!el &&
        el.getClientRects().length > 0 &&
        getComputedStyle(el).visibility !== 'hidden'

      const setNativeInputValue = (el, val) => {
        if (!el) return false
        el.focus()
        const proto =
          el.tagName === 'TEXTAREA'
            ? HTMLTextAreaElement.prototype
            : HTMLInputElement.prototype
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set
        if (setter) setter.call(el, val)
        else el.value = val
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
        el.dispatchEvent(new Event('blur', { bubbles: true }))
        return true
      }

      const findClickable = (regex, root = document) => {
        const matches = [
          ...root.querySelectorAll(
            'button, div[role="button"], span[role="button"], a[role="button"], ytcp-button, tp-yt-paper-radio-button, label',
          ),
        ]
          .filter((b) => {
            if (!visible(b)) return false
            const txt = (b.innerText || b.getAttribute('aria-label') || '')
              .replace(/\s+/g, ' ')
              .trim()
            return txt.length > 0 && txt.length <= 90 && regex.test(txt)
          })
          .map((b) => {
            const txt = (b.innerText || b.getAttribute('aria-label') || '')
              .replace(/\s+/g, ' ')
              .trim()
            return { b, len: txt.length }
          })
          .sort((a, c) => a.len - c.len)
        return matches[0]?.b || null
      }

      // 3-layer file attach helper in MAIN world:
      // Round 0: Direct <input type="file"> assignment (preferring video inputs)
      // Round 1: Click platform's "Add video / Select video" button with click interception
      // Round 2: Synthetic Drag & Drop onto upload zone
      const attachFileEveryWay = async (file, triggerBtnRegex, round = 0) => {
        const dt = new DataTransfer()
        dt.items.add(file)

        const assignInput = (inp) => {
          try {
            inp.files = dt.files
          } catch {
            Object.defineProperty(inp, 'files', {
              value: dt.files,
              configurable: true,
            })
          }
          if (plat !== 1) {
            inp.dispatchEvent(new Event('input', { bubbles: true }))
          }
          inp.dispatchEvent(new Event('change', { bubbles: true }))
        }

        // Layer 1 (Round 0): Existing file input(s) in DOM (skip image-only inputs)
        const inputs = [...document.querySelectorAll('input[type="file"]')]
        const eligibleInputs = inputs.filter((i) => {
          const acc = (i.getAttribute('accept') || '').toLowerCase()
          if (!acc) return true
          if (/video|mp4|\*/.test(acc)) return true
          return !/image/.test(acc)
        })
        if (round === 0 && eligibleInputs.length) {
          for (const inp of eligibleInputs) assignInput(inp)
          return `dom-input(${eligibleInputs.length}/${inputs.length})`
        }

        // Layer 2 (Round 0 fallback or Round 1): Intercept dynamic/detached <input type="file">.click() when clicking trigger button
        if (round <= 1) {
          let intercepted = false
          const origInputClick = HTMLInputElement.prototype.click
          const origElClick = HTMLElement.prototype.click
          HTMLInputElement.prototype.click = function (...args) {
            if (this && this.type === 'file') {
              intercepted = true
              assignInput(this)
              return
            }
            return origInputClick.apply(this, args)
          }
          HTMLElement.prototype.click = function (...args) {
            if (this && this.tagName === 'INPUT' && this.type === 'file') {
              intercepted = true
              assignInput(this)
              return
            }
            return origElClick.apply(this, args)
          }
          try {
            const trigger =
              document.querySelector('[data-e2e="select_video_button"]') ||
              findClickable(triggerBtnRegex)
            if (trigger) {
              trigger.scrollIntoView?.({ block: 'center' })
              trigger.click()
              await sleep(750)
              if (!intercepted) {
                const subUpload = findClickable(
                  /อัปโหลดจาก(?:เดสก์ท็อป|คอมพิวเตอร์|อุปกรณ์)|upload from (?:desktop|computer|device)/i,
                )
                if (subUpload) {
                  subUpload.click()
                  await sleep(750)
                }
              }
            }
          } finally {
            HTMLInputElement.prototype.click = origInputClick
            HTMLElement.prototype.click = origElClick
          }
          if (intercepted) return 'intercepted-input'

          // Check again if clicking trigger mounted a video file input into DOM
          const afterInputs = [
            ...document.querySelectorAll('input[type="file"]'),
          ].filter((i) => !/^image\//i.test(i.getAttribute('accept') || ''))
          if (afterInputs.length) {
            for (const inp of afterInputs) assignInput(inp)
            return `mounted-input(${afterInputs.length})`
          }
        }

        // Layer 3: Synthetic Drag & Drop onto upload zone & main container
        const triggerZone =
          document.querySelector(
            '[data-e2e="select_video_button"], [class*="upload-card"], [class*="dropzone"]',
          ) || findClickable(triggerBtnRegex)
        const dropTargets = [
          triggerZone?.closest?.('div[role="region"], section, form, div'),
          triggerZone,
          document.querySelector('[role="main"]'),
        ].filter(Boolean)
        for (const dropTarget of dropTargets) {
          for (const evName of ['dragenter', 'dragover', 'drop']) {
            const ev = new DragEvent(evName, {
              bubbles: true,
              cancelable: true,
              dataTransfer: dt,
            })
            dropTarget.dispatchEvent(ev)
          }
        }
        return dropTargets.length
          ? `drag-drop(${inputs.map((i) => i.accept || '*').join('|') || 'none'})`
          : null
      }

      try {
        const bytes = window.__wangVideoBytes
        delete window.__wangVideoBytes
        delete window.__wangVideoOffset
        if (!bytes || !bytes.byteLength) {
          return { status: 'failed', error: 'ไม่พบข้อมูลไบต์ของวิดีโอในหน้าเว็บ' }
        }

        if (
          /\/(login|checkpoint|challenge|signin)(\/|$)/i.test(location.pathname)
        ) {
          return {
            status: 'failed',
            error: 'หน้าเว็บขอให้เข้าสู่ระบบใหม่ใน Chrome Profile 3',
          }
        }

        const targets = Array.isArray(meta.targets) ? meta.targets : [plat]
        const rawTitle = (meta.title || 'wang-reel').trim()
        const sharedCaption = (meta.caption || '').trim()
        const overrides = meta.captions || {}
        const getPlatCaption = (p) => {
          const custom =
            typeof overrides[p] === 'string' ? overrides[p].trim() : ''
          if (custom) return custom
          return [rawTitle, sharedCaption].filter(Boolean).join('\n').trim()
        }

        const file = new File([bytes], 'wang-reel-9x16.mp4', {
          type: 'video/mp4',
          lastModified: Date.now(),
        })

        const [yrStr, moStr, dayStr] = String(meta.date || '').split('-')
        const [hhStr, mmStr] = String(meta.time || '18:00').split(':')
        const yearNum = Number(yrStr),
          monthNum = Number(moStr),
          dayNum = Number(dayStr)
        const pad2 = (n) => String(n).padStart(2, '0')
        const dateDDMMYYYY = `${pad2(dayNum)}/${pad2(monthNum)}/${yearNum}`
        const dateMMDDYYYY = `${pad2(monthNum)}/${pad2(dayNum)}/${yearNum}`
        const thShortMonths = [
          '',
          'ม.ค.',
          'ก.พ.',
          'มี.ค.',
          'เม.ย.',
          'พ.ค.',
          'มิ.ย.',
          'ก.ค.',
          'ส.ค.',
          'ก.ย.',
          'ต.ค.',
          'พ.ย.',
          'ธ.ค.',
        ]
        const thFullMonths = [
          '',
          'มกราคม',
          'กุมภาพันธ์',
          'มีนาคม',
          'เมษายน',
          'พฤษภาคม',
          'มิถุนายน',
          'กรกฎาคม',
          'สิงหาคม',
          'กันยายน',
          'ตุลาคม',
          'พฤศจิกายน',
          'ธันวาคม',
        ]
        const dateThaiShort = `${dayNum} ${thShortMonths[monthNum] || moStr} ${yearNum + 543}`

        // =====================================================================
        // PLATFORM A: META BUSINESS SUITE REELS COMPOSER (Facebook + Instagram)
        // =====================================================================
        if (plat === 0 || plat === 3) {
          const primaryCaption = targets.includes(0)
            ? getPlatCaption(0)
            : getPlatCaption(3)
          try {
            await navigator.clipboard.writeText(primaryCaption)
          } catch {}

          // If Meta redirected to /latest/home or /latest/posts, click "สร้างคลิป Reels / Create Reel" first and wait for composer!
          if (!location.pathname.includes('reels_composer')) {
            const createReelBtn = findClickable(
              /สร้างคลิป\s*reels|สร้าง\s*reel|create\s*reel/i,
            )
            if (createReelBtn) {
              createReelBtn.click()
              for (let w = 0; w < 12; w++) {
                await sleep(800)
                if (
                  location.pathname.includes('reels_composer') ||
                  document.querySelector('input[type="file"]') ||
                  findClickable(/เพิ่มวิดีโอ|add\s*video|อัปโหลดวิดีโอ|upload\s*video/i)
                ) {
                  break
                }
              }
            }
          }

          // Try attaching video (up to 3 rounds across DOM input, click-intercept on "เพิ่มวิดีโอ / Add video", and Drag & Drop)
          const hasMetaVideoLoaded = () => {
            const bodyTxt = document.body?.innerText || ''
            return (
              document.querySelectorAll('video').length > 0 ||
              /-reel-9x16\.mp4/i.test(bodyTxt) ||
              /\b\d{1,3}\s*%/.test(bodyTxt) ||
              /กำลังอัปโหลด|uploading/i.test(bodyTxt) ||
              !!findClickable(/เปลี่ยนวิดีโอ|replace video|ตัดต่อ|crop/i)
            )
          }

          // Wait up to 8s for Meta's Reels Composer file input or "Add video" button to mount
          for (let waitMount = 0; waitMount < 8; waitMount++) {
            if (
              document.querySelector('input[type="file"]') ||
              findClickable(/เพิ่มวิดีโอ|add\s*video|อัปโหลดวิดีโอ|upload\s*video/i) ||
              hasMetaVideoLoaded()
            ) {
              break
            }
            await sleep(1000)
          }

          const attachLog = []
          for (let round = 0; round < 3 && !hasMetaVideoLoaded(); round++) {
            const how = await attachFileEveryWay(
              file,
              /เพิ่มวิดีโอ|add\s*video|อัปโหลดวิดีโอ|upload\s*video/i,
              round,
            )
            attachLog.push(`r${round}:${how || 'none'}`)
            for (let w = 0; w < 6; w++) {
              await sleep(1000)
              if (hasMetaVideoLoaded()) break
            }
          }

          if (!hasMetaVideoLoaded()) {
            const bodyTxtNow = document.body?.innerText || ''
            const metaErrMatch = bodyTxtNow.match(
              /(?:can(?:not|'t)\s+create\s+a?\s*reels?|ไม่สามารถสร้าง\s*reels?[^.\n]*)/i,
            )
            return {
              status: 'failed',
              error: metaErrMatch
                ? `Meta แจ้งเตือน: "${metaErrMatch[0]}" (ลองเปิดหน้า Reels Composer แล้วเลือกเพจ WangLaaa ใหม่)`
                : `แนบไฟล์ MP4 เข้า Meta Business Suite ไม่สำเร็จ [${attachLog.join(', ')}] (กรุณาเช็กว่าหน้าสร้าง Reels เปิดอยู่และเลือกเพจแล้ว)`,
            }
          }

          // Check and toggle destination accounts (Facebook vs Instagram) using immediate label/parent only
          const platformResults = {}
          const wantFb = targets.includes(0)
          const wantIg = targets.includes(3)
          let foundIgToggle = false
          const checkboxes = [
            ...document.querySelectorAll(
              'input[type="checkbox"], [role="checkbox"]',
            ),
          ].filter(visible)
          for (const cb of checkboxes) {
            const rowText = (
              cb.getAttribute('aria-label') ||
              cb.closest('label')?.innerText ||
              cb.parentElement?.innerText ||
              ''
            ).toLowerCase()
            const checked =
              cb.checked === true || cb.getAttribute('aria-checked') === 'true'
            if (/instagram/.test(rowText) && !/facebook/.test(rowText)) {
              foundIgToggle = true
              if (checked !== wantIg) {
                cb.click()
                await sleep(450)
              }
            } else if (
              /facebook|wanglaaa/.test(rowText) &&
              !/instagram/.test(rowText)
            ) {
              if (checked !== wantFb) {
                cb.click()
                await sleep(450)
              }
            }
          }
          // Check if page mentions Instagram account header even if rendered as pill/dropdown
          if (
            !foundIgToggle &&
            /instagram|@wang\.laaa/i.test(document.body?.innerText || '')
          ) {
            foundIgToggle = true
          }
          if (wantIg && !foundIgToggle) {
            platformResults[3] = {
              status: 'failed',
              error:
                'ไม่พบบัญชี Instagram ที่เชื่อมไว้ในหน้า Meta Business Suite Reels',
            }
          }

          // Fill Reel caption
          const editors = [
            ...document.querySelectorAll(
              '[role="textbox"][contenteditable="true"], [contenteditable="true"], textarea',
            ),
          ].filter(visible)
          if (editors[0]) {
            editors[0].focus()
            if (editors[0].tagName === 'TEXTAREA') {
              setNativeInputValue(editors[0], primaryCaption)
            } else {
              document.execCommand('selectAll', false)
              document.execCommand('insertText', false, primaryCaption)
            }
          }

          // Advance Steps ("ถัดไป / Next": Create -> Edit -> Share/Schedule), waiting up to 30s per step if video is uploading
          for (let step = 0; step < 3; step++) {
            const schedToggleNow = findClickable(
              /^(กำหนดเวลา|ตั้งเวลา|schedule)$/i,
            )
            if (schedToggleNow) break
            for (let w = 0; w < 30; w++) {
              const nextBtn = findClickable(/^(ถัดไป|next)$/i)
              if (
                nextBtn &&
                nextBtn.getAttribute('aria-disabled') !== 'true' &&
                !nextBtn.disabled
              ) {
                nextBtn.click()
                await sleep(1800)
                break
              }
              await sleep(1000)
            }
          }

          const schedOption = findClickable(/^(กำหนดเวลา|ตั้งเวลา|schedule)$/i)
          if (!schedOption) {
            return {
              status: 'failed',
              error:
                'แนบคลิปใน Meta แล้ว แต่ยังข้ามไปหน้าตั้งเวลา (Schedule) ไม่ได้ — คลิปอาจกำลังประมวลผลหรือมีความยาว/สัดส่วนเกินกำหนด',
              platformResults,
            }
          }
          schedOption.click()
          await sleep(1000)

          // Fill Date & Time inputs inside Meta Business Suite schedule panel
          // Helper to read numeric value of a Meta React Aria spinbutton
          const readSpinNum = (el) => {
            const ariaVal = el.getAttribute('aria-valuenow')
            if (ariaVal !== null && ariaVal !== '' && !Number.isNaN(Number(ariaVal))) {
              return Number(ariaVal)
            }
            const digits = String(el.value ?? el.innerText ?? '').replace(/\D/g, '')
            return digits ? Number(digits) : null
          }

          // Sets a Meta React Aria spinbutton (input or div[role="spinbutton"]) via digit keydowns + ArrowUp/ArrowDown verification loop!
          const setMetaSpinButton = async (el, targetNum, twoDigitsStr) => {
            el.focus()
            await sleep(80)
            // Step 1: Type each digit via KeyboardEvent (React Aria useSpinButton listens to digit keydowns)
            for (const ch of twoDigitsStr) {
              const kc = 48 + Number(ch)
              el.dispatchEvent(
                new KeyboardEvent('keydown', {
                  key: ch,
                  code: 'Digit' + ch,
                  keyCode: kc,
                  which: kc,
                  bubbles: true,
                  cancelable: true,
                }),
              )
              el.dispatchEvent(
                new InputEvent('beforeinput', {
                  inputType: 'insertText',
                  data: ch,
                  bubbles: true,
                  cancelable: true,
                }),
              )
              el.dispatchEvent(
                new KeyboardEvent('keyup', {
                  key: ch,
                  code: 'Digit' + ch,
                  keyCode: kc,
                  which: kc,
                  bubbles: true,
                }),
              )
              await sleep(75)
            }
            await sleep(120)

            // Step 2: Verify actual state; if React Aria didn't accept typed digits, step with ArrowUp / ArrowDown until exact match!
            for (let guard = 0; guard < 62; guard++) {
              const cur = readSpinNum(el)
              if (cur === targetNum) break
              if (cur === null) {
                setNativeInputValue(el, twoDigitsStr)
                break
              }
              const goUp = targetNum > cur
              const key = goUp ? 'ArrowUp' : 'ArrowDown'
              const kc = goUp ? 38 : 40
              el.focus()
              el.dispatchEvent(
                new KeyboardEvent('keydown', {
                  key,
                  code: key,
                  keyCode: kc,
                  which: kc,
                  bubbles: true,
                  cancelable: true,
                }),
              )
              el.dispatchEvent(
                new KeyboardEvent('keyup', {
                  key,
                  code: key,
                  keyCode: kc,
                  which: kc,
                  bubbles: true,
                }),
              )
              await sleep(45)
            }
            return readSpinNum(el) === targetNum
          }

          // 1) Set ALL Date inputs in Meta Business Suite schedule panel (handles both FB row and IG row!)
          const textInputs = [
            ...document.querySelectorAll(
              'input:not([type="hidden"]):not([type="file"]):not([type="checkbox"]):not([type="radio"])',
            ),
          ].filter(visible)
          const dateInputs = textInputs.filter((inp) => {
            if (inp.getAttribute('role') === 'spinbutton') return false
            const hint = (
              (inp.getAttribute('aria-label') || '') +
              ' ' +
              (inp.getAttribute('placeholder') || '') +
              ' ' +
              (inp.value || '')
            ).toLowerCase()
            return /วันที่|date|\d{1,2}\/\d{1,2}\/\d{2,4}|\d{1,2}\s+(?:ม\.ค\.|ก\.พ\.|มี\.ค\.|เม\.ย\.|พ\.ค\.|มิ\.ย\.|ก\.ค\.|ส\.ค\.|ก\.ย\.|ต\.ค\.|พ\.ย\.|ธ\.ค\.|มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม|jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)/i.test(
              hint,
            )
          })

          for (const inp of dateInputs) {
            const curSample = (inp.value || '').trim()
            const useBuddhist = /25\d{2}/.test(curSample)
            const targetYear = useBuddhist ? yearNum + 543 : yearNum
            const usesFullThaiMonth =
              /(?:มกราคม|กุมภาพันธ์|มีนาคม|เมษายน|พฤษภาคม|มิถุนายน|กรกฎาคม|สิงหาคม|กันยายน|ตุลาคม|พฤศจิกายน|ธันวาคม)/.test(
                curSample,
              )
            const dateThaiAuto = usesFullThaiMonth
              ? `${dayNum} ${thFullMonths[monthNum] || moStr} ${targetYear}`
              : `${dayNum} ${thShortMonths[monthNum] || moStr} ${targetYear}`
            const formattedDate = /[ก-๙]/.test(curSample)
              ? dateThaiAuto
              : /^\d{2}\/\d{2}\/\d{4}$/.test(curSample) &&
                  navigator.language.startsWith('en')
                ? dateMMDDYYYY
                : dateDDMMYYYY
            inp.scrollIntoView?.({ block: 'center' })
            inp.click()
            await sleep(450)
            // Select matching in-month day cell from Meta's calendar popover if it opened
            const gridCells = [
              ...document.querySelectorAll(
                '[role="gridcell"] [role="button"], [role="gridcell"] div, [role="dialog"] [role="button"]',
              ),
            ].filter(
              (cell) =>
                visible(cell) &&
                cell.children.length === 0 &&
                (cell.innerText || '').trim() === String(dayNum) &&
                cell.getAttribute('aria-disabled') !== 'true' &&
                Number(getComputedStyle(cell).opacity || 1) >= 0.7,
            )
            if (gridCells.length) {
              gridCells[gridCells.length - 1].click()
              await sleep(450)
            }
            // If input still doesn't include target dayNum, type formatted date explicitly (e.g. "27 ธันวาคม 2026")
            if (!new RegExp(`(?:^|\\D)0?${dayNum}(?:\\D|$)`).test(inp.value || '')) {
              inp.focus()
              document.execCommand('selectAll', false)
              document.execCommand('insertText', false, formattedDate)
              setNativeInputValue(inp, formattedDate)
              inp.dispatchEvent(
                new KeyboardEvent('keydown', {
                  key: 'Enter',
                  code: 'Enter',
                  keyCode: 13,
                  bubbles: true,
                }),
              )
              await sleep(450)
            }
          }
          const dateVerifiedOk =
            dateInputs.length === 0 ||
            dateInputs.every((inp) =>
              new RegExp(`(?:^|\\D)0?${dayNum}(?:\\D|$)`).test(inp.value || ''),
            )
          if (!dateVerifiedOk) {
            return {
              status: 'failed',
              error: `วันที่บนหน้า Meta Business Suite ยังไม่ตรงกับวันที่ ${dayNum} (หน้าเว็บแสดง ${dateInputs.map((d) => d.value).join(' / ')}) — ระบบจึงหยุดไม่กดยืนยัน`,
              platformResults,
            }
          }

          // 2) Set ALL Time SpinButtons in Meta Business Suite (handles 1 row for FB-only OR 2 rows for FB + IG!)
          const allSpins = [
            ...document.querySelectorAll(
              '[role="spinbutton"], input[aria-label*="ชั่วโมง" i], input[aria-label*="hour" i], input[aria-label*="นาที" i], input[aria-label*="minute" i]',
            ),
          ].filter(visible)

          const classifySpin = (el, idx) => {
            const lbl = (
              (el.getAttribute('aria-label') || '') +
              ' ' +
              (el.getAttribute('placeholder') || '')
            ).toLowerCase()
            const valTxt = (
              (el.getAttribute('aria-valuetext') || '') +
              ' ' +
              (el.value || el.innerText || '')
            ).trim()
            const maxAttr = Number(el.getAttribute('aria-valuemax'))
            if (
              /am\/pm|meridiem|ช่วงเวลา/i.test(lbl) ||
              /^(am|pm|ก่อนเที่ยง|หลังเที่ยง)$/i.test(valTxt)
            ) {
              return 'ampm'
            }
            if (/ชั่วโมง|hour/i.test(lbl) || maxAttr === 23 || maxAttr === 12) {
              return maxAttr === 12 ? 'hour12' : 'hour24'
            }
            if (/นาที|minute/i.test(lbl) || maxAttr === 59) {
              return 'minute'
            }
            return idx % 2 === 0 ? 'hour24' : 'minute'
          }

          const h24 = Number(hhStr)
          const m24 = Number(mmStr)
          const hasAnyAmPm = allSpins.some(
            (el, idx) => classifySpin(el, idx) === 'ampm',
          )
          let timeVerifiedOk = false

          if (allSpins.length >= 2) {
            let allMatched = true
            for (let sIdx = 0; sIdx < allSpins.length; sIdx++) {
              const sp = allSpins[sIdx]
              const kind = classifySpin(sp, sIdx)
              if (kind === 'hour12' || (kind === 'hour24' && hasAnyAmPm)) {
                const h12 = h24 % 12 === 0 ? 12 : h24 % 12
                const ok = await setMetaSpinButton(sp, h12, pad2(h12))
                if (!ok) allMatched = false
              } else if (kind === 'hour24') {
                const ok = await setMetaSpinButton(sp, h24, hhStr)
                if (!ok) allMatched = false
              } else if (kind === 'minute') {
                const ok = await setMetaSpinButton(sp, m24, mmStr)
                if (!ok) allMatched = false
              } else if (kind === 'ampm') {
                const wantPm = h24 >= 12
                for (let tries = 0; tries < 4; tries++) {
                  sp.focus()
                  const curTxt = (
                    (sp.getAttribute('aria-valuetext') || '') +
                    ' ' +
                    (sp.value || sp.innerText || '')
                  ).toLowerCase()
                  const isCurPm = /pm|หลังเที่ยง/.test(curTxt)
                  if (isCurPm === wantPm) break
                  const key = wantPm ? 'ArrowDown' : 'ArrowUp'
                  sp.dispatchEvent(
                    new KeyboardEvent('keydown', {
                      key,
                      code: key,
                      keyCode: wantPm ? 40 : 38,
                      bubbles: true,
                    }),
                  )
                  await sleep(140)
                }
              }
            }
            document.body.click()
            await sleep(400)
            // Re-read every hour & minute spinbutton AFTER blur to guarantee React didn't revert to 01:30!
            timeVerifiedOk =
              allMatched &&
              allSpins.every((sp, sIdx) => {
                const kind = classifySpin(sp, sIdx)
                const cur = readSpinNum(sp)
                if (kind === 'hour12' || (kind === 'hour24' && hasAnyAmPm)) {
                  return cur === (h24 % 12 === 0 ? 12 : h24 % 12)
                }
                if (kind === 'hour24') return cur === h24
                if (kind === 'minute') return cur === m24
                return true
              })
          } else {
            const timeInp = textInputs.find((inp) =>
              /เวลา|time|\d{1,2}:\d{2}/i.test(
                (inp.getAttribute('aria-label') || '') +
                  ' ' +
                  (inp.value || ''),
              ),
            )
            if (timeInp) {
              timeInp.click()
              await sleep(400)
              const optMatch = [
                ...document.querySelectorAll(
                  '[role="option"], [role="menuitem"], li',
                ),
              ].find(
                (o) =>
                  visible(o) && (o.innerText || '').trim() === `${hhStr}:${mmStr}`,
              )
              if (optMatch) {
                optMatch.click()
                await sleep(300)
              } else {
                setNativeInputValue(timeInp, `${hhStr}:${mmStr}`)
                timeInp.dispatchEvent(
                  new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
                )
                await sleep(300)
              }
              timeVerifiedOk = (timeInp.value || '').includes(`${hhStr}:${mmStr}`)
            }
          }

          if (!timeVerifiedOk) {
            const shownVals = allSpins
              .map((sp) => (sp.value || sp.innerText || sp.getAttribute('aria-valuenow') || '').trim())
              .join(':')
            return {
              status: 'failed',
              error: `เวลาบนหน้า Meta Business Suite ยังไม่ตรงกับ ${hhStr}:${mmStr} น. (หน้าเว็บแสดง ${shownVals || 'ค่าเดิม'}) — ระบบจึงหยุดไม่กดยืนยันเพื่อป้องกันตั้งเวลาผิด`,
              platformResults,
            }
          }

          if (meta.autoConfirm) {
            let clickedSubmit = false
            for (let wait = 0; wait < 35; wait++) {
              await sleep(1500)
              const finalSchedBtns = [
                ...document.querySelectorAll('div[role="button"], button'),
              ].filter(
                (b) =>
                  visible(b) &&
                  /^(กำหนดเวลา|กำหนดเวลาเผยแพร่|schedule)$/i.test(
                    (b.innerText || '').trim(),
                  ) &&
                  b.getAttribute('aria-disabled') !== 'true' &&
                  !b.disabled,
              )
              // Must have more than just the mode toggle tab, or pick the primary footer submit button
              const submitBtn =
                finalSchedBtns.length >= 2
                  ? finalSchedBtns[finalSchedBtns.length - 1]
                  : null
              if (submitBtn) {
                submitBtn.click()
                clickedSubmit = true
                await sleep(3500)
                break
              }
            }
            if (!clickedSubmit) {
              return {
                status: 'failed',
                error:
                  'กรอกข้อมูลใน Meta Business Suite แล้ว แต่ปุ่ม “กำหนดเวลา” ยังกดไม่ได้ (รอตรวจอัปโหลดคลิป 100% บนแท็บ Meta)',
                platformResults,
              }
            }
            for (const t of targets) {
              if (!platformResults[t]) {
                platformResults[t] = { status: 'scheduled_on_platform' }
              }
            }
            return {
              status: Object.values(platformResults).every(
                (x) => x.status === 'scheduled_on_platform',
              )
                ? 'scheduled_on_platform'
                : 'staged_on_platform',
              platformResults,
            }
          }

          for (const t of targets) {
            if (!platformResults[t]) {
              platformResults[t] = { status: 'staged_on_platform' }
            }
          }
          return { status: 'staged_on_platform', platformResults }
        }

        // =====================================================================
        // PLATFORM B: TIKTOK STUDIO UPLOAD + NATIVE SCHEDULE
        // =====================================================================
        if (plat === 1) {
          const primaryCaption = getPlatCaption(1)
          try {
            await navigator.clipboard.writeText(primaryCaption)
          } catch {}

          const fireRealClick = (el) => {
            if (!el) return
            el.scrollIntoView?.({ block: 'center', inline: 'nearest' })
            for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
              el.dispatchEvent(
                new MouseEvent(type, {
                  bubbles: true,
                  cancelable: true,
                  view: window,
                }),
              )
            }
          }

          const hasTikTokErrorScreen = () => {
            const txt = document.body?.innerText || ''
            return /something went wrong|please try again/i.test(txt)
          }

          // Before upload, TikTok Studio only shows the select-video card (no Draft.js caption editor & no post_video_button)
          const hasTikTokVideoLoaded = () => {
            if (hasTikTokErrorScreen()) return false
            const hasDraftEditor =
              [
                ...document.querySelectorAll(
                  '.public-DraftEditor-content[contenteditable="true"], [data-e2e*="caption"] [contenteditable="true"]',
                ),
              ].filter(visible).length > 0
            const hasPostBtn = !!visible(
              document.querySelector('button[data-e2e="post_video_button"]'),
            )
            const hasFileName = /-reel-9x16\.mp4/i.test(
              document.body?.innerText || '',
            )
            const stillOnSelectScreen =
              !!visible(
                document.querySelector('[data-e2e="select_video_button"]'),
              ) && !hasPostBtn
            if (stillOnSelectScreen && !hasDraftEditor && !hasFileName) {
              return false
            }
            return hasDraftEditor || hasPostBtn || hasFileName
          }

          for (let round = 0; round < 3 && !hasTikTokVideoLoaded(); round++) {
            if (hasTikTokErrorScreen()) {
              const retryBtn = findClickable(/^(retry|ลองอีกครั้ง)$/i)
              if (retryBtn) {
                fireRealClick(retryBtn)
                await sleep(2500)
              }
            }
            await attachFileEveryWay(
              file,
              /เลือกวิดีโอ|select\s*video|เลือกไฟล์|select\s*file|อัปโหลด/i,
              round,
            )
            for (let w = 0; w < 6; w++) {
              await sleep(1000)
              if (hasTikTokErrorScreen() || hasTikTokVideoLoaded()) break
            }
          }

          if (hasTikTokErrorScreen()) {
            return {
              status: 'failed',
              error:
                'หน้า TikTok Studio แสดงข้อความ "Something went wrong" หลังแนบไฟล์ (ลองรีเฟรชแท็บ TikTok Studio หรือกด Retry แล้วส่งใหม่อีกครั้ง)',
            }
          }

          if (!hasTikTokVideoLoaded()) {
            return {
              status: 'failed',
              error:
                'แนบไฟล์ MP4 เข้า TikTok Studio ไม่สำเร็จ (กรุณาเช็กแท็บ TikTok Studio ว่าเข้าสู่ระบบแล้วและไม่ได้ติดหน้าต่างยืนยันตัวตน)',
            }
          }

          // Wait up to 12s for caption editor to mount after file selection
          let captionEditor = null
          for (let w = 0; w < 15; w++) {
            if (hasTikTokErrorScreen()) break
            captionEditor = [
              ...document.querySelectorAll(
                '.public-DraftEditor-content[contenteditable="true"], [contenteditable="true"]',
              ),
            ].find(visible)
            if (captionEditor) break
            await sleep(800)
          }
          if (hasTikTokErrorScreen()) {
            return {
              status: 'failed',
              error:
                'หน้า TikTok Studio แสดงข้อความ "Something went wrong" ระหว่างโหลดตัวแก้ไขคลิป',
            }
          }
          if (captionEditor && primaryCaption) {
            await sleep(1200)
            try {
              captionEditor.focus()
              await sleep(150)
              document.execCommand('selectAll', false)
              await sleep(180)
              const pasteData = new DataTransfer()
              pasteData.setData('text/plain', primaryCaption)
              captionEditor.dispatchEvent(
                new ClipboardEvent('paste', {
                  bubbles: true,
                  cancelable: true,
                  clipboardData: pasteData,
                }),
              )
            } catch {}
            await sleep(600)
            if (hasTikTokErrorScreen()) {
              return {
                status: 'failed',
                error:
                  'หน้า TikTok Studio เกิดข้อผิดพลาด "Something went wrong" หลังใส่แคปชัน',
              }
            }
          }

          // Helper: scroll all scrollable panels downward so "เวลาที่จะโพสต์ / When to post" mounts into view
          const scrollFormDown = () => {
            window.scrollBy(0, 500)
            for (const box of document.querySelectorAll('div, main, section, form')) {
              if (box.scrollHeight > box.clientHeight + 80) {
                const st = getComputedStyle(box)
                if (/(auto|scroll)/.test(st.overflowY)) {
                  box.scrollTop = Math.min(box.scrollHeight, box.scrollTop + 450)
                }
              }
            }
          }

          // Helper: check if TikTok's date/time schedule pickers are now visible on screen
          const findTikTokDateAndTimeBoxes = () => {
            const candidates = [
              ...document.querySelectorAll(
                'input[readonly], input[type="text"], div[role="combobox"], div[class*="TUXTextInput"], div[class*="picker"] div, button, span',
              ),
            ].filter(visible)
            const getText = (el) =>
              (el.tagName === 'INPUT' ? el.value : el.innerText || '').trim()
            const dateEl = candidates.find((el) =>
              /^(20\d{2}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]20\d{2})$/.test(
                getText(el),
              ),
            )
            const timeEl = candidates.find((el) =>
              /^([01]?\d|2[0-3]):[0-5]\d$/.test(getText(el)),
            )
            return { dateEl, timeEl }
          }

          const isTikTokScheduleModeActive = () => {
            const { dateEl, timeEl } = findTikTokDateAndTimeBoxes()
            if (dateEl || timeEl) return true
            const postBtn = document.querySelector(
              'button[data-e2e="post_video_button"]',
            )
            if (
              postBtn &&
              /ตั้งเวลา|กำหนดเวลา|schedule/i.test((postBtn.innerText || '').trim())
            ) {
              return true
            }
            return false
          }

          // Try activating TikTok's Schedule mode across all TikTok Studio DOM layouts (up to 15 seconds)
          const tryActivateTikTokSchedule = async () => {
            if (isTikTokScheduleModeActive()) return true

            // Strategy 1: Hidden or visible <input type="radio"> (TikTok TUX hides native radio with opacity:0!)
            const allRadioInputs = [
              ...document.querySelectorAll('input[type="radio"]'),
            ]
            for (const inp of allRadioInputs) {
              const val = (inp.value || '').toLowerCase()
              const wrap =
                inp.closest('label') ||
                inp.parentElement?.parentElement ||
                inp.parentElement
              const labelTxt = (wrap?.innerText || '')
                .replace(/\s+/g, ' ')
                .trim()
              if (
                val.includes('sched') ||
                /^(ตั้งเวลา|กำหนดเวลา|ตั้งเวลาโพสต์|กำหนดเวลาโพสต์|โพสต์ตามกำหนด|ตั้งเวลาวิดีโอ|กำหนดเวลาวิดีโอ|schedule(\s+video)?)$/i.test(
                  labelTxt,
                )
              ) {
                fireRealClick(wrap || inp)
                inp.click()
                await sleep(700)
                if (isTikTokScheduleModeActive()) return true
              }
            }

            // Strategy 2: "เวลาที่จะโพสต์ / When to post" section -> pick the 2nd radio option in that section!
            const headings = [
              ...document.querySelectorAll('div, span, p, label, h3, h4'),
            ].filter(visible)
            const whenHeading = headings.find((el) =>
              /^(เวลาที่จะโพสต์|when\s+to\s+post|ตั้งเวลาวิดีโอ|กำหนดเวลาวิดีโอ|schedule\s+video)$/i.test(
                (el.innerText || '').replace(/\s+/g, ' ').trim(),
              ),
            )
            if (whenHeading) {
              let container = whenHeading.parentElement
              for (let up = 0; up < 4 && container; up++) {
                // Check if there is a switch toggle in this row
                const sw = container.querySelector(
                  '[role="switch"], input[type="checkbox"]',
                )
                if (sw) {
                  const isChecked =
                    sw.checked === true ||
                    sw.getAttribute('aria-checked') === 'true'
                  if (!isChecked) {
                    fireRealClick(sw)
                    sw.click()
                    await sleep(700)
                  }
                  if (isTikTokScheduleModeActive()) return true
                }
                // Check if there are 2+ radio options ("ตอนนี้ / Now" and "ตั้งเวลา / Schedule")
                const radioGroup = [
                  ...container.querySelectorAll(
                    'input[type="radio"], [role="radio"], label',
                  ),
                ]
                if (radioGroup.length >= 2) {
                  const secondOption =
                    radioGroup.find((r) =>
                      /ตั้งเวลา|กำหนดเวลา|schedule/i.test(
                        (
                          r.innerText ||
                          r.closest('label, div')?.innerText ||
                          r.value ||
                          ''
                        ).trim(),
                      ),
                    ) || radioGroup[1]
                  const clickTarget =
                    secondOption.closest?.('label') || secondOption
                  fireRealClick(clickTarget)
                  secondOption.click?.()
                  await sleep(700)
                  if (isTikTokScheduleModeActive()) return true
                }
                container = container.parentElement
              }
            }

            // Strategy 3: Any compact visible element (div, p, span, label, [role="radio"]) matching Schedule text (excluding footer submit button)
            const nodes = [
              ...document.querySelectorAll(
                '[role="radio"], label, div, span, p',
              ),
            ].filter(visible)
            for (const el of nodes) {
              if (el.closest('button[data-e2e="post_video_button"]')) continue
              if (el.children.length > 4) continue
              const txt = (el.innerText || '').replace(/\s+/g, ' ').trim()
              if (
                txt.length > 0 &&
                txt.length <= 36 &&
                /^(ตั้งเวลา|กำหนดเวลา|ตั้งเวลาโพสต์|กำหนดเวลาโพสต์|โพสต์ตามกำหนดเวลา|ตั้งเวลาวิดีโอ|กำหนดเวลาวิดีโอ|schedule(\s+video)?)$/i.test(
                  txt,
                )
              ) {
                // Check for sibling switch first
                const row = el.parentElement?.parentElement || el.parentElement
                const sw = row?.querySelector?.(
                  '[role="switch"], input[type="checkbox"]',
                )
                if (sw) {
                  if (
                    sw.checked !== true &&
                    sw.getAttribute('aria-checked') !== 'true'
                  ) {
                    fireRealClick(sw)
                    sw.click()
                  }
                } else {
                  fireRealClick(el.closest('label') || el)
                }
                await sleep(700)
                if (isTikTokScheduleModeActive()) return true
              }
            }
            return isTikTokScheduleModeActive()
          }

          let activated = false
          for (let attempt = 0; attempt < 12; attempt++) {
            scrollFormDown()
            await sleep(750)
            if (await tryActivateTikTokSchedule()) {
              activated = true
              break
            }
          }

          if (!activated) {
            // Collect visible short form labels near the bottom to show exact diagnostic if still missing
            const seenLabels = [
              ...new Set(
                [...document.querySelectorAll('label, [role="radio"], span, p, div')]
                  .filter(visible)
                  .map((e) => (e.innerText || '').replace(/\s+/g, ' ').trim())
                  .filter(
                    (s) =>
                      s.length >= 2 &&
                      s.length <= 28 &&
                      /โพสต์|เวลา|ตอนนี้|ตั้ง|กำหนด|post|when|now|sched/i.test(s),
                  ),
              ),
            ].slice(0, 8)
            return {
              status: 'failed',
              error:
                'แนบคลิปเข้า TikTok Studio แล้ว แต่เปิดโหมดตั้งเวลาไม่สำเร็จ' +
                (seenLabels.length
                  ? ' (ข้อความที่พบบนหน้า: ' + seenLabels.join(' / ') + ')'
                  : ' (ไม่พบส่วน “เวลาที่จะโพสต์” บนหน้า TikTok)'),
            }
          }

          await sleep(800)
          // Select Date & Time (HH:MM in 24h) on TikTok Studio picker with strict verification
          const getElVal = (el) =>
            (el?.tagName === 'INPUT' ? el.value : el?.innerText || '').trim()

          const { dateEl: dateBox } = findTikTokDateAndTimeBoxes()
          if (dateBox) {
            const dateTrigger =
              dateBox.closest?.('[role="combobox"], button, [class*="TUXTextInput"]') ||
              dateBox
            fireRealClick(dateTrigger)
            dateTrigger.click?.()
            await sleep(700)
            const curVal = getElVal(dateBox)
            if (
              curVal &&
              /^\d{4}-\d{2}/.test(curVal) &&
              curVal.slice(0, 7) !== `${yrStr}-${moStr}`
            ) {
              const nextArrows = [
                ...document.querySelectorAll(
                  '[class*="arrow"], [class*="month"] svg, [class*="calendar"] button, [class*="header"] span',
                ),
              ].filter(visible)
              const rightArrow = nextArrows[nextArrows.length - 1]
              fireRealClick(rightArrow)
              await sleep(500)
            }
            const dayCells = [
              ...document.querySelectorAll(
                '[class*="day-span"], [class*="day"], [class*="calendar"] span, [class*="calendar"] div, td, button',
              ),
            ].filter(
              (el) =>
                visible(el) &&
                el.children.length === 0 &&
                el.innerText.trim() === String(dayNum) &&
                !/disabled|invalid|past|other-month|outside|prev|next/i.test(
                  (el.className || '') +
                    ' ' +
                    (el.parentElement?.className || '') +
                    ' ' +
                    (el.getAttribute('aria-disabled') || ''),
                ) &&
                Number(getComputedStyle(el).opacity || 1) >= 0.7,
            )
            if (dayCells.length) {
              const targetCell = dayCells[dayCells.length - 1]
              targetCell.scrollIntoView?.({ block: 'center' })
              fireRealClick(targetCell)
              targetCell.click?.()
              await sleep(600)
            }
          }

          const { timeEl: timeBox } = findTikTokDateAndTimeBoxes()
          if (timeBox) {
            const timeTrigger =
              timeBox.closest?.('[role="combobox"], button, [class*="TUXTextInput"]') ||
              timeBox
            fireRealClick(timeTrigger)
            timeTrigger.click?.()
            await sleep(700)
            // Find two-digit options via bounding rect (left column = hour 00..23, right column = minute 00..59)
            const twoDigitEls = [
              ...document.querySelectorAll('li, div, span, [role="option"]'),
            ].filter(
              (el) =>
                visible(el) &&
                el.children.length === 0 &&
                /^\d{2}$/.test((el.innerText || '').trim()),
            )
            const hCandidates = twoDigitEls.filter(
              (el) => el.innerText.trim() === hhStr,
            )
            const mCandidates = twoDigitEls.filter(
              (el) => el.innerText.trim() === mmStr,
            )
            // Hour option is the leftmost matching element in the time popover; Minute is rightmost
            const hPick = hCandidates.sort(
              (a, b) =>
                a.getBoundingClientRect().left - b.getBoundingClientRect().left,
            )[0]
            if (hPick) {
              hPick.scrollIntoView?.({ block: 'center' })
              await sleep(150)
              fireRealClick(hPick)
              hPick.click?.()
              await sleep(400)
            }
            const mPick = mCandidates.sort(
              (a, b) =>
                b.getBoundingClientRect().left - a.getBoundingClientRect().left,
            )[0]
            if (mPick) {
              mPick.scrollIntoView?.({ block: 'center' })
              await sleep(150)
              fireRealClick(mPick)
              mPick.click?.()
              await sleep(400)
            }
            document.body.click()
            await sleep(500)
          }

          // Verify TikTok date & time actually updated before clicking Schedule!
          const verifiedBoxes = findTikTokDateAndTimeBoxes()
          const shownDate = getElVal(verifiedBoxes.dateEl)
          const shownTime = getElVal(verifiedBoxes.timeEl)
          const dateMatched =
            !shownDate ||
            shownDate.includes(`${yrStr}-${moStr}-${dayStr}`) ||
            new RegExp(`\\b0?${dayNum}\\b`).test(shownDate)
          const timeMatched = !shownTime || shownTime === `${hhStr}:${mmStr}`
          if (!dateMatched || !timeMatched) {
            return {
              status: 'staged_on_platform',
              error: `TikTok ตั้งวัน/เวลาไม่ตรง (หน้าเว็บแสดง ${shownDate || '?'} ${shownTime || '?'} แทน ${meta.date} ${meta.time}) — หยุดรอให้คุณตรวจสอบก่อนกดโพสต์`,
            }
          }

          if (meta.autoConfirm) {
            let scheduledOk = false
            for (let wait = 0; wait < 55; wait++) {
              scrollFormDown()
              await sleep(1500)
              const btn = [
                ...document.querySelectorAll(
                  'button[data-e2e="post_video_button"], button',
                ),
              ].find(
                (b) =>
                  visible(b) &&
                  /^(ตั้งเวลา|กำหนดเวลา|ตั้งเวลาโพสต์|กำหนดเวลาโพสต์|schedule)$/i.test(
                    (b.innerText || '').replace(/\s+/g, ' ').trim(),
                  ) &&
                  !b.disabled &&
                  b.getAttribute('aria-disabled') !== 'true',
              )
              if (btn) {
                fireRealClick(btn)
                for (let c = 0; c < 10; c++) {
                  await sleep(1000)
                  // Click any secondary confirmation modal button if TikTok pops one up
                  const confirmModalBtn = [
                    ...document.querySelectorAll(
                      '[role="dialog"] button, [class*="modal"] button',
                    ),
                  ].find(
                    (mb) =>
                      visible(mb) &&
                      /^(ตั้งเวลา|กำหนดเวลา|ยืนยัน|ตกลง|schedule|confirm)$/i.test(
                        (mb.innerText || '').trim(),
                      ),
                  )
                  if (confirmModalBtn) {
                    fireRealClick(confirmModalBtn)
                    await sleep(1200)
                  }
                  if (
                    location.pathname.includes('/content') ||
                    !visible(btn) ||
                    /ตั้งเวลาวิดีโอแล้ว|กำหนดเวลาวิดีโอแล้ว|scheduled|ดูโพสต์|manage posts|อัปโหลดอีกวิดีโอ/i.test(
                      document.body?.innerText || '',
                    )
                  ) {
                    scheduledOk = true
                    break
                  }
                }
                if (scheduledOk) break
              }
            }
            if (!scheduledOk) {
              return {
                status: 'failed',
                error:
                  'เปิดโหมดตั้งเวลาบน TikTok Studio แล้ว แต่ยังกดปุ่มยืนยันสุดท้ายไม่สำเร็จ (รอวิดีโออัปโหลด 100% แล้วกดปุ่มสีแดงบนแท็บ TikTok ได้เลย)',
              }
            }
            return { status: 'scheduled_on_platform' }
          }

          return { status: 'staged_on_platform' }
        }

        // =====================================================================
        // PLATFORM C: YOUTUBE STUDIO SHORTS + AUTO-CLOSE "VIDEO PROCESSING"
        // =====================================================================
        if (plat === 2) {
          const shortsHashtag = !/#shorts\b/i.test(
            rawTitle + ' ' + (overrides[2] || sharedCaption),
          )
            ? ' #Shorts'
            : ''
          const ytTitle = (rawTitle + shortsHashtag).slice(0, 100)
          const ytDesc =
            typeof overrides[2] === 'string' && overrides[2].trim()
              ? overrides[2].trim()
              : sharedCaption

          // Install background watcher that ALWAYS auto-closes YouTube's "Video processing / การประมวลผลวิดีโอ" & "Video scheduled" dialogs!
          const clickYouTubePostScheduleClose = () => {
            const closeSelectors = [
              'ytcp-uploads-still-processing-dialog #close-button',
              'ytcp-uploads-still-processing-dialog ytcp-button#close-button',
              'ytcp-uploads-still-processing-dialog ytcp-button',
              'ytcp-video-share-dialog #close-button',
              'ytcp-uploads-Post-Publish-Dialog #close-button',
            ]
            for (const sel of closeSelectors) {
              const btn = document.querySelector(sel)
              if (btn && visible(btn)) {
                btn.click()
                return true
              }
            }
            // Fallback: look for any dialog titled "Video processing / การประมวลผลวิดีโอ / กำหนดเวลาเผยแพร่" with a Close/ปิด button
            const dialogs = [
              ...document.querySelectorAll(
                'tp-yt-paper-dialog, ytcp-dialog, [role="dialog"]',
              ),
            ].filter(visible)
            for (const dlg of dialogs) {
              // Never close the main upload wizard before #done-button is clicked!
              if (dlg.matches('ytcp-uploads-dialog') || dlg.querySelector('#done-button'))
                continue
              const txt = dlg.innerText || ''
              if (
                /video processing|การประมวลผลวิดีโอ|still processing|กำลังประมวลผล|video scheduled|กำหนดเวลา/i.test(
                  txt,
                )
              ) {
                const closeBtn = [
                  ...dlg.querySelectorAll('ytcp-button, button, #close-button'),
                ].find(
                  (b) =>
                    visible(b) &&
                    /^(ปิด|close|รับทราบ|got it|ตกลง)$/i.test(
                      (
                        b.innerText ||
                        b.getAttribute('aria-label') ||
                        ''
                      ).trim(),
                    ),
                )
                if (closeBtn) {
                  closeBtn.click()
                  return true
                }
              }
            }
            return false
          }

          // Keep a 90-second interval running so even if user manually clicks Schedule, the "Video processing" popup closes automatically!
          if (window.__wangYtCloserTimer) clearInterval(window.__wangYtCloserTimer)
          let closerTicks = 0
          window.__wangYtCloserTimer = setInterval(() => {
            closerTicks++
            if (clickYouTubePostScheduleClose() || closerTicks > 90) {
              if (closerTicks > 90) clearInterval(window.__wangYtCloserTimer)
            }
          }, 1000)

          // Open YouTube Studio upload dialog if not already open
          if (!document.querySelector('ytcp-uploads-dialog')) {
            const createBtn =
              document.querySelector('#create-icon') ||
              findClickable(/^(สร้าง|create|อัปโหลดวิดีโอ)$/i)
            createBtn?.click()
            await sleep(900)
            const uploadItem = [
              ...document.querySelectorAll(
                'tp-yt-paper-item, ytcp-text-menu-item, a',
              ),
            ].find(
              (el) =>
                visible(el) &&
                /อัปโหลดวิดีโอ|upload videos/i.test(el.innerText || ''),
            )
            uploadItem?.click()
            await sleep(1100)
          }

          await attachFileEveryWay(
            file,
            /เลือกไฟล์|select\s*files|อัปโหลดวิดีโอ/i,
          )

          // Verify YouTube upload wizard opened with title #textbox
          let boxes = []
          for (let w = 0; w < 18; w++) {
            await sleep(900)
            boxes = [
              ...document.querySelectorAll('#textbox[contenteditable="true"]'),
            ].filter(visible)
            if (boxes.length > 0) break
          }
          if (!boxes.length) {
            return {
              status: 'failed',
              error:
                'แนบไฟล์ MP4 เข้า YouTube Studio ไม่สำเร็จ (ไม่พบหน้าต่างแก้ไขรายละเอียดวิดีโอ)',
            }
          }

          boxes[0].focus()
          boxes[0].textContent = ''
          document.execCommand('insertText', false, ytTitle)
          if (boxes[1] && ytDesc) {
            boxes[1].focus()
            boxes[1].textContent = ''
            document.execCommand('insertText', false, ytDesc)
          }
          await sleep(700)

          const notKids =
            document.querySelector(
              'tp-yt-paper-radio-button[name="VIDEO_MADE_FOR_KIDS_NOT_MFK"]',
            ) || findClickable(/ไม่ได้สร้างมาเพื่อเด็ก|not made for kids/i)
          notKids?.click()
          await sleep(600)

          for (let step = 0; step < 3; step++) {
            const nextBtn =
              document.querySelector('#next-button') ||
              findClickable(/^(ถัดไป|next)$/i)
            if (nextBtn) {
              nextBtn.click()
              await sleep(900)
            }
          }

          const ytScheduleToggle =
            document.querySelector(
              '#second-container-expand-button, tp-yt-paper-radio-button[name="SCHEDULE"]',
            ) || findClickable(/^(ตั้งเวลา|กำหนดเวลา|schedule)$/i)
          if (!ytScheduleToggle) {
            return {
              status: 'failed',
              error: 'ไม่พบตัวเลือกตั้งเวลา (Schedule) บนหน้า YouTube Studio',
            }
          }
          ytScheduleToggle.click()
          await sleep(900)

          const dateTrigger = document.querySelector(
            '#datepicker-trigger, ytcp-date-picker',
          )
          if (dateTrigger) {
            dateTrigger.click()
            await sleep(500)
            const dateInput = [
              ...document.querySelectorAll(
                'tp-yt-paper-dialog ytcp-date-picker input, ytcp-date-picker input',
              ),
            ].find(visible)
            if (dateInput) {
              const sampleVal = dateInput.value || ''
              const ytYear = /25\d{2}/.test(sampleVal) ? yearNum + 543 : yearNum
              const enShortMonths = [
                '',
                'Jan',
                'Feb',
                'Mar',
                'Apr',
                'May',
                'Jun',
                'Jul',
                'Aug',
                'Sep',
                'Oct',
                'Nov',
                'Dec',
              ]
              const targetDateStr = /[ก-๙]/.test(sampleVal)
                ? `${dayNum} ${thShortMonths[monthNum] || moStr} ${ytYear}`
                : /[A-Za-z]{3}/.test(sampleVal)
                  ? `${enShortMonths[monthNum]} ${dayNum}, ${ytYear}`
                  : /^\d{1,2}\/\d{1,2}\//.test(sampleVal)
                    ? dateDDMMYYYY
                    : `${moStr}/${dayStr}/${yrStr}`
              setNativeInputValue(dateInput, targetDateStr)
              dateInput.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
              )
              await sleep(500)
            }
          }

          const timeInput = [
            ...document.querySelectorAll(
              'ytcp-form-input-container#time-of-day-container input, ytcp-time-of-day-picker input',
            ),
          ].find(visible)
          if (timeInput) {
            timeInput.click()
            await sleep(450)
            const hNum = Number(hhStr)
            const h12 = hNum % 12 === 0 ? 12 : hNum % 12
            const ampm = hNum >= 12 ? 'PM' : 'AM'
            const wanted24 = `${hhStr}:${mmStr}`
            const wanted12 = `${h12}:${mmStr} ${ampm}`
            const ytTimeOpt = [
              ...document.querySelectorAll(
                'tp-yt-paper-listbox tp-yt-paper-item, [role="option"]',
              ),
            ].find((o) => {
              if (!visible(o)) return false
              const t = (o.innerText || '').replace(/\s+/g, ' ').trim()
              return t === wanted24 || t.toUpperCase() === wanted12
            })
            if (ytTimeOpt) {
              ytTimeOpt.click()
              await sleep(450)
            } else {
              setNativeInputValue(timeInput, wanted24)
              timeInput.dispatchEvent(
                new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }),
              )
              await sleep(500)
            }
          }

          if (meta.autoConfirm) {
            let clickedDone = false
            for (let wait = 0; wait < 35; wait++) {
              await sleep(1500)
              const doneBtn = document.querySelector('#done-button')
              if (
                doneBtn &&
                visible(doneBtn) &&
                !doneBtn.disabled &&
                doneBtn.getAttribute('aria-disabled') !== 'true'
              ) {
                doneBtn.click()
                clickedDone = true
                break
              }
            }
            if (!clickedDone) {
              return {
                status: 'failed',
                error:
                  'กรอกเวลาบน YouTube Studio แล้ว แต่ปุ่ม “ตั้งเวลา” (#done-button) ยังกดไม่ได้ (คลิปอาจยังอัปโหลดไม่เสร็จ)',
              }
            }

            // Wait and actively close the "Video processing / การประมวลผลวิดีโอ" or "Video scheduled" dialog!
            for (let closeWait = 0; closeWait < 16; closeWait++) {
              await sleep(1000)
              if (clickYouTubePostScheduleClose()) {
                await sleep(1000)
              }
              const mainWizardStillOpen = visible(
                document.querySelector('ytcp-uploads-dialog'),
              )
              const processingDialogOpen = visible(
                document.querySelector(
                  'ytcp-uploads-still-processing-dialog, ytcp-video-share-dialog',
                ),
              )
              if (!mainWizardStillOpen && !processingDialogOpen) {
                break
              }
            }
            return { status: 'scheduled_on_platform' }
          }

          return { status: 'staged_on_platform' }
        }

        return { status: 'failed', error: 'ไม่รู้จักแพลตฟอร์มเป้าหมาย' }
      } catch (err) {
        return {
          status: 'failed',
          error:
            'เกิดข้อผิดพลาดบนหน้าเว็บแพลตฟอร์ม: ' +
            String(err?.message || err || 'ไม่ทราบสาเหตุ').slice(0, 140),
        }
      }
    },
  })

  const finalRes = result || {
    status: 'failed',
    error: 'สคริปต์บนหน้าแพลตฟอร์มไม่ตอบกลับ (หน้าเว็บอาจถูกปิดหรือรีเฟรช)',
  }

  if (finalRes.status === 'scheduled_on_platform') {
    await updateTopBanner(
      tabId,
      job,
      `✓ ตั้งเวลาโพสต์ (${job.date} · ${job.time} น.) สำเร็จเรียบร้อยแล้ว! ปิดคอมได้เลย`,
      'ok',
    )
  } else if (finalRes.status === 'staged_on_platform') {
    await updateTopBanner(
      tabId,
      job,
      `✓ แนบคลิปและกรอกเวลา (${job.date} · ${job.time} น.) สำเร็จแล้ว → กดปุ่มยืนยัน Schedule บนหน้านี้ได้เลย`,
      'stage',
    )
  } else {
    await updateTopBanner(
      tabId,
      job,
      '✗ ไม่สำเร็จ: ' + (finalRes.error || 'กรุณาตรวจสอบหน้าเว็บนี้'),
      'fail',
    )
  }

  return finalRes
}

async function injectReplyHelper(tabId, commentText, author, replyText) {
  await chrome.scripting.executeScript({
    target: { tabId },
    args: [commentText, author, replyText],
    func: async (targetComment, targetAuthor, message) => {
      try {
        await navigator.clipboard?.writeText(message).catch(() => {})
        const banner = document.createElement('div')
        banner.style.cssText =
          'position:fixed;bottom:18px;right:18px;z-index:2147483647;background:#0f224a;color:#fff;padding:14px 16px;border-radius:12px;box-shadow:0 8px 24px rgba(0,0,0,.35);font:13px/1.5 system-ui,sans-serif;max-width:360px;border:1px solid #4978e6'
        banner.innerHTML =
          '<b style="display:block;margin-bottom:4px">WANG Studio · ตอบคอมเมนต์</b>' +
          '<div style="color:#c2d8ff;font-size:12px;margin-bottom:6px">ถึง ' +
          (targetAuthor || 'ผู้ชม') +
          ': “' +
          String(targetComment || '').slice(0, 60) +
          '”</div>' +
          '<div id="wang-reply-step">คัดลอกข้อความตอบกลับไว้ในคลิปบอร์ดแล้ว กดวาง (Ctrl+V) แล้วส่งได้เลย</div>'
        document.body.appendChild(banner)

        const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
        await sleep(2200)
        const snippet = String(targetComment || '').trim().slice(0, 24)
        if (snippet) {
          const nodes = [
            ...document.querySelectorAll(
              'span, p, yt-formatted-string, div[dir="auto"]',
            ),
          ]
          const found = nodes.find((el) =>
            (el.innerText || '').includes(snippet),
          )
          if (found) {
            found.scrollIntoView({ behavior: 'smooth', block: 'center' })
            const block =
              found.closest(
                'ytd-comment-thread-renderer, [data-e2e="comment-level-1"], [role="article"], li',
              ) || found.parentElement
            const replyBtn = [
              ...(block?.querySelectorAll(
                'button, span[role="button"], div[role="button"]',
              ) || []),
            ].find((b) =>
              /^(ตอบกลับ|reply)$/i.test(
                (b.innerText || b.getAttribute('aria-label') || '').trim(),
              ),
            )
            if (replyBtn) {
              replyBtn.click()
              await sleep(900)
              const box =
                block.querySelector(
                  '[contenteditable="true"], textarea, input',
                ) || document.activeElement
              if (box) {
                box.focus()
                if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
                  box.value = message
                  box.dispatchEvent(new Event('input', { bubbles: true }))
                } else {
                  document.execCommand('insertText', false, message)
                }
                const step = document.getElementById('wang-reply-step')
                if (step)
                  step.textContent =
                    'กรอกคำตอบในช่องตอบกลับแล้ว กดปุ่มส่งได้เลย ✓'
              }
            }
          }
        }
      } catch {}
    },
  })
}

let pollingActions = false
async function pollServerActions() {
  if (pollingActions) return
  pollingActions = true
  try {
    const res = await fetch(STUDIO_API + '/api/chrome-tasks', {
      headers: { 'X-Wang-Scan': '1' },
      credentials: 'omit',
      signal: AbortSignal.timeout(5000),
    })
    if (!res.ok) return
    const { tasks = [] } = await res.json()
    for (const task of tasks) {
      try {
        if (task.type === 'publish') {
          const mediaRes = await fetch(STUDIO_API + '/files/' + task.jobId, {
            credentials: 'omit',
          }).catch(() => null)
          let videoBytes = null
          if (mediaRes && mediaRes.ok) {
            const buf = new Uint8Array(await mediaRes.arrayBuffer())
            if (buf.byteLength <= 256 * 1024 * 1024) {
              videoBytes = buf
            }
          }
          const targetUrl = uploadPages[task.i] || uploadPages[0]
          const tabId = await waitForUploadTab(task.i, null, targetUrl)
          const outcome = await injectPublishHelper(
            tabId,
            task.i,
            task,
            videoBytes,
          ).catch((err) => ({
            status: 'failed',
            error:
              'ส่งสคริปต์ไปยังแท็บไม่สำเร็จ: ' +
              String(err?.message || err || '').slice(0, 120),
          }))
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({
              id: task.id,
              status: outcome?.status || 'failed',
              error: outcome?.error,
              platformResults: outcome?.platformResults,
            }),
          })
        } else if (task.type === 'reply') {
          const allTabs = await chrome.tabs.query({})
          const existingClipTab = allTabs
            .reverse()
            .find((t) => (t.url || t.pendingUrl || '').startsWith(task.url))
          let tab
          if (existingClipTab) {
            tab = await chrome.tabs.update(existingClipTab.id, { active: true })
          } else {
            tab = await chrome.tabs.create({
              url: task.url,
              active: true,
            })
          }
          await delay(4000)
          await injectReplyHelper(
            tab.id,
            task.commentText,
            task.author,
            task.replyText,
          ).catch(() => {})
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({ id: task.id, status: 'opened' }),
          })
        } else if (task.type === 'scan-scheduled') {
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({ id: task.id, status: 'scanning' }),
          }).catch(() => {})
          await scanExternalSchedules()
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({ id: task.id, status: 'done' }),
          }).catch(() => {})
        } else if (task.type === 'scan-followers') {
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({ id: task.id, status: 'scanning' }),
          }).catch(() => {})
          await scan({ followersOnly: true })
          await fetch(STUDIO_API + '/api/chrome-tasks', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Wang-Scan': '1',
            },
            body: JSON.stringify({ id: task.id, status: 'done' }),
          }).catch(() => {})
        }
      } catch {}
    }
  } catch {
  } finally {
    pollingActions = false
  }
}

let running
async function work(options = {}) {
  const stored = await store.get('sources')
  const configured =
    Array.isArray(stored.sources) && stored.sources.length
      ? stored.sources
      : defaultSources.slice(1)
  let count = 0,
    failed = 0,
    partial = 0,
    reason = ''
  for (const raw of new Set([facebook, ...configured])) {
    const src = channelUrl(raw)
    if (!src) continue
    await report('กำลังอ่าน ' + new URL(raw).hostname)
    let data
    try {
      data = await scanPage(src, options)
      count += data.clips.length
      if (!data.clips.length) partial++
    } catch (e) {
      reason = e.message
      failed++
      data = { source: raw, clips: [], error: true }
    }
    const { pending = {} } = await store.get('pending')
    pending[raw] = { ...data, observed: Date.now() }
    await store.set({ pending })
    try {
      await flush()
    } catch {}
  }
  const { pending = {} } = await store.get('pending')
  if (Object.keys(pending).length) {
    await chrome.alarms.create('retry', { delayInMinutes: 2 })
    return report('รอส่งข้อมูล กรุณาเปิด WANG Studio ในเครื่อง')
  }
  if (!options.followersOnly) {
    await scanExternalSchedules().catch(() => {})
  }
  await report(
    'พบยอด ' +
      count +
      ' คลิป' +
      (partial ? ' · ' + partial + ' ช่องไม่พบยอดคลิป' : '') +
      (failed ? ' · ตรวจไม่สำเร็จ ' + failed + ' ช่อง ' + reason : ''),
  )
}

function scan(options = {}) {
  if (!running)
    running = work(options)
      .catch(() => report('อ่านไม่สำเร็จ ตรวจสิทธิ์ Chrome'))
      .finally(() => {
        running = null
      })
  return running
}

async function setup() {
  const existing = await store.get('sources')
  if (!Array.isArray(existing.sources) || !existing.sources.length) {
    await store.set({ sources: defaultSources.slice(1) })
  }
  if (!(await chrome.alarms.get(actionAlarm))) {
    await chrome.alarms.create(actionAlarm, { periodInMinutes: 0.5 })
  }
  setInterval(() => {
    void pollServerActions()
  }, 4000)
  void pollServerActions()
  const { auto = true } = await store.get('auto')
  if (!auto) return chrome.alarms.clear(alarm)
  if (!(await chrome.alarms.get(alarm)))
    await chrome.alarms.create(alarm, { periodInMinutes: 60 })
  return scan()
}

chrome.runtime.onInstalled.addListener(setup)
chrome.runtime.onStartup.addListener(setup)
chrome.storage.onChanged.addListener((changes) => {
  if (changes.auto) setup()
})
chrome.alarms.onAlarm.addListener(async ({ name }) => {
  if (name === actionAlarm) {
    await pollServerActions()
    return
  }
  if (name === alarm && (await store.get('auto')).auto !== false) await scan()
  if (name === 'retry' && !running)
    try {
      await flush()
      await report('ส่งข้อมูลที่ค้างแล้ว')
    } catch {
      await chrome.alarms.create('retry', { delayInMinutes: 2 })
    }
})
chrome.runtime.onMessage.addListener((msg, sender, respond) => {
  if (sender.id !== chrome.runtime.id) return
  if (msg.type === 'scan') {
    scan({ withComments: !!msg.withComments }).then(() => respond(true))
    return true
  }
  if (msg.type === 'poll-tasks') {
    pollServerActions().then(() => respond(true))
    return true
  }
  if (msg.type === 'scan-scheduled') {
    scanExternalSchedules().then(() => respond(true))
    return true
  }
})

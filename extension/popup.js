import { clipUrl, parseViews } from './views.js'
import { channelUrl, defaultSources } from './scan.js'
const get = (id) => document.getElementById(id)
const platformLabel = (url) => {
  const c = channelUrl(url)
  return ['Facebook', 'TikTok', 'YouTube', 'Instagram'][c?.i ?? 0] + ' · ' + new URL(url).pathname.replace(/^\/|\/$/g, '').slice(0, 22)
}
const update = async () => {
  const {
    auto = true,
    last = 'รอเริ่มอ่าน',
    sources,
  } = await chrome.storage.local.get(['auto', 'last', 'sources'])
  const list =
    Array.isArray(sources) && sources.length ? sources : defaultSources.slice(1)
  get('last').textContent = last
  get('auto').checked = auto
  const box = get('sources')
  box.innerHTML = '<div class="src-item"><span>Facebook · WangLaaa (หลัก)</span></div>'
  for (const source of list) {
    const row = document.createElement('div')
    row.className = 'src-item'
    const label = document.createElement('span')
    label.textContent = platformLabel(source)
    const remove = document.createElement('button')
    remove.textContent = 'ลบ'
    remove.onclick = () =>
      chrome.storage.local.set({ sources: list.filter((s) => s !== source) })
    row.append(label, remove)
    box.append(row)
  }
}
chrome.storage.onChanged.addListener(update)
await update()
get('auto').onchange = (e) =>
  chrome.storage.local.set({ auto: e.target.checked })
get('scan').onclick = async () => {
  get('scan').disabled = true
  try {
    await chrome.runtime.sendMessage({ type: 'scan', withComments: false })
  } finally {
    get('scan').disabled = false
  }
}
get('scanScheduled').onclick = async () => {
  get('scanScheduled').disabled = true
  try {
    await chrome.runtime.sendMessage({ type: 'scan-scheduled' })
  } finally {
    get('scanScheduled').disabled = false
  }
}
get('scanComments').onclick = async () => {
  get('scanComments').disabled = true
  try {
    await chrome.runtime.sendMessage({ type: 'scan', withComments: true })
  } finally {
    get('scanComments').disabled = false
  }
}
get('openStudio').onclick = () => {
  chrome.runtime.sendMessage({ type: 'poll-tasks' }).catch(() => {})
  chrome.tabs.create({ url: 'http://127.0.0.1:4173/' })
}
const form = document.querySelector('form')
try {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true })
  const source = channelUrl(tab.url)
  if (source && source.i !== 0) {
    get('account').hidden = false
    get('account').onclick = async () => {
      const origin = new URL(source.url).origin + '/*'
      if (
        chrome.permissions?.request &&
        !(await chrome.permissions.request({ origins: [origin] }).catch(() => true))
      )
        return
      const { sources = defaultSources.slice(1) } =
        await chrome.storage.local.get('sources')
      await chrome.storage.local.set({
        sources: [...new Set([...sources, source.url])],
      })
      get('account').hidden = true
      chrome.runtime.sendMessage({ type: 'scan' })
    }
  }
  const ref = clipUrl(tab.url)
  if (!ref)
    throw Error(
      'เปิดหน้าคลิปเดี่ยวใน Facebook, TikTok, YouTube หรือ Instagram หากต้องการนำเข้าทีละคลิป',
    )
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    func: () => {
      const selectors = [
        '#info-container #count .view-count',
        '#info .view-count',
        '[data-e2e="video-views"]',
        '[data-e2e="browse-video-views"]',
      ]
      const selection = window.getSelection()?.toString().trim().slice(0, 70)
      const candidates = []
      for (const sel of selectors) {
        const el = document.querySelector(sel)
        if (el?.getClientRects().length) candidates.push(el.innerText)
      }
      if (!candidates.length) {
        const main = document.querySelector('main, [role="main"]')
        const lines =
          main?.innerText
            .split(/\n/)
            .filter(
              (s) =>
                s.length < 60 &&
                /views?|ยอดดู|การดู|ครั้งที่รับชม|การรับชม|วิว/i.test(s),
            ) || []
        if (lines.length === 1) candidates.push(lines[0])
      }
      return {
        selection,
        title: document.title.slice(0, 180),
        value: candidates[0]?.slice(0, 70),
        url: location.href,
      }
    },
  })
  if (clipUrl(result.url)?.url !== ref.url)
    throw Error('หน้าคลิปเปลี่ยน กรุณาเปิดส่วนขยายอีกครั้ง')
  const value = parseViews(result.selection || result.value)
  get('message').textContent = value
    ? 'ตรวจยอดจากหน้าเว็บอีกครั้งก่อนบันทึก'
    : 'ไม่พบยอดที่แน่ชัด ลากเลือกข้อความยอดวิวแล้วเปิดส่วนขยายอีกครั้ง หรือกรอกตัวเลขด้านล่าง'
  get('title').value = result.title
  get('views').value = value?.views ?? ''
  get('estimate').checked = !!value?.estimate
  form.hidden = false
  form.onsubmit = (e) => {
    e.preventDefault()
    const data = {
      url: ref.url,
      title: get('title').value,
      views: get('views').valueAsNumber,
      estimate: get('estimate').checked,
    }
    chrome.tabs.create({
      url:
        'http://127.0.0.1:4173/#import=' +
        encodeURIComponent(JSON.stringify(data)),
    })
  }
} catch (e) {
  get('message').textContent = e.message
}

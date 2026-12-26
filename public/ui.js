const root = document.getElementById('wangdesk'),
  q = (s) => root.querySelector(s),
  view = q('#wdview')
const paths = {
  logo: 'M2 5l5 14 5-10 5 10 5-14',
  grid: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
  chart: 'M3 3v18h18M8 16v-5m5 5V5m5 11V8',
  video: 'M3 4h18v16H3zM10 9l5 3-5 3z',
  chat: 'M5 4h14a2 2 0 012 2v10a2 2 0 01-2 2H9l-6 4V6a2 2 0 012-2zM7 9h10M7 13h6',
  cal: 'M5 5h14a2 2 0 012 2v13H3V7a2 2 0 012-2zM8 3v4m8-4v4M3 10h18M8 14h1m3 0h1m3 0h1M8 17h1m3 0h1',
  plus: 'M12 4v16M4 12h16',
  back: 'M15 5l-7 7 7 7',
  next: 'M9 5l7 7-7 7',
  ext: 'M13 4h7v7M20 4L9 15M10 5H4v15h15v-6',
  play: 'M7 4l12 8-12 8z',
}
const icon = (k, n = 18) =>
  '<svg aria-hidden="true" width="' +
  n +
  '" height="' +
  n +
  '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' +
  paths[k] +
  '"/></svg>'
const names = ['Facebook', 'TikTok', 'YouTube', 'Instagram'],
  colors = ['#3579ee', '#0fa49b', '#ef515b', '#a056d9'],
  logos = [
    '<circle cx="12" cy="12" r="12" fill="#1877f2"/><path fill="white" d="M10 24V14H7v-4h3V8q0-6 7-5v4q-3-.5-3 2v1h3l-.5 4H14v10z"/>',
    '<rect width="24" height="24" rx="6" fill="#11131b"/><path d="M13 5v10a3.5 3.5 0 11-3-3.5M13 4q1 5 6 5" fill="none" stroke="white" stroke-width="2.7"/>',
    '<rect y="4" width="24" height="16" rx="5" fill="#f22"/><path d="M10 8l7 4-7 4z" fill="white"/>',
    '<rect width="24" height="24" rx="7" fill="#d83985"/><g stroke="white" stroke-width="1.7" fill="none"><rect x="4" y="4" width="16" height="16" rx="5"/><circle cx="12" cy="12" r="4"/></g><circle cx="17" cy="7" r="1" fill="white"/>',
  ]
const brand = (i) =>
  '<span class="brand"><svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true">' +
  logos[i] +
  '</svg>' +
  names[i] +
  '</span>'
const labels = [
    'ภาพรวม',
    'สถิติ',
    'คลังคลิป',
    'คอมเมนต์',
    'ปฏิทิน',
    'ลงวิดีโอ',
  ],
  nav = ['grid', 'chart', 'video', 'chat', 'cal']
q('.logo').innerHTML =
  icon('logo', 34) + '<span>WANG<small>STUDIO</small></span>'
q('.team').innerHTML =
  '<div class="flex"><i class="badge">W</i><div>WANG Team<small>พื้นที่ภายในทีม</small></div></div>'
nav.forEach((k, i) =>
  q('.team').insertAdjacentHTML(
    'beforebegin',
    '<button aria-label="' +
      labels[i] +
      '" data-go="' +
      i +
      '">' +
      icon(k) +
      '<span>' +
      labels[i] +
      '</span></button>',
  ),
)
let today = new Date(Date.now() + 25200000).toISOString().slice(0, 10),
  day = (d, n) =>
    new Date(Date.parse(d) + n * 86400000).toISOString().slice(0, 10),
  th = (d, opts) =>
    new Date(d).toLocaleDateString('th-TH', { ...opts, timeZone: 'UTC' }),
  short = (d) => th(d, { day: 'numeric', month: 'short' }),
  pad = (n) => String(n).padStart(2, '0')
void pad

function spark(i, values) {
  const a = values && values.length >= 2 ? values : series[1][i],
    lo = Math.min(...a),
    range = Math.max(1, Math.max(...a) - lo),
    step = 45 / Math.max(1, a.length - 1),
    points = a
      .map((v, j) => (2 + j * step).toFixed(1) + ',' + (20 - (16 * (v - lo)) / range).toFixed(1))
      .join(' ')
  return (
    '<svg class="spark" viewBox="0 0 49 24" aria-label="แนวโน้มยอดวิวคลิป"><defs><linearGradient id="sp' +
    i +
    '" x2="0" y2="1"><stop stop-color="' +
    colors[i] +
    '" stop-opacity=".22"/><stop offset="1" stop-color="' +
    colors[i] +
    '" stop-opacity="0"/></linearGradient></defs><polygon fill="url(#sp' +
    i +
    ')" points="2,24 ' +
    points +
    ' 47,24"/><polyline fill="none" points="' +
    points +
    '" stroke="' +
    colors[i] +
    '" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round"/></svg>'
  )
}
const demoCards = () =>
  '<div class="cards">' +
  names
    .map(
      (n, i) =>
        '<article>' +
        brand(i).replace('</span>', spark(i) + '</span>') +
        '<small>ผู้ติดตาม</small><div class="num">' +
        fmt(counts[i]) +
        '</div><div class="growth"><span class="gain">+' +
        fmt(series[1][i].reduce((a, b) => a + b, 0)) +
        '</span><small>ใน 7 วัน</small></div><div class="foot"><div><small>โพสต์</small><b>' +
        [214, 186, 93, 142][i] +
        '</b></div><div><small>วิวรวม</small><b>' +
        ['1.24M', '3.82M', '980K', '654K'][i] +
        '</b></div></div></article>',
    )
    .join('') +
  '</div>'
const series = [
  [
    [18, 25, 21, 34, 28, 38, 42],
    [29, 37, 30, 45, 39, 52, 48],
    [9, 14, 13, 19, 16, 24, 27],
    [6, 8, 11, 9, 14, 12, 18],
  ],
  [
    [86, 139, 105, 180, 152, 194, 220],
    [160, 205, 184, 252, 197, 273, 265],
    [40, 67, 64, 96, 75, 110, 133],
    [33, 30, 48, 50, 71, 60, 89],
  ],
]
function demoChart() {
  return (
    '<article><div class="between"><h3>เปรียบเทียบ 7 วัน</h3><select aria-label="สถิติที่เปรียบเทียบ" id="wdmetric"><option>ยอดวิวรายวัน</option><option ' +
    (st.metric ? 'selected' : '') +
    '>ผู้ติดตามเพิ่มสุทธิ</option></select></div><div class="legend">' +
    names
      .map(
        (n, i) =>
          '<span><i class="key" style="background:' +
          colors[i] +
          '"></i>' +
          n +
          '</span>',
      )
      .join('') +
    '</div><div id="wdchart"></div><div class="between" id="wdvalues"></div></article>'
  )
}
function plot() {
  const host = q('#wdchart')
  if (!host) return
  if (state?.realData) {
    plotRealChart(host)
    return
  }
  const w = host.clientWidth,
    h = st.page === 1 ? 280 : Math.max(180, host.clientWidth > 490 ? 216 : 181),
    x = (i) => 33 + ((w - 54) * i) / 6,
    y = (v) => 10 + h * (1 - v / (st.metric ? 300 : 60)),
    data = series[st.metric],
    label = (a, b, t, align = 'middle') =>
      '<text x="' +
      a +
      '" y="' +
      b +
      '" text-anchor="' +
      align +
      '" fill="var(--sub)" font-size="11">' +
      t +
      '</text>'
  let g = ''
  for (let j = 0; j <= 4; j++) {
    let v = j * (st.metric ? 75 : 15)
    g +=
      label(27, y(v) + 4, v + (st.metric || !v ? '' : 'k'), 'end') +
      '<path d="M33 ' +
      y(v) +
      'H' +
      (w - 18) +
      '" stroke="var(--line)" stroke-dasharray="4 4"/>'
  }
  for (let i = 0; i < 7; i++)
    if (w > 390 || i % 2 === 0)
      g += label(x(i), h + 31, short(day(today, i - 6)))
  data.forEach((a, i) => {
    g +=
      '<polyline points="' +
      a.map((v, k) => x(k) + ',' + y(v)).join(' ') +
      '" fill="none" stroke="' +
      colors[i] +
      '" stroke-width="2.6" stroke-linejoin="round"/>' +
      a
        .map(
          (v, k) =>
            '<circle cx="' +
            x(k) +
            '" cy="' +
            y(v) +
            '" r="3" stroke="var(--paper)" fill="' +
            colors[i] +
            '"/>',
        )
        .join('')
  })
  host.innerHTML =
    '<svg width="100%" height="' +
    (h + 44) +
    '" role="img" aria-label="กราฟเปรียบเทียบ 4 ช่อง"><g>' +
    g +
    '</g><path id="wdmark" stroke="var(--sub)" stroke-dasharray="3 4"/></svg>'
  function inspect(i) {
    q('#wdmark').setAttribute('d', 'M' + x(i) + ' 6v' + (h + 4))
    q('#wdvalues').innerHTML =
      '<small>' +
      short(day(today, i - 6)) +
      '</small>' +
      data
        .map(
          (a, k) =>
            '<span aria-label="' +
            names[k] +
            '"><i class="key" style="background:' +
            colors[k] +
            '"></i>' +
            fmt(a[i] * (st.metric ? 1 : 1000)) +
            '</span>',
        )
        .join('')
  }
  inspect(6)
  host.onpointermove = (e) =>
    inspect(
      Math.max(
        0,
        Math.min(
          6,
          Math.round(
            ((e.clientX - host.getBoundingClientRect().left - 33) * 6) /
              (w - 54),
          ),
        ),
      ),
    )
  host.onpointerleave = () => inspect(6)
}

function plotRealChart(host) {
  // Compare latest 7 clips per platform when metric === 2, otherwise render bar comparison
  const perPlatform = [0, 1, 2, 3].map((i) => {
    const list = state.clips
      .filter((c) => c.i === i)
      .slice(0, 7)
      .reverse()
    while (list.length < 7) list.unshift({ views: 0, title: '—' })
    return list
  })
  const w = Math.max(260, host.clientWidth),
    h = st.page === 1 ? 260 : 200,
    maxVal = Math.max(
      100,
      ...perPlatform.flatMap((arr) => arr.map((x) => x.views || 0)),
    ),
    x = (i) => 46 + ((w - 66) * i) / 6,
    y = (v) => 12 + h * (1 - Math.min(v, maxVal) / maxVal),
    compact = (n) =>
      n >= 1e6
        ? (n / 1e6).toFixed(1) + 'M'
        : n >= 1e3
          ? Math.round(n / 1e3) + 'K'
          : String(Math.round(n)),
    label = (a, b, t, align = 'middle') =>
      '<text x="' +
      a +
      '" y="' +
      b +
      '" text-anchor="' +
      align +
      '" fill="var(--sub)" font-size="11">' +
      t +
      '</text>'
  let g = ''
  for (let j = 0; j <= 4; j++) {
    const v = (maxVal * j) / 4
    g +=
      label(40, y(v) + 4, compact(v), 'end') +
      '<path d="M46 ' +
      y(v) +
      'H' +
      (w - 18) +
      '" stroke="var(--line)" stroke-dasharray="4 4"/>'
  }
  for (let i = 0; i < 7; i++) {
    if (w > 390 || i % 2 === 0)
      g += label(x(i), h + 30, 'คลิป #' + (i + 1))
  }
  perPlatform.forEach((arr, pIdx) => {
    g +=
      '<polyline points="' +
      arr.map((c, k) => x(k) + ',' + y(c.views || 0)).join(' ') +
      '" fill="none" stroke="' +
      colors[pIdx] +
      '" stroke-width="2.5" stroke-linejoin="round"/>' +
      arr
        .map(
          (c, k) =>
            '<circle cx="' +
            x(k) +
            '" cy="' +
            y(c.views || 0) +
            '" r="3.2" stroke="var(--paper)" fill="' +
            colors[pIdx] +
            '"/>',
        )
        .join('')
  })
  host.innerHTML =
    '<svg width="100%" height="' +
    (h + 42) +
    '" role="img" aria-label="กราฟยอดวิว 7 คลิปล่าสุดเทียบ 4 แพลตฟอร์ม"><g>' +
    g +
    '</g><path id="wdmark" stroke="var(--sub)" stroke-dasharray="3 4"/></svg>'
  function inspect(idx) {
    const mark = q('#wdmark')
    const vals = q('#wdvalues')
    if (!mark || !vals) return
    mark.setAttribute('d', 'M' + x(idx) + ' 8v' + (h + 4))
    vals.innerHTML =
      '<small>คลิปล่าสุดลำดับ ' +
      (7 - idx) +
      '</small>' +
      perPlatform
        .map(
          (arr, k) =>
            '<span aria-label="' +
            names[k] +
            '"><i class="key" style="background:' +
            colors[k] +
            '"></i>' +
            fmt(arr[idx]?.views || 0) +
            '</span>',
        )
        .join('')
  }
  inspect(6)
  host.onpointermove = (e) =>
    inspect(
      Math.max(
        0,
        Math.min(
          6,
          Math.round(
            ((e.clientX - host.getBoundingClientRect().left - 46) * 6) /
              Math.max(1, w - 66),
          ),
        ),
      ),
    )
  host.onpointerleave = () => inspect(6)
}

const cal = (withList = true) => {
  const extList = state.externalScheduled || []
  const localIds = new Set(st.jobs.map((j) => j.id).filter(Boolean))
  const visibleExt = extList.filter((x) => {
    const nm = String(x.id || '').match(/^native:([^:]+):(\d)$/)
    return !(nm && localIds.has(nm[1]))
  })
  let start = st.date.slice(0, 8) + '01',
    d = new Date(start),
    days = new Date(
      Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
    ).getUTCDate(),
    s =
      ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา']
        .map((t) => '<small>' + t + '</small>')
        .join('') + '<span></span>'.repeat((d.getUTCDay() + 6) % 7)
  for (let i = 0; i < days; i++) {
    let date = day(start, i),
      hasLocal = st.jobs.some((j) => j.date === date),
      hasExt = visibleExt.some((x) => x.date === date)
    s +=
      '<button data-day="' +
      date +
      '" aria-label="' +
      short(date) +
      (hasLocal || hasExt ? ' มีคิว' : '') +
      '" class="' +
      (date === st.date ? 'picked ' : '') +
      (date === today ? 'today ' : '') +
      (hasLocal ? 'booked ' : '') +
      (hasExt ? 'ext-booked' : '') +
      '">' +
      (i + 1) +
      '</button>'
  }
  const dayCount =
    st.jobs.filter((j) => j.date === st.date).length +
    visibleExt.filter((x) => x.date === st.date).length
  return (
    '<article><div class="between"><h3>' +
    th(start, { month: 'long', year: 'numeric' }) +
    '</h3><div class="flex"><button data-sync-sched title="ดึงคิวที่ตั้งเวลาไว้บนทั้ง 4 แพลตฟอร์มเข้าปฏิทิน">ซิงก์คิว 4 แอป</button><button data-shift="-1" aria-label="เดือนก่อน">' +
    icon('back', 15) +
    '</button><button data-shift="1" aria-label="เดือนถัดไป">' +
    icon('next', 15) +
    '</button></div></div><div class="week">' +
    s +
    '</div><div class="between" style="margin-top:8px"><b>' +
    short(st.date) +
    ' · ' +
    dayCount +
    ' คิว</b><button data-add ' +
    (st.date < today ? 'disabled' : '') +
    '>' +
    icon('plus', 15) +
    'ตั้งเวลา</button></div>' +
    (withList ? jobs(true) : '') +
    '</article>'
  )
}

function covers() {
  if (!state.demo || state.realData) return
  const art = [
    '<rect width="60" height="40" fill="#896950"/><path d="M0 0h28L8 40H0" fill="#cead87"/><circle cx="34" cy="20" r="18" fill="#f4dfbf"/><circle cx="34" cy="20" r="14" fill="#663d23"/><path d="M34 30Q15 11 32 13Q51 10 34 30" fill="#efa55b"/>',
    '<rect width="60" height="40" fill="#83ceda"/><circle cx="42" cy="10" r="6" fill="#ffeec4"/><path d="M0 22L14 9L30 23L52 16L60 18V40H0" fill="#316572"/><path d="M0 23H60V40H0" fill="#2399a7"/><path d="M0 26Q16 39 60 29V40H0" fill="#f3d0a0"/>',
    '<rect width="60" height="40" fill="#b87842"/><ellipse cx="30" cy="21" rx="23" ry="22" fill="#efdfbe"/><path d="M10 18L24 5L40 21L26 35z" fill="#bd712f"/><circle cx="34" cy="19" r="12" fill="#fff9db"/><circle cx="35" cy="17" r="6" fill="#ed9b24"/>',
    '<rect width="60" height="40" fill="#cda678"/><path d="M7 8H52V40H7" fill="#f1d7ad"/><path d="M11 18H29V40H11M33 18H48V33H33" fill="#2d504c"/><path d="M9 7H51L58 17H3" fill="#8c5036"/><circle cx="52" cy="30" r="10" fill="#526944"/>',
  ]
  root
    .querySelectorAll('.thumb')
    .forEach(
      (t, i) =>
        (t.innerHTML =
          '<svg viewBox="0 0 60 40" preserveAspectRatio="xMidYMid slice">' +
          art[i % art.length] +
          '<circle cx="30" cy="20" r="10" fill="#10292e99"/><path fill="white" d="M27 15L35 20L27 25Z"/></svg>'),
    )
}

const counts = [48250, 82100, 26400, 19820]
const fmt = (n) => (n == null ? '—' : Number(n).toLocaleString('en-US'))
const compactFmt = (n) =>
  n == null
    ? '—'
    : n >= 1e6
      ? (n / 1e6).toFixed(2) + 'M'
      : n >= 1e4
        ? (n / 1e3).toFixed(1) + 'K'
        : Number(n).toLocaleString('en-US')
const esc = (t) =>
  String(t ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;')
const st = {
  page: 0,
  metric: 0,
  date: day(today, 1),
  jobs: [],
  filter: -1,
  platFilter: -1,
  clipSearch: '',
  clipLimit: 30,
  commentFilter: -1,
  previewPlat: -1,
  previewJobId: null,
  videoMeta: null,
  customCaptionsOpen: false,
}
let state, preview, proposal
const msg = (t) => {
  q('#notice').hidden = !t
  q('#notice').textContent = t || ''
}
const fmt24 = (hhmm) => {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/)
  return m ? pad(Number(m[1])) + ':' + m[2] + ' น.' : String(hhmm || '')
}
const time = (t) => {
  const d = new Date(t)
  const datePart = d.toLocaleDateString('th-TH', {
    timeZone: 'Asia/Bangkok',
    day: 'numeric',
    month: 'short',
    year: '2-digit',
  })
  const hm = d.toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Bangkok',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  return datePart + ' ' + hm + ' น.'
}
const link = (url, text) =>
  /^https:\/\/(?:[a-z0-9-]+\.)*(?:facebook\.com|youtube\.com|instagram\.com|tiktok\.com)\//i.test(
    url || '',
  )
    ? '<a target="_blank" rel="noopener noreferrer" href="' +
      esc(url) +
      '">' +
      text +
      '</a>'
    : text
async function api(path, body) {
  const r = await fetch(
    '/api/' + path,
    body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ ...body, demo: state.demo }),
        }
      : {},
  )
  const data = await r.json()
  if (!r.ok) throw Error(data.error)
  return data
}
const statusNames = {
  manual: 'รอส่งไปตั้งเวลาบนแพลตฟอร์ม',
  queued: 'รอส่งไปตั้งเวลาบนแพลตฟอร์ม',
  staging_schedule: 'กำลังส่งไฟล์ MP4 และกรอกวันเวลาบนแพลตฟอร์ม…',
  staged_on_platform: 'แนบคลิป & กรอกวันเวลาแล้ว — รอคุณกดปุ่ม Schedule บนแท็บ',
  scheduled_on_platform: 'ตั้งเวลาบนแพลตฟอร์มสำเร็จแล้ว ✓',
  failed: 'ตั้งเวลาไม่สำเร็จ ✗',
  previewed: 'บันทึกคิวพรีวิวแล้ว · ยังไม่โพสต์จริง',
  sending: 'กำลังส่งไปแอปปลายทาง',
  chrome_ready: 'เปิดหน้าตั้งเวลาบนแอปจริงแล้ว',
  posted: 'ตั้งเวลาบนแพลตฟอร์มสำเร็จแล้ว ✓',
  accepted: 'รับไฟล์แล้ว · ตรวจผลในช่อง',
  simulated: 'จำลองเสร็จแล้ว (ยังไม่โพสต์จริง)',
  cancelled: 'ยกเลิกช่องนี้แล้ว',
  missing: 'ไม่พบไฟล์ MP4 ในเครื่อง',
  check: 'กรุณาตรวจผลบนแท็บแพลตฟอร์ม',
}
const reelPlatformNames = [
  'Facebook Reels',
  'TikTok Video (9:16)',
  'YouTube Shorts',
  'Instagram Reels',
]

function parseMinutesOfDay(hhmm) {
  const m = String(hhmm || '').match(/^(\d{1,2}):(\d{2})/)
  return m ? Number(m[1]) * 60 + Number(m[2]) : null
}

// Collects all active scheduled items across external platforms and local WANG Studio jobs (deduplicated).
function allScheduledEntries() {
  const entries = []
  const nativeJobPlatSeen = new Set()
  for (const x of state?.externalScheduled || []) {
    const nm = String(x.id || '').match(/^native:([^:]+):(\d)$/)
    if (nm) nativeJobPlatSeen.add(nm[1] + ':' + nm[2])
    entries.push({
      uid: 'ext:' + x.id,
      jobId: nm ? nm[1] : null,
      i: x.i,
      title: x.title || 'โพสต์ที่ตั้งเวลาไว้',
      date: x.date,
      time: x.time,
      mins: parseMinutesOfDay(x.time),
      origin: 'ตั้งเวลาไว้บน ' + names[x.i],
      url: x.url || '',
    })
  }
  for (const j of st.jobs || []) {
    for (const p of j.ids || []) {
      const status = j.statuses?.[p]
      if (!['scheduled_on_platform', 'posted', 'accepted'].includes(status))
        continue
      if (j.id && nativeJobPlatSeen.has(j.id + ':' + p)) continue
      entries.push({
        uid: 'job:' + (j.id || j.title) + ':' + p,
        jobId: j.id || null,
        i: p,
        title: j.title || 'คิวในแอป',
        date: j.date,
        time: j.time,
        mins: parseMinutesOfDay(j.time),
        origin: 'คิวในแอป WANG Studio',
        url: '',
      })
    }
  }
  return entries
}

// Finds exact/near time collisions (<= 30 mins apart on the same platform & date) plus other items on the same day.
function findScheduleConflicts(targetDate, targetTime, targetPlatIds, excludeUid = null, excludeJobId = null) {
  const targetMins = parseMinutesOfDay(targetTime)
  const platSet = new Set(targetPlatIds)
  const conflicts = []
  const sameDayOthers = []
  if (!targetDate || targetMins == null) return { conflicts, sameDayOthers }

  for (const item of allScheduledEntries()) {
    if (excludeUid && item.uid === excludeUid) continue
    if (excludeJobId && item.jobId === excludeJobId && platSet.has(item.i)) continue
    if (item.date !== targetDate || item.mins == null) continue
    const diff = Math.abs(item.mins - targetMins)
    if (platSet.has(item.i) && diff <= 30) {
      conflicts.push({
        ...item,
        exact: diff === 0,
        diff,
      })
    } else {
      sameDayOthers.push(item)
    }
  }
  conflicts.sort((a, b) => a.diff - b.diff || a.i - b.i)
  sameDayOthers.sort((a, b) => (a.mins ?? 0) - (b.mins ?? 0) || a.i - b.i)
  return { conflicts, sameDayOthers }
}

function itemConflictsBadge(date, time, platIdx, excludeUid = null, excludeJobId = null) {
  const { conflicts } = findScheduleConflicts(
    date,
    time,
    [platIdx],
    excludeUid,
    excludeJobId,
  )
  if (!conflicts.length) return ''
  const desc = conflicts
    .map(
      (c) =>
        `“${c.title}” (${fmt24(c.time)}${c.exact ? ' เวลาเดียวกันเป๊ะ' : ' ห่างกัน ' + c.diff + ' นาที'})`,
    )
    .join(', ')
  return ` <span class="conflict-badge">⚠ เวลาชนบน ${names[platIdx]} ซ้ำกับ ${esc(desc)}</span>`
}
function renderExternalScheduledRows(one) {
  const localIds = new Set(st.jobs.map((j) => j.id).filter(Boolean))
  const ext = (state.externalScheduled || []).filter((x) => {
    if (one && x.date !== st.date) return false
    const nm = String(x.id || '').match(/^native:([^:]+):(\d)$/)
    if (nm && localIds.has(nm[1])) return false
    return true
  })
  return ext
    .map((x) => {
      const badgeWarn = itemConflictsBadge(
        x.date,
        x.time,
        x.i,
        'ext:' + x.id,
        null,
      )
      return `
    <div class="ext-row">
      <div style="min-width:0">
        <span class="job-time-pill">${one ? '' : short(x.date) + ' '}${fmt24(x.time)}</span>
        <b>${esc(x.title)}</b>
        <span class="reel-badge" style="background:#e4f7f5;color:#0a6b63;margin-left:6px">${names[x.i]}</span>${badgeWarn}
      </div>
      <div class="flex" style="flex-shrink:0">
        ${x.url ? link(x.url, 'เปิดดู ↗') : ''}
        <button class="danger" style="padding:4px 9px;font-size:12px" data-rm-ext="${esc(x.id)}">ซ่อน</button>
      </div>
    </div>`
    })
    .join('')
}

function renderLookaheadBoard() {
  const ext = state.externalScheduled || []
  const meta = state.externalScheduledMeta
  const horizon = [1, 2, 3, 4, 5].map((offset) => day(today, offset))
  const todayItems = [
    ...ext.filter((x) => x.date === today),
    ...st.jobs.filter((j) => j.date === today),
  ]
  const dayCards = (todayItems.length ? [today, ...horizon] : horizon).map(
    (d, idx) => {
      const extOnDay = ext.filter((x) => x.date === d)
      const localOnDay = st.jobs.filter(
        (j) =>
          j.date === d &&
          j.ids.some((i) => !['cancelled'].includes(j.statuses?.[i])),
      )
      // Check which platforms [0..3] already have scheduled posts on this date (deduplicating native:* mirrors)
      const dayEntries = allScheduledEntries().filter((e) => e.date === d)
      const scheduledByPlat = [0, 1, 2, 3].map((p) => {
        const items = dayEntries.filter((e) => e.i === p)
        return { p, items }
      })
      const totalCount = scheduledByPlat.reduce(
        (sum, s) => sum + s.items.length,
        0,
      )
      const dayConflicts = []
      for (const { p, items } of scheduledByPlat) {
        for (let aIdx = 0; aIdx < items.length; aIdx++) {
          for (let bIdx = aIdx + 1; bIdx < items.length; bIdx++) {
            const diff = Math.abs((items[aIdx].mins ?? 0) - (items[bIdx].mins ?? 999))
            if (diff <= 30) {
              dayConflicts.push(
                `${names[p]} ${fmt24(items[aIdx].time)}: “${items[aIdx].title}” ชนกับ “${items[bIdx].title}”`,
              )
            }
          }
        }
      }
      const dayLabel =
        d === today
          ? 'วันนี้ · ' + short(d)
          : 'อีก ' +
            Math.round((Date.parse(d) - Date.parse(today)) / 86400000) +
            ' วัน · ' +
            short(d)
      return `<div class="forecast-day ${totalCount ? 'has-items' : ''}" ${dayConflicts.length ? 'style="border-color:#f09aa7;background:#fff8f9"' : ''}>
        <div class="between">
          <b>${dayLabel}</b>
          <button data-day="${d}" style="padding:2px 7px;font-size:12px">${dayConflicts.length ? '⚠ ชน ' + dayConflicts.length : totalCount ? totalCount + ' รายการ' : 'ว่าง'}</button>
        </div>
        <div style="margin-top:8px">
          ${scheduledByPlat
            .map(({ p, items }) =>
              items.length
                ? items
                    .map((it) => {
                      const hasClash = items.some(
                        (other) =>
                          other.uid !== it.uid &&
                          Math.abs((other.mins ?? 0) - (it.mins ?? 999)) <= 30,
                      )
                      return `<div class="plat-chip ${hasClash ? 'conflict' : ''}" title="${esc(it.title + ' (' + it.origin + ')')}"><svg width="14" height="14" viewBox="0 0 24 24">${logos[p]}</svg><b>${names[p]}</b> · ${fmt24(it.time)}${hasClash ? ' ⚠' : ''}</div>`
                    })
                    .join('')
                : `<span class="plat-chip empty">${names[p]}: ยังไม่ตั้ง</span>`,
            )
            .join('')}
        </div>
        ${dayConflicts.length ? `<div style="margin-top:6px"><small style="color:#a61b32"><b>⚠ เวลาซ้ำ:</b> ${esc(dayConflicts.join(' | '))}</small></div>` : ''}
      </div>`
    },
  )

  return `<article style="margin-bottom:15px">
    <div class="between">
      <div>
        <h3>เช็กคิวตั้งเวลาล่วงหน้า 3–5 วัน (ซิงก์จากทั้ง 4 แพลตฟอร์มเข้าปฏิทิน)</h3>
        <small>${
          meta?.observed
            ? 'ซิงก์ล่าสุดเมื่อ ' +
              time(meta.observed) +
              ' · พบโพสต์ที่ตั้งเวลาไว้บนแพลตฟอร์ม ' +
              ext.length +
              ' รายการ'
            : 'กดปุ่ม “ดึงคิวตั้งเวลาจากทั้ง 4 แพลตฟอร์ม” เพื่อให้ Chrome Profile 3 เข้าไปเช็ก Meta Business Suite (FB/IG), TikTok Studio และ YouTube Studio แล้วนำมาลงปฏิทินให้อัตโนมัติ'
        }</small>
      </div>
      <button class="primary" data-sync-sched>ดึงคิวตั้งเวลาจากทั้ง 4 แพลตฟอร์ม</button>
    </div>
    <div class="forecast-grid">${dayCards.join('')}</div>
  </article>`
}

function classifyPlatStatus(stCode) {
  if (['scheduled_on_platform', 'posted', 'accepted'].includes(stCode))
    return 'ok'
  if (['failed', 'missing', 'check'].includes(stCode)) return 'fail'
  if (['staged_on_platform', 'chrome_ready'].includes(stCode)) return 'wait'
  if (['cancelled'].includes(stCode)) return 'cancel'
  return 'work'
}

function jobs(one) {
  const localHtml = st.jobs
    .filter((j) => !one || j.date === st.date)
    .map((j) => {
      const activeIds = j.ids.filter((i) => j.statuses[i] !== 'cancelled')
      const okIds = activeIds.filter(
        (i) => classifyPlatStatus(j.statuses[i]) === 'ok',
      )
      const waitIds = activeIds.filter(
        (i) => classifyPlatStatus(j.statuses[i]) === 'wait',
      )
      const workIds = activeIds.filter(
        (i) => classifyPlatStatus(j.statuses[i]) === 'work',
      )
      const failIds = activeIds.filter(
        (i) => classifyPlatStatus(j.statuses[i]) === 'fail',
      )
      const allScheduled =
        activeIds.length > 0 && okIds.length === activeIds.length

      let overallBadge = ''
      if (allScheduled) {
        overallBadge = `<span class="score-pill ok">✓ ครบ ${okIds.length}/${activeIds.length} ช่อง</span>`
      } else if (failIds.length > 0) {
        overallBadge = `<span class="score-pill fail">ไม่สำเร็จ ${failIds.length} ช่อง (${failIds.map((i) => names[i]).join(', ')})</span>`
      } else if (workIds.length > 0) {
        overallBadge = `<span class="score-pill work">กำลังส่ง ${workIds.length} ช่อง…</span>`
      } else if (waitIds.length > 0) {
        overallBadge = `<span class="score-pill wait">รอกด Schedule ${waitIds.length} ช่อง</span>`
      }

      const bodyHtml = allScheduled
        ? `<div class="plat-chips">${j.ids
            .filter((i) => j.statuses[i] !== 'cancelled')
            .map(
              (i) =>
                `<span class="plat-chip-ok"><svg width="13" height="13" viewBox="0 0 24 24">${logos[i]}</svg>${names[i]} ✓${i === 2 && j.privacy ? ' (' + j.privacy + ')' : ''}</span>`,
            )
            .join('')}</div>`
        : `<div class="plat-grid">${j.ids
            .map((i) => {
              const stCode = j.statuses[i]
              const cls = classifyPlatStatus(stCode)
              const errText = j.errors?.[i]
              const shortLabel =
                cls === 'ok'
                  ? 'ตั้งเวลาแล้ว ✓'
                  : cls === 'fail'
                    ? 'ไม่สำเร็จ'
                    : cls === 'wait'
                      ? 'รอกดยืนยัน'
                      : cls === 'cancel'
                        ? 'ยกเลิกแล้ว'
                        : 'กำลังส่ง…'
              const conflictHtml =
                stCode !== 'cancelled'
                  ? itemConflictsBadge(
                      j.date,
                      j.time,
                      i,
                      'job:' + (j.id || j.title) + ':' + i,
                      j.id,
                    )
                  : ''
              return `<div class="plat-status-row ${cls}">
                <div class="between">
                  <span>${brand(i)}</span>
                  <span class="score-pill ${cls}" style="margin:0">${shortLabel}${i === 2 && j.privacy ? ' · ' + j.privacy : ''}</span>
                </div>
                ${conflictHtml ? `<div>${conflictHtml}</div>` : ''}
                ${errText ? `<div class="plat-err">${esc(errText)}</div>` : ''}
                ${
                  cls !== 'ok' && cls !== 'cancel'
                    ? `<div class="flex" style="gap:5px;flex-wrap:wrap">
                        ${
                          j.id && j.hasFile
                            ? `<button style="background:#fff;border:1px solid var(--line);padding:4px 8px;font-size:12px" data-chrome-pub="${j.id}" data-idx="${i}">${cls === 'fail' ? 'ลองส่งใหม่ ↻' : 'เปิดแท็บซ้ำ ↗'}</button>`
                            : ''
                        }
                        ${
                          j.id
                            ? `<button style="background:#dff5eb;color:#086644;padding:4px 8px;font-size:12px" data-mark-posted="${j.id}" data-idx="${i}">สำเร็จ ✓</button>`
                            : ''
                        }
                        ${
                          j.id && cls === 'wait'
                            ? `<button class="danger" style="background:#ffe6ea;padding:4px 8px;font-size:12px" data-mark-failed="${j.id}" data-idx="${i}">ไม่สำเร็จ</button>`
                            : ''
                        }
                        ${
                          j.id
                            ? `<button style="padding:4px 8px;font-size:12px" data-cancel="${j.id}" data-idx="${i}">ยกเลิก</button>`
                            : ''
                        }
                      </div>`
                    : ''
                }
              </div>`
            })
            .join('')}</div>`

      return `
    <div class="job">
      <div class="between">
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px">
          <span class="job-time-pill">${one ? '' : short(j.date) + ' '}${fmt24(j.time)}</span>
          <b>${esc(j.title)}</b>
          ${overallBadge}
        </div>
        <div class="flex">
          ${
            j.id && failIds.length > 0 && j.hasFile
              ? `<button class="primary" style="padding:5px 10px;font-size:12px;background:#b91c38" data-retry-failed="${j.id}">ส่งใหม่ ${failIds.length} ช่อง ↻</button>`
              : ''
          }
          ${
            j.id && waitIds.length > 0
              ? `<button class="primary" style="padding:5px 10px;font-size:12px" data-confirm-staged="${j.id}">ยืนยันเสร็จแล้ว (${waitIds.length}) ✓</button>`
              : ''
          }
          ${
            j.id
              ? `<button style="padding:4px 9px;font-size:12px" data-edit-time="${j.id}">แก้วันเวลา</button>`
              : ''
          }
          ${
            j.id && j.hasFile
              ? `<a href="/files/${j.id}" style="font-size:12px">MP4</a>`
              : ''
          }
          ${j.id ? `<button class="danger" style="padding:4px 9px;font-size:12px" data-del-job="${j.id}">ลบ</button>` : ''}
        </div>
      </div>
      ${
        st.editTimeJobId === j.id
          ? (() => {
              const [curH = '18', curM = '00'] = String(j.time || '18:00').split(':')
              return `<div class="ext-row" style="margin-top:8px;background:#f4f8ff;border-color:#bfd5fc;flex-wrap:wrap">
                <div class="flex" style="gap:6px;flex-wrap:wrap;align-items:center">
                  <small><b>แก้วันเวลา (24 ชม.):</b></small>
                  <input type="date" id="resched-date-${j.id}" min="${today}" value="${j.date}" style="padding:4px 8px;border:1px solid var(--line);border-radius:7px" />
                  <select id="resched-hour-${j.id}" style="padding:4px 6px;border:1px solid var(--line);border-radius:7px">
                    ${Array.from({ length: 24 }, (_, h) => String(h).padStart(2, '0'))
                      .map((hh) => `<option value="${hh}" ${hh === curH ? 'selected' : ''}>${hh}</option>`)
                      .join('')}
                  </select>
                  <span>:</span>
                  <select id="resched-min-${j.id}" style="padding:4px 6px;border:1px solid var(--line);border-radius:7px">
                    ${['00', '15', '30', '45']
                      .map((mm) => `<option value="${mm}" ${mm === curM ? 'selected' : ''}>${mm}</option>`)
                      .join('')}
                  </select>
                </div>
                <div class="flex" style="gap:6px;flex-wrap:wrap">
                  <button style="padding:5px 10px;font-size:12px" data-save-resched="${j.id}">บันทึกเวลา</button>
                  ${
                    j.hasFile
                      ? `<button class="primary" style="padding:5px 10px;font-size:12px" data-save-repub="${j.id}">บันทึก + ส่งตั้งเวลาใหม่ ↻</button>`
                      : ''
                  }
                  <button style="padding:5px 8px;font-size:12px" data-cancel-resched>ปิด</button>
                </div>
              </div>`
            })()
          : ''
      }
      ${bodyHtml}
    </div>`
    })
    .join('')
  const extHtml = renderExternalScheduledRows(one)
  return (
    localHtml + extHtml ||
    '<small>ไม่มีคิวโพสต์ทั้งบนแพลตฟอร์มและในแอปสำหรับวันที่เลือก</small>'
  )
}
function scanInfo() {
  return (state.scans || [])
    .map(
      (
        s,
      ) => `<div class="row">${brand(s.i)}<div class="stretch">${link(s.url, esc(s.name || 'เปิดช่อง') + ' ↗')} · ${time(s.observed)}<small>${s.error ? 'อ่านไม่สำเร็จ ตรวจการเข้าสู่ระบบ' : s.found ? 'ดึงยอดวิวแล้ว ' + s.found + ' คลิป' : 'ไม่พบยอดวิวรอบนี้ · คงข้อมูลเดิม'}</small></div>
  <div><b>${s.followersEstimate ? '≈ ' : ''}${fmt(s.followers)}</b><small>ผู้ติดตาม</small></div>
  <div><b>${s.postsEstimate ? '≈ ' : ''}${fmt(s.posts)}</b><small>โพสต์</small></div></div>`,
    )
    .join('')
}

function cards() {
  if (state.demo && !state.realData) return demoCards()
  return (
    '<div class="cards">' +
    names
      .map((n, i) => {
        const c = state.channels[i]
        const platClips = state.clips
          .filter((cl) => cl.i === i)
          .slice(0, 7)
          .map((cl) => cl.views || 0)
          .reverse()
        return (
          '<article>' +
          brand(i).replace('</span>', spark(i, platClips.length >= 2 ? platClips : [0, 0]) + '</span>') +
          '<small>' +
          (c?.url ? link(c.url, esc(c.name || n) + ' ↗') : esc(c?.name || 'ยังไม่ซิงก์')) +
          '</small><div class="num">' +
          (c?.followersEstimate ? '≈ ' : '') +
          fmt(c?.followers) +
          '</div><div class="growth"><span class="gain">ผู้ติดตาม</span><small>' +
          (c?.followersAt || c?.updated
            ? 'อัปเดต ' + time(c.followersAt || c.updated)
            : c?.clipCount
              ? 'ดึงแล้ว ' + c.clipCount + ' คลิป'
              : 'รอซิงก์') +
          '</small></div><div class="foot"><div><small>โพสต์</small><b>' +
          fmt(c?.posts) +
          '</b></div><div><small>วิวรวม</small><b title="' +
          fmt(c?.views) +
          ' วิว">' +
          (c?.viewsEstimate ? '≈ ' : '') +
          compactFmt(c?.views) +
          '</b></div></div></article>'
        )
      })
      .join('') +
    '</div>'
  )
}

function chart() {
  if (state.demo && !state.realData) return demoChart()
  const metricOptions = [
    'ยอดวิวรวมทั้งช่อง',
    'ผู้ติดตาม',
    'จำนวนโพสต์',
    'กราฟเทียบ 7 คลิปล่าสุด',
  ]
  if (st.metric === 3 || st.metric === 0 && st.page === 0) {
    // On overview (metric 0 default) or when selecting line chart, show interactive multi-platform comparison + bar breakdown
  }
  const key = ['views', 'followers', 'posts'][st.metric] || 'views'
  const max = Math.max(1, ...state.channels.map((c) => c?.[key] || 0))
  const totalAll = state.channels.reduce((sum, c) => sum + (c?.[key] || 0), 0)
  return `<article><div class="between"><h3>เปรียบเทียบทั้ง 4 แพลตฟอร์ม</h3><select aria-label="สถิติที่เปรียบเทียบ" id="wdmetric">${metricOptions
    .map(
      (opt, idx) =>
        `<option ${st.metric === idx ? 'selected' : ''}>${opt}</option>`,
    )
    .join('')}</select></div>
    ${
      st.metric === 3
        ? `<div class="legend">${names
            .map(
              (n, i) =>
                `<span><i class="key" style="background:${colors[i]}"></i>${n}</span>`,
            )
            .join('')}</div><div id="wdchart"></div><div class="between" id="wdvalues"></div>`
        : `<div style="margin:12px 0 6px"><small>รวมทั้ง 4 ช่อง: <b>${fmt(totalAll)}</b></small></div>${names
            .map((n, i) => {
              const value = state.channels[i]?.[key]
              return `<div class="between">${brand(i)}<b>${fmt(value)}</b></div><div class="meter"><div style="background:${colors[i]};width:${Math.max(value ? 2 : 0, (100 * (value || 0)) / max)}%"></div></div>`
            })
            .join('')}<div class="legend" style="margin-top:14px">${names
            .map(
              (n, i) =>
                `<span><i class="key" style="background:${colors[i]}"></i>${n} (7 คลิปล่าสุด)</span>`,
            )
            .join('')}</div><div id="wdchart"></div><div class="between" id="wdvalues"></div>`
    }</article>`
}

function platformPills(activeVal, attrName) {
  const countsByPlat = [0, 1, 2, 3].map(
    (i) => state.clips.filter((c) => c.i === i).length,
  )
  return `<div class="flex" style="margin:10px 0"><button data-${attrName}="-1" class="${activeVal === -1 ? 'primary' : ''}" style="padding:5px 11px">ทุกช่อง (${state.clips.length})</button>${names
    .map(
      (n, i) =>
        `<button data-${attrName}="${i}" class="${activeVal === i ? 'primary' : ''}" style="padding:5px 11px">${n} (${countsByPlat[i]})</button>`,
    )
    .join('')}</div>`
}

function table(limitRows) {
  const filtered = state.clips.filter((c) => {
    if (limitRows) return true
    if (st.platFilter !== -1 && c.i !== st.platFilter) return false
    if (
      st.clipSearch &&
      !(c.title || '').toLowerCase().includes(st.clipSearch.toLowerCase())
    )
      return false
    return true
  })
  const sorted = [...filtered].sort((a, b) =>
    !limitRows && st.sortViews ? (b.views || 0) - (a.views || 0) : 0,
  )
  const cap = limitRows || st.clipLimit
  const shown = sorted.slice(0, cap)
  const pendingCommentsTotal = state.clips.reduce(
    (n, c) => n + c.comments.length,
    0,
  )
  return `<article><div class="between"><h3>${limitRows ? 'คลิปล่าสุดจากทั้ง 4 ช่อง' : 'คลังคลิปทั้งหมด (' + filtered.length + ' คลิป)'}</h3><div class="flex">${
    !limitRows
      ? `<input id="wdsearch" placeholder="ค้นหาชื่อคลิป…" value="${esc(st.clipSearch)}" style="width:180px"><button data-sortviews>${st.sortViews ? 'เรียง: วิวสูงสุด ↓' : 'เรียง: ล่าสุด ↓'}</button>`
      : ''
  }<button data-go="3">${icon('chat', 16)} คอมเมนต์รอตอบ (${pendingCommentsTotal})</button>${limitRows ? '<button data-go="2">ดูทุกคลิป (' + state.clips.length + ') →</button>' : ''}</div></div>
  ${!limitRows ? platformPills(st.platFilter, 'plat') : ''}
  <div class="clip muted"><span>ชื่อคลิป</span><span>ช่องทาง</span><span>ยอดวิว</span><span>คอมเมนต์</span></div>
  ${
    shown
      .map((c) => {
        const origIdx = state.clips.indexOf(c)
        const badgeText = c.comments.length
          ? 'รอตอบ ' + c.comments.length
          : c.incomplete && c.commentsTotal
            ? c.commentsTotal + ' คอมเมนต์ ↗'
            : 'ไม่มีค้าง'
        return `<div class="clip"><div class="flex">${state.demo && !state.realData ? '<span class="thumb"></span>' : ''}<div class="stretch">${link(c.url, esc(c.title))}</div></div>${brand(c.i)}<b>${c.estimate ? '≈ ' : ''}${fmt(c.views)}</b><button class="${c.comments.length || c.incomplete ? 'unknown' : ''}" data-comments="${origIdx}">${badgeText}</button></div>`
      })
      .join('') || '<small style="display:block;padding:12px 0">ไม่พบคลิปตามเงื่อนไขที่เลือก</small>'
  }
  ${!limitRows && sorted.length > cap ? `<div style="margin-top:12px;text-align:center"><button class="primary" data-moreclips>แสดงเพิ่ม (${sorted.length - cap} คลิปที่เหลือ)</button></div>` : ''}</article>`
}

function inbox() {
  const actionable = state.clips
    .map((c, k) => ({ c, k }))
    .filter(({ c, k }) => {
      if (st.filter !== -1) return st.filter === k
      if (st.commentFilter !== -1 && c.i !== st.commentFilter) return false
      return c.comments.length > 0 || (c.incomplete && (c.commentsTotal || 0) > 0)
    })
  const withDirectComments = actionable.filter(({ c }) => c.comments.length > 0)
  const withExternalOnly = actionable.filter(
    ({ c }) => !c.comments.length && c.incomplete && (c.commentsTotal || 0) > 0,
  )

  return (
    `<article><div class="between"><h3>คอมเมนต์ที่ยังไม่ได้ตอบ (${state.clips.reduce((n, c) => n + c.comments.length, 0)} รายการ · คลิปที่มีคอมเมนต์รอตรวจ ${withExternalOnly.length} คลิป)</h3><div class="flex">${st.filter !== -1 ? '<button data-clearfilter>แสดงทุกคลิป</button>' : ''}<button data-refresh-yt>ซิงก์คอมเมนต์ YouTube ล่าสุด</button></div></div>` +
    (st.filter === -1
      ? `<div class="flex" style="margin:10px 0"><button data-cplat="-1" class="${st.commentFilter === -1 ? 'primary' : ''}" style="padding:5px 11px">ทุกช่อง</button>${names
          .map(
            (n, i) =>
              `<button data-cplat="${i}" class="${st.commentFilter === i ? 'primary' : ''}" style="padding:5px 11px">${n}</button>`,
          )
          .join('')}</div>`
      : '') +
    (withDirectComments.length
      ? withDirectComments
          .map(
            ({ c, k }) => `<div class="row"><div class="stretch comment"><b>${brand(c.i)} · ${link(c.url, esc(c.title))}</b>
    ${c.comments
      .map(
        (a, n) =>
          `<div class="bar" style="margin:8px 0"><small><b>${esc(a.author || 'ผู้ชม')}</b></small><p style="margin:4px 0 8px">${esc(a.text || '(คอมเมนต์สติกเกอร์ / อิโมจิ)')}</p>${
            a.canReply
              ? `<form class="flex" data-comment="${k}:${n}"><input class="stretch" aria-label="คำตอบ" placeholder="เขียนคำตอบ (เปิดตอบใน Chrome Profile 3)…" required maxlength="1000"><button class="primary">${state.demo && !state.realData ? 'จำลองตอบ' : 'ตอบกลับ'}</button></form>`
              : ''
          }</div>`,
      )
      .join('')}</div>
    ${c.url ? link(c.url, 'เปิดคลิป ↗') : '<small>คลิปตัวอย่าง</small>'}</div>`,
          )
          .join('')
      : '<p><small>ไม่มีคอมเมนต์ข้อความที่ค้างในรายการนี้</small></p>') +
    (withExternalOnly.length
      ? `<h3 style="margin-top:18px">คลิปที่มีคอมเมนต์บนแพลตฟอร์ม (กดเปิดคลิปหรือใช้ส่วนขยายกด “อ่านยอด + เช็กคอมเมนต์ล่าสุด”)</h3>` +
        withExternalOnly
          .map(
            ({ c }) =>
              `<div class="row">${brand(c.i)}<div class="stretch">${link(c.url, esc(c.title))}<small>พบ ${fmt(c.commentsTotal)} คอมเมนต์ · ${fmt(c.views)} วิว</small></div>${link(c.url, 'เปิดคลิปตอบคอมเมนต์ ↗')}</div>`,
          )
          .join('')
      : '') +
    '</article>'
  )
}

function renderPhoneCard(i, data) {
  const handles = [
    state.channels?.[0]?.name || 'WangLaaa',
    state.channels?.[1]?.name || '@wang.laaa',
    state.channels?.[2]?.name || 'ว่างล้าาา WangLaaa',
    state.channels?.[3]?.name || '@wang.laaa',
  ]
  const surfaceLabels = [
    'Facebook Reels',
    'TikTok For You',
    'YouTube Shorts',
    'Instagram Reels',
  ]
  const titleText = (data.title || '').trim() || 'ตัวอย่างชื่อคลิปของคุณ'
  const captionText =
    (data.caption || '').trim() || '#ว่างล้าาา #WangLaaa'
  const whenText = data.instant
    ? 'ลงทันที (โหมดพรีวิว)'
    : short(data.date || st.date) + ' · ' + fmt24(data.time || '18:00')
  const ytBadge =
    i === 2 && data.privacy
      ? ' · ' +
        ({ public: 'สาธารณะ', unlisted: 'ไม่แสดงในรายการ', private: 'ส่วนตัว' }[
          data.privacy
        ] || data.privacy)
      : ''
  return `<div class="phone" data-phone="${i}">
    ${
      data.videoSrc
        ? `<video src="${esc(data.videoSrc)}" muted loop playsinline autoplay></video>`
        : `<div class="phone-empty"><div><div style="margin-bottom:8px;opacity:.85">${icon('video', 30)}</div>เลือกไฟล์ MP4 ด้านบน<br>หรือกด “โหลดคลิปตัวอย่างทดสอบ”<br>เพื่อดูวิดีโอจริงในกรอบมือถือ</div></div>`
    }
    <div class="phone-top">
      <span class="brand" style="color:#fff"><svg width="18" height="18" viewBox="0 0 24 24">${logos[i]}</svg>${surfaceLabels[i]}</span>
      <span class="phone-pill">${esc(whenText + ytBadge)}</span>
    </div>
    <div class="phone-bottom">
      <div>
        <div class="phone-author">${esc(handles[i])}</div>
        <div class="phone-title">${esc(titleText)}</div>
        <div class="phone-caption">${esc(captionText)}</div>
      </div>
      <div class="phone-actions">
        <div><span class="phone-dot">♥</span><span>ถูกใจ</span></div>
        <div><span class="phone-dot">💬</span><span>เมนต์</span></div>
        <div><span class="phone-dot">↗</span><span>แชร์</span></div>
      </div>
    </div>
  </div>`
}

function renderPreviewDeck(data) {
  const activeIds = data.ids?.length ? data.ids : [0, 1, 2, 3]
  const visibleIds =
    st.previewPlat === -1 || !activeIds.includes(st.previewPlat)
      ? activeIds
      : [st.previewPlat]
  return `<div class="preview-tabs">
      <button type="button" data-pplat="-1" class="${st.previewPlat === -1 ? 'active' : ''}">เทียบครบทุกช่องที่เลือก (${activeIds.length})</button>
      ${activeIds
        .map(
          (i) =>
            `<button type="button" data-pplat="${i}" class="${st.previewPlat === i ? 'active' : ''}">${names[i]}</button>`,
        )
        .join('')}
    </div>
    <div class="phone-grid">
      ${visibleIds.map((i) => renderPhoneCard(i, data)).join('')}
    </div>`
}

function hourOptions(selected = '18') {
  return Array.from({ length: 24 }, (_, h) => {
    const v = pad(h)
    return `<option value="${v}" ${v === selected ? 'selected' : ''}>${v}</option>`
  }).join('')
}

function minuteOptions15(selected = '00') {
  return ['00', '15', '30', '45']
    .map(
      (v) =>
        `<option value="${v}" ${v === selected ? 'selected' : ''}>${v}</option>`,
    )
    .join('')
}

function nextValidSlot25Min() {
  // Minimum 25 minutes ahead, rounded UP to the next 15-minute mark in Thailand time (+07:00)
  const slotMs = 15 * 60 * 1000
  const minTarget = Date.now() + 26 * 60 * 1000
  const rounded = Math.ceil(minTarget / slotMs) * slotMs
  const thaiIso = new Date(rounded + 25200000).toISOString()
  return {
    date: thaiIso.slice(0, 10),
    hour: thaiIso.slice(11, 13),
    minute: thaiIso.slice(14, 16),
  }
}

function compose() {
  const minSlot = nextValidSlot25Min()
  const initialDate = st.date < minSlot.date ? minSlot.date : st.date
  const initialHour = initialDate === minSlot.date ? minSlot.hour : '18'
  const initialMinute = initialDate === minSlot.date ? minSlot.minute : '00'
  const reelTargets = [
    ['Facebook Reels', 'ตั้งเวลาผ่าน Meta Business Suite (รวมแท็บเดียวกับ IG)'],
    ['TikTok Studio', 'ตั้งเวลาบน tiktok.com/tiktokstudio/upload (9:16)'],
    ['YouTube Shorts', 'ตั้งเวลาบน studio.youtube.com · เติม #Shorts (9:16)'],
    ['Instagram Reels', 'ตั้งเวลาผ่าน Meta Business Suite (รวมแท็บเดียวกับ FB)'],
  ]
  return `<form id="compose"><div class="cols"><article class="fields">
    <div class="between"><h3>1. วิดีโอ Reels แนวตั้ง (9:16) &amp; ข้อความ</h3><button type="button" data-load-sample style="background:var(--wash);padding:6px 10px">โหลดคลิปตัวอย่าง Reels 9:16</button></div>
    <label>เลือกไฟล์ MP4 แนวตั้ง (แนะนำ 1080×1920 หรือ 720×1280 · สูงสุด 512 MB)<input type="file" name="file" required accept="video/mp4,.mp4"></label>
    <div id="reel-check"></div>
    <video id="reel-mini" hidden muted playsinline controls style="max-height:200px;aspect-ratio:9/16;width:auto;margin:0 auto"></video>
    <label>ชื่อคลิป / หัวข้อหลัก (ใช้เป็น Title บน YouTube Shorts และบรรทัดแรกของแคปชัน)<input name="title" maxlength="100" required placeholder="เช่น ปล่อยดิวะ ถุงที่ 20"></label>
    <label>แคปชันและแฮชแท็กกลาง (ใช้ร่วมกันทุกช่อง)<textarea name="caption" rows="3" maxlength="2000" placeholder="#ปล่อยปลา #ว่างล้าาา #WangLaaa"></textarea></label>
    <div>
      <button type="button" data-toggle-overrides style="background:var(--wash);padding:6px 11px;font-size:12.5px">
        ${st.customCaptionsOpen ? '▾ ซ่อนช่องปรับข้อความแยกแพลตฟอร์ม' : '▸ ปรับข้อความ / ลิงก์ Shopee แยกเฉพาะบางช่อง (ทางเลือกเสริม)'}
      </button>
      <div id="caption-overrides" ${st.customCaptionsOpen ? '' : 'hidden'} style="margin-top:10px;display:${st.customCaptionsOpen ? 'grid' : 'none'};gap:8px;padding:12px;background:var(--bg);border-radius:10px;border:1px solid var(--line)">
        <small>หากช่องไหนเว้นว่างไว้ ระบบจะใช้ “ชื่อคลิป + แคปชันกลาง” ด้านบนให้อัตโนมัติ (ใน Meta Business Suite หากเลือกทั้ง FB+IG จะใช้ข้อความของ Facebook เป็นหลัก)</small>
        <label><small><b>Facebook Reels</b> (เช่น ใส่ลิงก์ Shopee เพิ่ม)</small><textarea name="cap_0" rows="2" maxlength="2200" placeholder="เว้นว่างไว้เพื่อใช้แคปชันกลาง…"></textarea></label>
        <label><small><b>TikTok</b> (แคปชันเฉพาะ TikTok)</small><textarea name="cap_1" rows="2" maxlength="2200" placeholder="เว้นว่างไว้เพื่อใช้แคปชันกลาง…"></textarea></label>
        <label><small><b>YouTube Shorts</b> (คำอธิบาย Description แยกจาก Title)</small><textarea name="cap_2" rows="2" maxlength="2200" placeholder="เว้นว่างไว้เพื่อใช้แคปชันกลาง…"></textarea></label>
        <label><small><b>Instagram Reels</b> (ใช้เมื่อโพสต์เฉพาะ IG เดี่ยวๆ)</small><textarea name="cap_3" rows="2" maxlength="2200" placeholder="เว้นว่างไว้เพื่อใช้แคปชันกลาง…"></textarea></label>
      </div>
    </div>
    <div><small style="margin-bottom:4px">เลือกแพลตฟอร์มที่จะส่งขึ้นไปตั้งเวลา (FB + IG รวบเหลือแท็บ Meta แท็บเดียว):</small>
    ${names
      .map(
        (n, i) =>
          `<label class="row"><input type="checkbox" name="dest" value="${i}" checked>${brand(i)}<small style="margin-left:auto">${reelTargets[i][1]}</small></label>`,
      )
      .join('')}</div>
    </article><article><div class="fields"><h3>2. ตั้งเวลาไว้บนตัวแพลตฟอร์มเลย (ไม่ต้องเปิดคอมรอ)</h3>
    <label>วันที่ให้แพลตฟอร์มเผยแพร่<input type="date" name="date" required min="${minSlot.date}" value="${initialDate}"></label>
    <div>
      <span>เวลาไทย (24 ชั่วโมง · ล็อกทุก 15 นาทีให้ตรงกันเป๊ะทั้ง 4 แพลตฟอร์ม)</span>
      <div class="time24">
        <select name="hour" aria-label="ชั่วโมง (00-23)">${hourOptions(initialHour)}</select>
        <b>:</b>
        <select name="minute" aria-label="นาที (00, 15, 30, 45)">${minuteOptions15(initialMinute)}</select>
        <span>น.</span>
      </div>
      <small id="lead-hint" style="margin-top:4px"></small>
      <div id="conflict-alert"></div>
      <input type="hidden" name="time" value="${initialHour}:${initialMinute}">
    </div>
    <label>การมองเห็นบน YouTube Shorts เมื่อถึงเวลา<select name="privacy"><option value="public">สาธารณะ (Public)</option><option value="unlisted">ไม่แสดงในรายการ (Unlisted)</option><option value="private">ส่วนตัว (Private)</option></select></label>
    <div class="bar" style="background:var(--bg);border:1px solid var(--line);margin:4px 0">
      <label style="display:flex;gap:9px;align-items:flex-start;cursor:pointer">
        <input type="checkbox" name="autoConfirm" style="margin-top:3px">
        <span><b>กดยืนยันปุ่ม “กำหนดเวลา (Schedule)” ขั้นสุดท้ายให้อัตโนมัติเลย</b><small style="margin-top:2px">หากไม่ติ๊ก (ค่าเริ่มต้นที่แนะนำ): ระบบจะอัปโหลดไฟล์ MP4 + กรอกแคปชัน + ตั้งวันที่และเวลา 24 ชม. ให้ครบทุกช่อง แล้ว<b>หยุดค้างไว้หน้าสุดท้าย</b>ให้คุณตรวจเช็กและกดปุ่ม Schedule เอง</small></span>
      </label>
    </div>
    </div><div class="bar" id="summary"></div>
    <small>พอกดส่งปุ๊บ ระบบจะเปิดแค่ <b>สูงสุด 3 แท็บ</b> (Meta Business Suite สำหรับ FB+IG, TikTok Studio และ YouTube Studio) ไปตั้งเวลาทิ้งไว้บนเซิร์ฟเวอร์ของแพลตฟอร์มทันที ตั้งเสร็จปิดคอมได้เลย และเมื่อตั้งครบแล้วระบบจะ<b>ลบไฟล์ .mp4 ชั่วคราวในเครื่องทิ้งให้อัตโนมัติ</b></small>
    <div class="flex" style="margin-top:12px">
      <button class="primary" type="submit" id="btn-stage-app" style="width:100%"></button>
    </div>
    </article></div></form>`
}
function inspectVideoFile(srcUrl) {
  st.videoMeta = null
  const v = document.createElement('video')
  v.preload = 'metadata'
  v.onloadedmetadata = () => {
    const w = v.videoWidth || 0
    const h = v.videoHeight || 0
    const dur = Math.round(v.duration || 0)
    st.videoMeta = { w, h, dur, vertical: h > w }
    renderReelCheck()
  }
  v.src = srcUrl
}
function renderReelCheck() {
  const el = q('#reel-check')
  const mini = q('#reel-mini')
  if (mini) {
    if (preview) {
      if (mini.getAttribute('src') !== preview) mini.src = preview
      mini.hidden = false
    } else {
      mini.hidden = true
    }
  }
  if (!el) return
  if (!st.videoMeta) {
    el.innerHTML = preview
      ? '<small>กำลังตรวจสัดส่วนวิดีโอ Reels…</small>'
      : '<small>รองรับไฟล์แนวตั้ง 9:16 สำหรับ Facebook Reels, TikTok, YouTube Shorts และ Instagram Reels</small>'
    return
  }
  const { w, h, dur, vertical } = st.videoMeta
  el.innerHTML = vertical
    ? `<span class="reel-badge">✓ แนวตั้ง Reels 9:16 (${w}×${h}px · ${dur} วินาที) พร้อมส่งเข้าทั้ง 4 แอป</span>`
    : `<span class="reel-badge warn">⚠ ไฟล์นี้เป็นแนวนอน/จัตุรัส (${w}×${h}px) แนะนำใช้ไฟล์แนวตั้ง 9:16 เพื่อให้แสดงเต็มจอ Reels</span>`
}
function targets(f) {
  return [...f.querySelectorAll('[name=dest]:checked')].map((el) =>
    Number(el.value),
  )
}
function updateLivePreview() {
  const f = q('#compose')
  const host = q('#live-preview')
  if (!f || !host) return
  const e = f.elements
  const hh = e.hour?.value || '18'
  const mm = e.minute?.value || '00'
  if (e.time) e.time.value = hh + ':' + mm
  const ids = targets(f)
  // Check if video element already uses same src to avoid restarting video playback on typing
  const existingVideos = [...host.querySelectorAll('video')]
  const currentSrc = existingVideos[0]?.getAttribute('src') || ''
  const nextData = {
    ids,
    title: e.title?.value || '',
    caption: e.caption?.value || '',
    instant: !!e.instant?.checked,
    date: e.date?.value || st.date,
    time: hh + ':' + mm,
    privacy: e.privacy?.value || 'public',
    videoSrc: preview || '',
  }
  const activeIds = ids.length ? ids : [0, 1, 2, 3]
  const visibleIds =
    st.previewPlat === -1 || !activeIds.includes(st.previewPlat)
      ? activeIds
      : [st.previewPlat]
  const renderedPhones = [...host.querySelectorAll('.phone')].map((el) =>
    Number(el.dataset.phone),
  )
  if (
    preview &&
    currentSrc === preview &&
    JSON.stringify(renderedPhones) === JSON.stringify(visibleIds)
  ) {
    // Fast text-only update so video keeps playing smoothly while typing
    const whenText = nextData.instant
      ? 'ลงทันที (โหมดพรีวิว)'
      : short(nextData.date) + ' · ' + fmt24(nextData.time)
    host.querySelectorAll('.phone').forEach((card) => {
      const pIdx = Number(card.dataset.phone)
      const ytBadge =
        pIdx === 2 && nextData.privacy
          ? ' · ' +
            ({
              public: 'สาธารณะ',
              unlisted: 'ไม่แสดงในรายการ',
              private: 'ส่วนตัว',
            }[nextData.privacy] || nextData.privacy)
          : ''
      const pill = card.querySelector('.phone-pill')
      const tEl = card.querySelector('.phone-title')
      const cEl = card.querySelector('.phone-caption')
      if (pill) pill.textContent = whenText + ytBadge
      if (tEl)
        tEl.textContent = nextData.title.trim() || 'ตัวอย่างชื่อคลิปของคุณ'
      if (cEl)
        cEl.textContent = nextData.caption.trim() || '#ว่างล้าาา #WangLaaa'
    })
    return
  }
  host.innerHTML = renderPreviewDeck(nextData)
}
function summary() {
  const f = q('#compose')
  if (!f) return
  const ids = targets(f),
    e = f.elements
  const hh = e.hour?.value || '18'
  const mm = e.minute?.value || '00'
  if (e.time) e.time.value = hh + ':' + mm
  e.privacy.parentElement.hidden = !ids.includes(2)

  const chosenWhen = (e.date?.value || st.date) + 'T' + hh + ':' + mm
  const dueMs = Date.parse(chosenWhen + ':00+07:00')
  const leadMinutes = Math.round((dueMs - Date.now()) / 60000)
  const validLead = Number.isFinite(dueMs) && leadMinutes >= 25
  const hintEl = q('#lead-hint')
  if (hintEl) {
    if (validLead) {
      const hrs = Math.floor(leadMinutes / 60)
      const mins = leadMinutes % 60
      hintEl.className = ''
      hintEl.textContent =
        '✓ ห่างจากตอนนี้ ' +
        (hrs > 0 ? hrs + ' ชม. ' : '') +
        mins +
        ' นาที (ผ่านเกณฑ์ขั้นต่ำ 25 นาทีของทุกแพลตฟอร์ม)'
    } else {
      const next = nextValidSlot25Min()
      hintEl.className = 'warn'
      hintEl.textContent = `⚠ ต้องตั้งล่วงหน้าอย่างน้อย 25 นาที (เวลาเร็วสุดที่ตั้งได้คือ ${short(next.date)} ${next.hour}:${next.minute} น.)`
    }
  }

  const tabCount =
    (ids.includes(0) || ids.includes(3) ? 1 : 0) +
    (ids.includes(1) ? 1 : 0) +
    (ids.includes(2) ? 1 : 0)
  const selectedNames = ids.map((i) => reelPlatformNames[i]).join(', ') || '—'
  const chosenDate = e.date?.value || st.date
  const chosenTime = hh + ':' + mm
  const timeSummary = short(chosenDate) + ' เวลา ' + fmt24(chosenTime)
  const autoConfirm = !!e.autoConfirm?.checked

  // Live schedule collision detection
  const { conflicts, sameDayOthers } = findScheduleConflicts(
    chosenDate,
    chosenTime,
    ids,
  )
  const conflictBox = q('#conflict-alert')
  if (conflictBox) {
    if (conflicts.length) {
      conflictBox.innerHTML = `<div class="conflict-box">
        <b>⚠ แจ้งเตือนคิวชนเวลา! พบ ${conflicts.length} รายการซ้ำในช่วงเวลานี้:</b>
        ${conflicts
          .map(
            (c) => `<div class="conflict-item">
            <div class="between">
              <span>${brand(c.i)} · ซ้ำกับคลิป <b>“${esc(c.title)}”</b></span>
              <span class="conflict-badge">${c.exact ? 'เวลาตรงกันเป๊ะ ' + fmt24(c.time) : 'ห่างกันแค่ ' + c.diff + ' นาที (' + fmt24(c.time) + ')'}</span>
            </div>
            <small style="margin-top:3px">${esc(c.origin)}${c.url ? ' · ' + link(c.url, 'เปิดดูคิวเดิม ↗') : ''}</small>
          </div>`,
          )
          .join('')}
        <div class="flex" style="margin-top:9px">
          <button type="button" data-shift-free-slot style="background:#9e142c;color:#fff;padding:5px 11px;font-size:12px">เลื่อนไปเวลาว่างถัดไปให้อัตโนมัติ</button>
          <button type="button" data-uncheck-conflicted style="background:#fff;border:1px solid #e08b99;color:#8f1429;padding:5px 10px;font-size:12px">เอาช่องที่เวลาชนออก</button>
        </div>
      </div>`
    } else if (sameDayOthers.length) {
      conflictBox.innerHTML = `<div class="sameday-box">
        <b>คิวอื่นที่มีในวันที่ ${short(chosenDate)} (เวลาไม่ชนกัน):</b>
        <div style="margin-top:4px">${sameDayOthers
          .map(
            (o) =>
              `<span class="plat-chip"><svg width="13" height="13" viewBox="0 0 24 24">${logos[o.i]}</svg><b>${names[o.i]}</b> ${fmt24(o.time)} · “${esc(o.title.slice(0, 32))}”</span>`,
          )
          .join('')}</div>
      </div>`
    } else {
      conflictBox.innerHTML = ''
    }
  }

  q('#summary').innerHTML =
    '<b>ตั้งเวลาจริงบนแพลตฟอร์ม (' +
    tabCount +
    ' แท็บ สำหรับ ' +
    ids.length +
    ' ช่อง)</b> · ' +
    selectedNames +
    '<div><small>กำหนดเผยแพร่: <b>' +
    timeSummary +
    '</b> · โหมด: <b>' +
    (autoConfirm
      ? 'กดยืนยันตั้งเวลา (Schedule) อัตโนมัติ 100%'
      : 'พรีวิว + กรอกวันเวลาครบ แล้วหยุดรอให้คุณกดยืนยันเอง') +
    '</b></small></div>'

  const stageBtn = q('#btn-stage-app')
  if (stageBtn) {
    stageBtn.disabled = !ids.length || !validLead
    stageBtn.textContent = autoConfirm
      ? `ส่งขึ้นไปตั้งเวลาอัตโนมัติ (${hh}:${mm} น. · ${ids.length} แพลตฟอร์ม) ↗`
      : `ส่งคลิปไปกรอกตั้งเวลา & พรีวิวบนแพลตฟอร์ม (${hh}:${mm} น. · ${tabCount} แท็บ) ↗`
  }
  renderReelCheck()
}
function importedSummary() {
  if (!state.imports.length) return ''
  const rows = names.map((n, i) => {
    const clips = state.imports.filter((c) => c.i === i)
    return {
      i,
      total: clips.reduce((sum, c) => sum + c.views, 0),
      count: clips.length,
      estimate: clips.some((c) => c.estimate),
    }
  })
  const max = Math.max(1, ...rows.map((r) => r.total))
  return (
    '<h3>ยอดวิวรวมจากคลิปที่ดึงมาทั้งหมด (' +
    state.imports.length +
    ' คลิป)</h3>' +
    rows
      .map(
        (r) =>
          '<div class="between">' +
          brand(r.i) +
          '<span>' +
          r.count +
          ' คลิป · <b>' +
          (r.count ? (r.estimate ? '≈ ' : '') + fmt(r.total) : '—') +
          '</b></span></div><div class="meter"><div style="width:' +
          (100 * r.total) / max +
          '%;background:' +
          colors[r.i] +
          '"></div></div>',
      )
      .join('')
  )
}
function connections() {
  return `<article><div class="between"><h3>ซิงก์ข้อมูลจาก Chrome Profile 3 (v1.3)</h3><button class="primary" data-refresh-yt>อัปเดต YouTube (@WangLaaa) ทันที</button></div>
  <p>ส่วนขยาย WANG Studio v1.3 ซิงก์ครบทั้ง 4 ช่อง (Facebook, TikTok, YouTube, Instagram) อัตโนมัติทุก 60 นาที พร้อมช่วยแนบไฟล์โพสต์คลิปและตอบคอมเมนต์</p>
  ${scanInfo() || '<small>รอส่วนขยายอ่านข้อมูลจาก Chrome Profile 3</small>'}
  ${proposal ? `<div class="bar"><b>${esc(proposal.title)}</b><p>${link(proposal.url, esc(proposal.url))}</p><b>${proposal.estimate ? 'ประมาณ ' : ''}${fmt(proposal.views)} วิว</b> <button class="primary" data-confirm>บันทึกยอด</button> <button data-dismiss>ยกเลิก</button></div>` : ''}
  <div style="margin-top:14px">${importedSummary()}</div>
  </article><br><article><h3>การเชื่อมต่อ Official API (ทางเลือกเสริม)</h3><p>${state.demo ? 'ปัจจุบันทำงานผ่าน Chrome Profile 3 + JSON โดยไม่ต้องใช้ API Token (หากมี Token ของแพลตฟอร์ม สามารถตั้งค่าในไฟล์ .env เพื่อสลับเป็นโหมด API ได้)' : 'โหมด API เปิดใช้งานแล้ว · ดึงข้อมูลล่าสุดจากเซิร์ฟเวอร์'}</p>
  ${names.map((n, i) => `<div class="row">${brand(i)}<div class="stretch"><small>${state.channels[i] ? esc(state.channels[i].name) + (state.channels[i].updated ? ' · อัปเดต ' + time(state.channels[i].updated) : '') : 'ยังไม่ซิงก์'}</small></div>${state.demo ? '<small>ซิงก์ผ่าน Chrome</small>' : '<button data-sync="' + i + '">ซิงก์ API</button>'}</div>`).join('')}</article>`
}
function draw() {
  if (preview) {
    URL.revokeObjectURL(preview)
    preview = null
  }
  st.jobs = [...state.jobs]
  if (state.demo && !state.realData && !st.jobs.length)
    st.jobs = [
      {
        date: day(today, 1),
        time: '18:00',
        title: 'เที่ยวทะเลวันเดียว · ตัวอย่าง',
        ids: [0, 2],
        statuses: { 0: 'queued', 2: 'queued' },
      },
    ]
  q('h2').textContent =
    st.page === 0
      ? 'ภาพรวมทุกช่อง'
      : st.page === 6
        ? 'Chrome และบัญชี'
        : labels[st.page]
  const latestFollowersAt = Math.max(
    0,
    ...(state.channels || []).map((c) => c?.followersAt || c?.updated || 0),
  )
  q('header small').textContent =
    th(today, {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }) +
    ' · เวลาไทย' +
    (st.page === 0 && latestFollowersAt
      ? ' · ดึงยอดติดตามล่าสุด ' + time(latestFollowersAt)
      : '')
  const syncFollowersBtn = q('#sync-followers-btn')
  if (syncFollowersBtn) syncFollowersBtn.hidden = st.page !== 0
  q('#status').textContent =
    (state.realData
      ? 'ซิงก์จริง 4 ช่อง'
      : state.demo
        ? 'โหมดทดลอง'
        : 'โหมดจริง') +
    ' · Chrome (' +
    state.imports.length +
    ' คลิป)'
  q('#wdnew').innerHTML =
    st.page === 5 ? icon('back') + 'กลับ' : icon('plus') + 'ลงวิดีโอ'
  q('aside [data-go="3"]').innerHTML =
    icon('chat') +
    '<span>คอมเมนต์</span><span class="count">' +
    state.clips.reduce((n, c) => n + c.comments.length, 0) +
    '</span>'
  root
    .querySelectorAll('aside button')
    .forEach((b, i) => b.setAttribute('aria-pressed', st.page === i))
  view.innerHTML =
    [
      () =>
        cards() + '<div class="cols">' + chart() + cal() + '</div>' + table(12),
      () =>
        cards() +
        '<div style="margin-top:15px">' +
        chart() +
        '</div><div style="margin-top:15px">' +
        '<article>' +
        (importedSummary() || '<small>ยังไม่มีข้อมูลคลิป</small>') +
        '</article></div>',
      () => table(0),
      inbox,
      () =>
        renderLookaheadBoard() +
        '<div class="cols">' +
        cal(false) +
        '<article><h3>รายการที่ตั้งเวลาไว้ทั้งหมด (เวลา 24 ชั่วโมง)</h3>' +
        jobs(false) +
        '</article></div>',
      compose,
      connections,
    ][st.page]() + renderJobPreviewModal()
  covers()
  plot()
  summary()
}
function renderJobPreviewModal() {
  if (!st.previewJobId) return ''
  const j = st.jobs.find((row) => row.id === st.previewJobId)
  if (!j) {
    st.previewJobId = null
    return ''
  }
  return `<div class="modal-backdrop" data-close-modal>
    <div class="modal-card">
      <div class="between">
        <div>
          <h3>พรีวิวคิวโพสต์ · ${esc(j.title)}</h3>
          <small>กำหนดเวลา: ${short(j.date)} เวลา ${fmt24(j.time)} · โหมดพรีวิว (ยังไม่เผยแพร่จริง)</small>
        </div>
        <button data-close-preview class="primary">ปิดพรีวิว</button>
      </div>
      ${renderPreviewDeck({
        ids: j.ids,
        title: j.title,
        caption: j.caption,
        instant: false,
        date: j.date,
        time: j.time,
        privacy: j.privacy,
        videoSrc: '/files/' + j.id,
      })}
    </div>
  </div>`
}
async function run(task) {
  if (root.inert) return
  root.inert = true
  try {
    msg('กำลังทำรายการ…')
    const result = await task()
    draw()
    msg(result)
  } catch (e) {
    msg(e.message)
  } finally {
    root.inert = false
  }
}
root.onclick = (e) => {
  if (e.target.hasAttribute('data-close-modal')) {
    st.previewJobId = null
    draw()
    return
  }
  const b = e.target.closest('button')
  if (!b || (b.form && b.type === 'submit')) return
  const a = b.dataset
  msg('')
  if ('pplat' in a) {
    st.previewPlat = +a.pplat
    if (st.previewJobId) draw()
    else updateLivePreview()
    return
  }
  if (a.previewJob) {
    st.previewJobId = a.previewJob
    st.previewPlat = -1
    draw()
    return
  }
  if ('closePreview' in a) {
    st.previewJobId = null
    draw()
    return
  }
  if ('shiftFreeSlot' in a) {
    const f = q('#compose')
    if (!f) return
    const ids = targets(f),
      e = f.elements
    let probeMs = Date.parse(
      (e.date.value || st.date) +
        'T' +
        (e.hour?.value || '18') +
        ':' +
        (e.minute?.value || '00') +
        ':00+07:00',
    )
    // Step forward in 30-min (or 60-min) increments until no platform in `ids` collides within 30 mins
    for (let step = 1; step <= 96; step++) {
      const candidateMs = probeMs + step * 30 * 60 * 1000
      if (candidateMs < Date.now() + 26 * 60 * 1000) continue
      const iso = new Date(candidateMs + 25200000).toISOString()
      const cDate = iso.slice(0, 10)
      const cHour = iso.slice(11, 13)
      const cMin = iso.slice(14, 16)
      if (!['00', '15', '30', '45'].includes(cMin)) continue
      const { conflicts } = findScheduleConflicts(cDate, cHour + ':' + cMin, ids)
      if (!conflicts.length) {
        e.date.value = cDate
        e.hour.value = cHour
        e.minute.value = cMin
        summary()
        msg(`เลื่อนไปช่วงเวลาว่างที่ไม่ชนคิวใดๆ แล้ว: ${short(cDate)} เวลา ${cHour}:${cMin} น.`)
        return
      }
    }
    return
  }
  if ('uncheckConflicted' in a) {
    const f = q('#compose')
    if (!f) return
    const ids = targets(f),
      e = f.elements
    const chosenTime = (e.hour?.value || '18') + ':' + (e.minute?.value || '00')
    const { conflicts } = findScheduleConflicts(
      e.date?.value || st.date,
      chosenTime,
      ids,
    )
    const clashedPlats = new Set(conflicts.map((c) => c.i))
    f.querySelectorAll('[name=dest]').forEach((cb) => {
      if (clashedPlats.has(Number(cb.value))) cb.checked = false
    })
    summary()
    msg('เอาแพลตฟอร์มที่มีคิวชนเวลาออกให้แล้ว')
    return
  }
  if ('toggleOverrides' in a) {
    st.customCaptionsOpen = !st.customCaptionsOpen
    const box = q('#caption-overrides')
    if (box) {
      box.hidden = !st.customCaptionsOpen
      box.style.display = st.customCaptionsOpen ? 'grid' : 'none'
      b.textContent = st.customCaptionsOpen
        ? '▾ ซ่อนช่องปรับข้อความแยกแพลตฟอร์ม'
        : '▸ ปรับข้อความ / ลิงก์ Shopee แยกเฉพาะบางช่อง (ทางเลือกเสริม)'
      return
    }
  }
  if (a.retryFailed) {
    const job = st.jobs.find((j) => j.id === a.retryFailed)
    const failedIds = (job?.ids || []).filter(
      (i) => classifyPlatStatus(job.statuses[i]) === 'fail',
    )
    return run(async () => {
      state = await api('chrome-preview-all', {
        id: a.retryFailed,
        ids: failedIds,
      })
      return (
        'กำลังส่งเฉพาะช่องที่ไม่สำเร็จ (' +
        failedIds.map((i) => names[i]).join(', ') +
        ') ใหม่…'
      )
    })
  }
  if (a.confirmStaged) {
    const job = st.jobs.find((j) => j.id === a.confirmStaged)
    const stagedIds = (job?.ids || []).filter(
      (i) => classifyPlatStatus(job.statuses[i]) === 'wait',
    )
    return run(async () => {
      for (const p of stagedIds) {
        state = await api('mark-posted', { id: a.confirmStaged, i: p })
      }
      return (
        'ยืนยันช่องที่กรอกเวลาผ่านแล้ว (' +
        stagedIds.map((i) => names[i]).join(', ') +
        ') เรียบร้อย!'
      )
    })
  }
  if (a.markFailed) {
    return run(async () => {
      state = await api('mark-failed', {
        id: a.markFailed,
        i: +a.idx,
        reason: 'ผู้ใช้ระบุว่ายังตั้งเวลาบนแท็บไม่สำเร็จ',
      })
      return 'บันทึกสถานะไม่สำเร็จของ ' + names[+a.idx] + ' แล้ว (กดลองส่งใหม่ได้ทันที)'
    })
  }
  if (a.markAllPosted) {
    return run(async () => {
      state = await api('mark-posted', { id: a.markAllPosted, all: true })
      return 'ยืนยันตั้งเวลาครบทุกช่องแล้ว · ลบไฟล์ MP4 ชั่วคราวและซิงก์เข้าปฏิทินเรียบร้อย!'
    })
  }
  if (a.delJob) {
    return run(async () => {
      state = await api('delete-job', { id: a.delJob })
      if (st.previewJobId === a.delJob) st.previewJobId = null
      return 'ลบคิวพรีวิวแล้ว'
    })
  }
  if ('syncSched' in a) {
    return run(async () => {
      state = await api('sync-scheduled', {})
      return 'ส่งคำสั่งให้ Chrome Profile 3 เข้าไปเช็กคิวตั้งเวลาล่วงหน้าทั้ง 4 แพลตฟอร์มแล้ว (ใช้เวลาประมาณ 15–25 วินาทีแล้วปฏิทินจะอัปเดตอัตโนมัติ)'
    })
  }
  if ('syncFollowers' in a) {
    return run(async () => {
      state = await api('sync-followers', {})
      return 'อัปเดต YouTube แล้ว และส่งคำสั่งให้ Chrome Profile 3 ดึงยอดผู้ติดตามล่าสุดทั้ง 4 แพลตฟอร์ม (รอสักครู่ตัวเลขจะอัปเดตอัตโนมัติ)'
    })
  }
  if (a.rmExt) {
    return run(async () => {
      state = await api('remove-external-scheduled', { id: a.rmExt })
      return 'ซ่อนรายการออกจากปฏิทินแล้ว'
    })
  }
  if (a.stageAll) {
    return run(async () => {
      state = await api('chrome-preview-all', { id: a.stageAll })
      return 'เปิดหน้าพรีวิว Reels แนวตั้งในแอปจริงผ่าน Chrome Profile 3 แล้ว (ยังไม่กดโพสต์จริง)'
    })
  }
  if ('loadSample' in a) {
    return (async () => {
      try {
        const res = await fetch('/api/sample-video')
        if (!res.ok) throw Error('ไม่พบไฟล์ตัวอย่าง')
        const blob = await res.blob()
        const file = new File([blob], 'wang-vertical-reel-9x16.mp4', {
          type: 'video/mp4',
        })
        const input = q('#compose input[name="file"]')
        if (input) {
          const dt = new DataTransfer()
          dt.items.add(file)
          input.files = dt.files
        }
        if (preview) URL.revokeObjectURL(preview)
        preview = URL.createObjectURL(file)
        inspectVideoFile(preview)
        if (!q('[name=title]').value)
          q('[name=title]').value = 'ปล่อยดิวะ ถุงที่ 20'
        if (!q('[name=caption]').value)
          q('[name=caption]').value =
            'พรีวิว Reels แนวตั้ง 9:16 พร้อมกันทั้ง 4 แพลตฟอร์ม\n#ปล่อยปลา #ว่างล้าาา #WangLaaa'
        summary()
        msg('โหลดคลิปตัวอย่างแนวตั้ง 9:16 (720×1280) พร้อมส่งไปเปิดพรีวิวบนแอปจริงแล้ว')
      } catch (err) {
        msg(err.message)
      }
    })()
  }
  if (b.id === 'wdnew' || 'add' in a) {
    if (st.page === 5) st.page = st.prev || 0
    else {
      st.prev = st.page
      st.page = 5
      if (st.date < today) st.date = day(today, 1)
    }
  } else if ('go' in a) {
    st.page = +a.go
    st.filter = -1
  } else if ('plat' in a) {
    st.platFilter = +a.plat
    st.clipLimit = 30
  } else if ('cplat' in a) {
    st.commentFilter = +a.cplat
  } else if ('clearfilter' in a) {
    st.filter = -1
  } else if ('sortviews' in a) {
    st.sortViews = !st.sortViews
  } else if ('moreclips' in a) {
    st.clipLimit += 50
  } else if ('refreshYt' in a) {
    return run(async () => {
      state = await api('refresh-youtube', {})
      return 'อัปเดตข้อมูลและคอมเมนต์ YouTube ล่าสุดแล้ว'
    })
  } else if (a.editTime) {
    st.editTimeJobId = st.editTimeJobId === a.editTime ? null : a.editTime
    draw()
    return
  } else if ('cancelResched' in a) {
    st.editTimeJobId = null
    draw()
    return
  } else if (a.saveResched || a.saveRepub) {
    const id = a.saveResched || a.saveRepub
    const date = q('#resched-date-' + id)?.value
    const hh = q('#resched-hour-' + id)?.value || '18'
    const mm = q('#resched-min-' + id)?.value || '00'
    const republish = !!a.saveRepub
    return run(async () => {
      state = await api('reschedule', {
        id,
        date,
        time: hh + ':' + mm,
        republish,
      })
      st.editTimeJobId = null
      return republish
        ? `อัปเดตวันเวลาเป็น ${date} ${hh}:${mm} น. และส่งขึ้นแพลตฟอร์มใหม่แล้ว`
        : `บันทึกวันเวลาใหม่เป็น ${date} ${hh}:${mm} น. แล้ว`
    })
  } else if (a.chromePub) {
    return run(async () => {
      state = await api('chrome-publish', { id: a.chromePub, i: +a.idx })
      return 'ส่งงานไปยัง Chrome Profile 3 เพื่อเปิดหน้าอัปโหลดแล้ว'
    })
  } else if (a.markPosted) {
    return run(async () => {
      state = await api('mark-posted', { id: a.markPosted, i: +a.idx })
      return 'บันทึกสถานะโพสต์เสร็จแล้ว'
    })
  } else if (a.comments) {
    const targetClip = state.clips[+a.comments]
    if (
      targetClip &&
      !targetClip.comments.length &&
      targetClip.url &&
      state.realData
    ) {
      st.page = 3
      st.filter = +a.comments
    } else {
      st.page = 3
      st.filter = +a.comments
    }
  } else if (a.shift) {
    const d = new Date(st.date)
    d.setUTCDate(1)
    d.setUTCMonth(d.getUTCMonth() + Number(a.shift))
    st.date = d.toISOString().slice(0, 10)
  } else if (a.day) st.date = a.day
  else if (a.cancel)
    return run(async () => {
      state = await api('cancel', { id: a.cancel, i: +a.idx })
      return 'ยกเลิกแล้ว'
    })
  else if (a.sync)
    return run(async () => {
      state = await api('sync', { i: +a.sync })
      return 'ซิงก์ข้อมูลแล้ว'
    })
  else if ('confirm' in a)
    return run(async () => {
      state = await api('import', proposal)
      proposal = null
      return 'บันทึกยอดจาก Chrome แล้ว'
    })
  else if ('dismiss' in a) proposal = null
  else return
  draw()
}
root.oninput = (e) => {
  if (e.target.id === 'wdsearch') {
    st.clipSearch = e.target.value
    const pos = e.target.selectionStart
    draw()
    const input = q('#wdsearch')
    if (input) {
      input.focus()
      input.setSelectionRange(pos, pos)
    }
    return
  }
  if (e.target.closest('#compose')) {
    updateLivePreview()
  }
}
root.onchange = (e) => {
  if (e.target.id === 'wdmetric') {
    st.metric = e.target.selectedIndex
    draw()
    return
  }
  if (e.target.name === 'file') {
    if (preview) URL.revokeObjectURL(preview)
    const file = e.target.files[0]
    if (file) {
      preview = URL.createObjectURL(file)
      inspectVideoFile(preview)
      if (!q('[name=title]').value)
        q('[name=title]').value = file.name.replace(/\.mp4$/i, '').slice(0, 100)
    } else {
      st.videoMeta = null
    }
  }
  summary()
}
root.onsubmit = (e) => {
  e.preventDefault()
  const f = e.target
  if (f.dataset.comment) {
    const [k, n] = f.dataset.comment.split(':')
    const text = f.querySelector('input').value
    const clip = state.clips[k]
    if (
      !state.demo &&
      !confirm('ส่งคำตอบจริงไปยัง ' + names[clip.i] + '?')
    )
      return
    return run(async () => {
      state = await api('reply', { id: clip.comments[n].id, text })
      return state.realData
        ? 'บันทึกคำตอบและเปิดคลิปใน Chrome Profile 3 เพื่อส่งคำตอบแล้ว'
        : state.demo
          ? 'จำลองตอบแล้ว'
          : 'ส่งคำตอบแล้ว'
    })
  }
  const el = f.elements,
    ids = targets(f),
    auto = ids.filter((i) => state.available[i]),
    autoConfirm = !!el.autoConfirm?.checked,
    timeVal =
      el.hour && el.minute
        ? el.hour.value + ':' + el.minute.value
        : el.time.value
  const { conflicts } = findScheduleConflicts(el.date.value, timeVal, ids)
  if (conflicts.length) {
    const lines = conflicts
      .map(
        (c) =>
          `• ${names[c.i]} (${fmt24(c.time)}): ซ้ำกับ “${c.title}” [${c.origin}]`,
      )
      .join('\n')
    if (
      !confirm(
        `⚠️ แจ้งเตือนคิวชนเวลา!\nเวลาที่คุณเลือก (${short(el.date.value)} ${fmt24(timeVal)}) ชนกับคิวที่ตั้งไว้แล้ว:\n\n${lines}\n\nต้องการส่งไปตั้งเวลาทับช่วงเวลานี้ต่อหรือไม่?`,
      )
    ) {
      return
    }
  }
  const captions = {}
  for (const p of [0, 1, 2, 3]) {
    const val = el['cap_' + p]?.value?.trim()
    if (val) captions[p] = val
  }
  const job = {
    demo: state.demo,
    title: el.title.value,
    caption: el.caption.value,
    captions,
    instant: false,
    autoConfirm,
    nativeSchedule: true,
    allowConflict: conflicts.length > 0,
    when: el.date.value + 'T' + timeVal,
    ids,
    auto,
    privacy: el.privacy.value,
  }
  run(async () => {
    const r = await fetch('/api/jobs', {
      method: 'POST',
      headers: {
        'Content-Type': 'video/mp4',
        'X-Job': encodeURIComponent(JSON.stringify(job)),
      },
      body: el.file.files[0],
    })
    const data = await r.json()
    if (!r.ok) throw Error(data.error)
    state = await api('state')
    st.page = 4
    const created = state.jobs.find((j) => j.id === data.id)
    st.date = created.date
    return autoConfirm
      ? 'ส่งคลิปไปตั้งเวลาอัตโนมัติบนแพลตฟอร์ม (' +
          fmt24(timeVal) +
          ') แล้ว · เมื่อเสร็จระบบจะลบไฟล์ MP4 ชั่วคราวและซิงก์ลงปฏิทินให้อัตโนมัติ'
      : 'ส่งคลิป + แคปชัน + วันเวลา (' +
          fmt24(timeVal) +
          ') ไปกรอกบนหน้าตั้งเวลาของแพลตฟอร์มแล้ว · ตรวจเช็กและกดปุ่ม Schedule บนเว็บได้เลย!'
  })
}
if (location.hash.startsWith('#import=')) {
  try {
    const item = JSON.parse(decodeURIComponent(location.hash.slice(8)))
    if (
      typeof item.url === 'string' &&
      typeof item.title === 'string' &&
      Number.isSafeInteger(item.views)
    ) {
      proposal = item
      st.page = 6
    }
  } catch {}
  history.replaceState(null, '', '/')
}
run(async () => {
  state = await api('state')
})
new ResizeObserver(plot).observe(root)
setInterval(async () => {
  if (!state || root.inert || ![0, 4, 6].includes(st.page)) return
  try {
    const fresh = await api('state')
    if (
      !root.inert &&
      [0, 4, 6].includes(st.page) &&
      JSON.stringify(state) !== JSON.stringify(fresh)
    ) {
      state = fresh
      draw()
    }
  } catch {
    msg('เชื่อมต่อเซิร์ฟเวอร์ไม่ได้')
  }
}, 3000)

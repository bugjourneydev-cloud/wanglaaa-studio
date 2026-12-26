import { clipUrl, parseViews } from './views.js'
export const facebook = 'https://www.facebook.com/profile.php?id=61565946681461'
export const defaultSources = [
  facebook,
  'https://www.tiktok.com/@wang.laaa',
  'https://www.youtube.com/@WangLaaa/shorts',
  'https://www.instagram.com/wang.laaa/reels/',
]

export function channelUrl(raw) {
  if (raw === facebook) return { i: 0, url: facebook }
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.port || u.username || u.password) return
    const name = u.pathname.split('/')[1]
    if (
      u.hostname === 'www.instagram.com' &&
      /^([\w.]{1,30})$/.test(name) &&
      ![
        'reel',
        'explore',
        'accounts',
        'p',
        'stories',
        'direct',
        'reels',
        'tv',
      ].includes(name) &&
      /^\/[\w.]+\/(?:reels\/?)?$/.test(u.pathname)
    )
      return { i: 3, url: u.origin + '/' + name + '/reels/' }
    if (u.hostname === 'www.tiktok.com' && /^\/@[\w.-]+\/?$/.test(u.pathname))
      return { i: 1, url: u.origin + '/' + name }
    if (
      u.hostname === 'www.youtube.com' &&
      /^\/@[^/]+(\/(videos|shorts))?\/?$/.test(u.pathname)
    )
      return {
        i: 2,
        url:
          u.origin +
          '/' +
          name +
          (u.pathname.includes('/shorts') ? '/shorts' : '/videos'),
      }
  } catch {}
}

// Runs in Chrome's isolated world on a channel page. Returns count labels, headings and clip links.
export function inspectChannel(i) {
  const main =
    document.querySelector('[role="main"], main, ytd-browse') || document.body
  if (
    !main ||
    /\/(login|checkpoint|challenge|consent|signin)(\/|$)/.test(
      location.pathname,
    )
  )
    return { blocked: true }
  const visible = (e) =>
    e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden'
  const metric =
    /views?\b|plays?\b|การรับชม|การดู|ยอดวิว|ครั้งที่รับชม|วิว|ครั้งที่เล่น|เล่น.*ครั้ง/i
  const labels = (e) =>
    [e.innerText, e.getAttribute('aria-label'), e.getAttribute('title')]
      .filter(Boolean)
      .flatMap((s) => s.split(/[\n·•]/))
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 90)
  const header = Array.from(
    main.querySelectorAll(
      'h1,h2,header a,header span,[data-e2e="followers-count"],[data-e2e="video-count"],a[href*="followers"],yt-content-metadata-view-model span,span,strong',
    ),
  )
    .filter(visible)
    .slice(0, 500)
  const metrics = []
  for (const el of header) {
    for (const t of labels(el)) {
      if (
        /followers?|ผู้ติดตาม|subscribers?|posts?\b|โพสต์|วิดีโอ|videos?\b/i.test(
          t,
        ) &&
        /\d/.test(t)
      )
        metrics.push(t)
      if (el.matches('[data-e2e="followers-count"]'))
        metrics.push(t + ' followers')
      if (el.matches('[data-e2e="video-count"]')) metrics.push(t + ' videos')
    }
  }
  const anchors = [...main.querySelectorAll('a[href]')].filter(visible)
  const reels = anchors.find(
    (a) =>
      /^(reels|คลิป reels|วิดีโอ reels)$/i.test(a.innerText.trim()) ||
      a.href.includes('sk=reels_tab'),
  )
  const clips = []
  for (const a of anchors) {
    if (!/\/reels?\/|\/videos?\/|\/watch\?|\/watch\/\?|\/shorts\//.test(a.href))
      continue
    if (a.closest('aside,[role="navigation"],[role="complementary"]')) continue
    const container =
      a.closest(
        'ytd-rich-item-renderer,ytm-shorts-lockup-view-model,[data-e2e="user-post-item"]',
      ) || a
    const candidates = []
    for (const el of [
      container,
      ...container.querySelectorAll(
        'span,strong,[aria-label],[data-e2e="video-views"],#metadata-line',
      ),
    ]) {
      if (!visible(el)) continue
      for (const s of labels(el)) {
        if (metric.test(s) || el.matches('[data-e2e="video-views"]'))
          candidates.push(s)
        else if (
          (i === 0 || i === 3) &&
          /\/reels?\//.test(a.href) &&
          el.matches('span,strong') &&
          /^[\d,.]+\s*(k|m|b|พัน|หมื่น|แสน|ล้าน)?$/i.test(s) &&
          !container.querySelector(
            '[aria-label*="like" i],[aria-label*="ถูกใจ"]',
          )
        )
          candidates.push(s)
      }
    }
    const rawTitle =
      container
        .querySelector(
          '#video-title,#video-title-link,[data-e2e="user-post-item-desc"],h3',
        )
        ?.getAttribute('title') ||
      container
        .querySelector(
          '#video-title,#video-title-link,[data-e2e="user-post-item-desc"],h3',
        )
        ?.innerText?.trim() ||
      container.querySelector('img[alt]')?.getAttribute('alt')?.trim() ||
      a.getAttribute('title')?.trim() ||
      a
        .getAttribute('aria-label')
        ?.replace(/,\s*(?:การดู|views?).*$/i, '')
        ?.trim() ||
      ''
    const cleanTitle = rawTitle
      .replace(/^(?:Photo|Reel|Video)\s+by\s+[^on]+\s+on\s+[^.]+\.\s*/i, '')
      .replace(/\s+/g, ' ')
      .trim()
    clips.push({
      url: a.href,
      title: cleanTitle.slice(0, 180),
      candidates: [...new Set(candidates)].slice(0, 8),
    })
  }
  return {
    metrics: [...new Set(metrics)].slice(0, 40),
    clips,
    reels: reels?.href,
    name: main.querySelector('h1')?.innerText?.trim()?.slice(0, 100),
  }
}

// Runs in Chrome's isolated world on an individual clip page to extract real caption & unanswered comments.
export function inspectClipPage(i, ownerNames = []) {
  if (
    /\/(login|checkpoint|challenge|consent|signin)(\/|$)/.test(
      location.pathname,
    )
  )
    return { blocked: true }
  const norm = (s) =>
    String(s || '')
      .toLowerCase()
      .replace(/^@/, '')
      .replace(/\s+/g, '')
  const owners = new Set(
    [
      'wanglaaa',
      'wang.laaa',
      'ว่างล้าาาwanglaaa',
      'ว่างล้าาา',
      ...ownerNames,
    ].map(norm),
  )
  const isOwner = (name) => {
    const n = norm(name)
    return (
      !!n &&
      ([...owners].some((o) => n === o || n.includes('wanglaaa') || n.includes('wang.laaa') || n.includes('ว่างล้าาา')))
    )
  }

  let title = ''
  const comments = []
  let commentsTotal = null

  if (i === 1) {
    // TikTok clip page
    title =
      document
        .querySelector(
          '[data-e2e="browse-video-desc"],[data-e2e="video-desc"],h1[data-e2e="browse-video-desc"]',
        )
        ?.innerText?.trim() || ''
    const countText = document
      .querySelector('[data-e2e="comment-count"],[data-e2e="browse-comment-count"]')
      ?.innerText?.trim()
    if (countText && /^\d+$/.test(countText)) commentsTotal = Number(countText)
    const items = document.querySelectorAll(
      '[data-e2e="comment-level-1"], [class*="DivCommentItemContainer"], [class*="CommentItemWrapper"]',
    )
    items.forEach((item, idx) => {
      const author =
        item
          .querySelector(
            '[data-e2e="comment-username-1"], a[href^="/@"]',
          )
          ?.innerText?.trim() || ''
      const text =
        item
          .querySelector('[data-e2e="comment-level-1"] span, [data-e2e="comment-text"], p')
          ?.innerText?.trim() || ''
      if (!text || isOwner(author)) return
      const replyNodes = item.querySelectorAll(
        '[data-e2e="comment-level-2"], [class*="ReplyContainer"] a[href^="/@"]',
      )
      const creatorBadge = [...item.querySelectorAll('span')].some((el) =>
        /ผู้สร้าง|creator/i.test(el.innerText.trim()),
      )
      const answered =
        creatorBadge ||
        [...replyNodes].some((r) => isOwner(r.innerText))
      if (!answered) {
        comments.push({
          id: '1:' + location.pathname.split('/').pop() + ':' + idx + ':' + text.slice(0, 24),
          author: author || 'ผู้ชม TikTok',
          text: text.slice(0, 500),
          canReply: true,
        })
      }
    })
  } else if (i === 2) {
    // YouTube watch / shorts page
    title =
      document
        .querySelector(
          'ytd-watch-metadata h1 yt-formatted-string, h2.ytShortsVideoTitleViewModelShortsVideoTitle, meta[name="title"]',
        )
        ?.innerText?.trim() ||
      document.querySelector('meta[name="title"]')?.getAttribute('content') ||
      document.title.replace(/\s*-\s*YouTube$/i, '').trim()
    const threads = document.querySelectorAll('ytd-comment-thread-renderer')
    commentsTotal = threads.length || null
    threads.forEach((th, idx) => {
      const author =
        th.querySelector('#author-text')?.innerText?.trim() || ''
      const text =
        th.querySelector('#content-text')?.innerText?.trim() || ''
      const isCreator =
        th.querySelector('ytd-author-comment-badge-renderer') !== null ||
        isOwner(author)
      if (!text || isCreator) return
      const hasCreatorReply =
        th.querySelector(
          '#creator-thumbnail, ytd-comment-replies-renderer ytd-author-comment-badge-renderer',
        ) !== null ||
        [...th.querySelectorAll('ytd-comment-replies-renderer #author-text')].some(
          (el) => isOwner(el.innerText),
        )
      if (!hasCreatorReply) {
        const cid =
          th
            .querySelector('#published-time-text a')
            ?.href?.match(/lc=([\w.-]+)/)?.[1] ||
          location.search + ':' + idx
        comments.push({
          id: '2:' + cid,
          author: author || 'ผู้ชม YouTube',
          text: text.slice(0, 500),
          canReply: true,
        })
      }
    })
  } else if (i === 3) {
    // Instagram Reel page
    const h1 = document.querySelector('h1')?.innerText?.trim() || ''
    const og =
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute('content') || ''
    title =
      h1 ||
      og.match(/:\s*"([\s\S]+)"$/)?.[1]?.split('\n')[0]?.trim() ||
      ''
    const items = document.querySelectorAll('ul ul, article div[role="button"]')
    const blocks = document.querySelectorAll('main ul > div, main ul > li')
    let count = 0
    blocks.forEach((li, idx) => {
      const userLink = li.querySelector('a[href^="/"]')
      const author = userLink?.innerText?.trim() || ''
      const spans = [...li.querySelectorAll('span[dir="auto"], span')]
        .map((s) => s.innerText?.trim())
        .filter((s) => s && s !== author && s.length > 1 && !/^(ตอบกลับ|reply|\d+\s*[wdhmsสัปดาห์วันชมนาที]+|ถูกใจ\s*\d*)$/i.test(s))
      const text = spans[0] || ''
      if (!author || !text || text === h1) return
      count++
      if (isOwner(author)) return
      const subLinks = [...li.querySelectorAll('ul a[href^="/"]')].map((a) =>
        a.innerText?.trim(),
      )
      if (!subLinks.some(isOwner)) {
        comments.push({
          id: '3:' + location.pathname.replace(/\W+/g, '') + ':' + idx + ':' + author,
          author,
          text: text.slice(0, 500),
          canReply: true,
        })
      }
    })
    if (count > 0) commentsTotal = count
    void items
  } else if (i === 0) {
    // Facebook Reel / Watch page
    const ogDesc =
      document
        .querySelector('meta[property="og:description"]')
        ?.getAttribute('content') || ''
    const ogTitle =
      document
        .querySelector('meta[property="og:title"]')
        ?.getAttribute('content') || ''
    title =
      ogDesc.split('\n')[0]?.trim() ||
      ogTitle.split('|')[1]?.trim() ||
      ''
    const articles = document.querySelectorAll('[role="article"]')
    let count = 0
    articles.forEach((art, idx) => {
      const label = art.getAttribute('aria-label') || ''
      if (!/ความคิดเห็น|comment/i.test(label) || /ตอบกลับ|reply/i.test(label))
        return
      const author =
        art.querySelector('a span, strong span')?.innerText?.trim() || ''
      const bodyNodes = [...art.querySelectorAll('div[dir="auto"]')]
        .map((d) => d.innerText?.trim())
        .filter(Boolean)
      const text = bodyNodes.join(' ').trim()
      if (!text) return
      count++
      if (isOwner(author)) return
      const parent = art.parentElement
      const siblingText = parent?.innerText || ''
      const answered =
        /ผู้สร้าง|WangLaaa|ว่างล้าาา/i.test(
          siblingText.replace(art.innerText, ''),
        )
      if (!answered) {
        comments.push({
          id: '0:' + (new URLSearchParams(location.search).get('v') || idx) + ':' + idx + ':' + author,
          author: author || 'ผู้ชม Facebook',
          text: text.slice(0, 500),
          canReply: true,
        })
      }
    })
    if (count > 0) commentsTotal = count
  }

  return {
    title: title.replace(/\s+/g, ' ').trim().slice(0, 180),
    comments: comments.slice(0, 50),
    commentsTotal,
  }
}

// Parses Thai & English future scheduled date/time labels into { date: 'YYYY-MM-DD', time: 'HH:MM', due } in Thailand time (+07:00).
export function parseScheduleText(raw, nowMs = Date.now()) {
  const s = String(raw || '')
    .replace(/[๐-๙]/g, (c) => String(c.charCodeAt(0) - 3664))
    .replace(/\s+/g, ' ')
    .trim()
  if (!s) return null

  const thaiNow = new Date(nowMs + 25200000)
  const curYear = thaiNow.getUTCFullYear()
  const curMonth = thaiNow.getUTCMonth() + 1
  const curDay = thaiNow.getUTCDate()
  const pad2 = (n) => String(n).padStart(2, '0')

  // Extract 24h or 12h time
  let hh = 18,
    mm = 0
  const tm = s.match(
    /(?:เวลา\s*|at\s*)?(\d{1,2})[:.](\d{2})(?:\s*(am|pm|น\.?))?/i,
  )
  if (tm) {
    let h = Number(tm[1]),
      m = Number(tm[2])
    const mer = (tm[3] || '').toLowerCase()
    if (mer === 'pm' && h < 12) h += 12
    if (mer === 'am' && h === 12) h = 0
    if (h >= 0 && h <= 23 && m >= 0 && m <= 59) {
      hh = h
      mm = m
    }
  }

  const thMonths = {
    'ม.ค.': 1, มกราคม: 1, jan: 1, january: 1,
    'ก.พ.': 2, กุมภาพันธ์: 2, feb: 2, february: 2,
    'มี.ค.': 3, มีนาคม: 3, mar: 3, march: 3,
    'เม.ย.': 4, เมษายน: 4, apr: 4, april: 4,
    'พ.ค.': 5, พฤษภาคม: 5, may: 5,
    'มิ.ย.': 6, มิถุนายน: 6, jun: 6, june: 6,
    'ก.ค.': 7, กรกฎาคม: 7, jul: 7, july: 7,
    'ส.ค.': 8, สิงหาคม: 8, aug: 8, august: 8,
    'ก.ย.': 9, กันยายน: 9, sep: 9, sept: 9, september: 9,
    'ต.ค.': 10, ตุลาคม: 10, oct: 10, october: 10,
    'พ.ย.': 11, พฤศจิกายน: 11, nov: 11, november: 11,
    'ธ.ค.': 12, ธันวาคม: 12, dec: 12, december: 12,
  }

  let y = null,
    mo = null,
    d = null

  if (/พรุ่งนี้|tomorrow/i.test(s)) {
    const t = new Date(Date.UTC(curYear, curMonth - 1, curDay + 1))
    y = t.getUTCFullYear()
    mo = t.getUTCMonth() + 1
    d = t.getUTCDate()
  } else if (/มะรืน/i.test(s)) {
    const t = new Date(Date.UTC(curYear, curMonth - 1, curDay + 2))
    y = t.getUTCFullYear()
    mo = t.getUTCMonth() + 1
    d = t.getUTCDate()
  } else if (/วันนี้|today/i.test(s) && tm) {
    y = curYear
    mo = curMonth
    d = curDay
  }

  // ISO YYYY-MM-DD
  if (!y) {
    const iso = s.match(/\b(20\d{2}|25\d{2})-(0?\d|1[0-2])-([0-2]?\d|3[01])\b/)
    if (iso) {
      y = Number(iso[1])
      if (y > 2400) y -= 543
      mo = Number(iso[2])
      d = Number(iso[3])
    }
  }

  // DD/MM/YYYY or MM/DD/YYYY
  if (!y) {
    const sl = s.match(/\b(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?\b/)
    if (sl) {
      const a = Number(sl[1]),
        b = Number(sl[2])
      let yr = sl[3] ? Number(sl[3]) : curYear
      if (yr < 100) yr += yr >= 60 ? 1957 : 2000
      if (yr > 2400) yr -= 543
      // Thai locale defaults DD/MM
      if (a <= 31 && b <= 12) {
        d = a
        mo = b
        y = yr
      } else if (b <= 31 && a <= 12) {
        mo = a
        d = b
        y = yr
      }
    }
  }

  // Thai / English month name: "27 ธ.ค. 2569", "27 ธันวาคม", "Dec 27, 2026"
  if (!y) {
    const monthKeys = Object.keys(thMonths)
      .map((k) => k.replace(/\./g, '\\.'))
      .join('|')
    const dm = s.match(
      new RegExp(
        '(?:(\\d{1,2})\\s*(' +
          monthKeys +
          ')(?:\\s*,?\\s*(\\d{2,4}))?|(' +
          monthKeys +
          ')\\s+(\\d{1,2})(?:\\s*,?\\s*(\\d{2,4}))?)',
        'i',
      ),
    )
    if (dm) {
      const dayRaw = dm[1] || dm[5]
      const monRaw = (dm[2] || dm[4] || '').toLowerCase()
      const yrRaw = dm[3] || dm[6]
      d = Number(dayRaw)
      mo = thMonths[monRaw] || thMonths[monRaw + '.']
      let yr = yrRaw ? Number(yrRaw) : curYear
      if (yr < 100) yr += yr >= 60 ? 1957 : 2000
      if (yr > 2400) yr -= 543
      if (!yrRaw && mo < curMonth - 6) yr += 1
      y = yr
    }
  }

  if (!y || !mo || !d || mo < 1 || mo > 12 || d < 1 || d > 31) return null
  const date = `${y}-${pad2(mo)}-${pad2(d)}`
  const time = `${pad2(hh)}:${pad2(mm)}`
  const due = Date.parse(`${date}T${time}:00+07:00`)
  if (!Number.isFinite(due)) return null
  return { date, time, due }
}

// Runs in Chrome's isolated world on creator studio pages (Meta Business Suite, TikTok Studio, YouTube Studio) to read scheduled posts.
export function inspectScheduledPage(defaultPlat) {
  if (
    /\/(login|checkpoint|challenge|consent|signin)(\/|$)/.test(
      location.pathname,
    )
  )
    return { blocked: true, items: [] }

  const schedKeyword =
    /กำหนดเวลา|ตั้งเวลา|scheduled|จะเผยแพร่|เตรียมเผยแพร่|พรุ่งนี้|มะรืน/i
  const items = []

  if (location.hostname === 'studio.youtube.com') {
    const rows = document.querySelectorAll(
      'ytcp-video-row, tr, [role="row"]',
    )
    rows.forEach((row, idx) => {
      const txt = (row.innerText || '').replace(/\s+/g, ' ').trim()
      if (!txt || !schedKeyword.test(txt)) return
      const title =
        row
          .querySelector('#video-title, a[href*="/video/"]')
          ?.innerText?.trim() ||
        txt.split(/\n/)[0]?.slice(0, 120) ||
        'YouTube Shorts ที่ตั้งเวลาไว้'
      const linkEl = row.querySelector('a[href*="/video/"]')
      const vid = linkEl?.getAttribute('href')?.match(/\/video\/([\w-]{11})/)?.[1]
      items.push({
        i: 2,
        extId: 'yt:' + (vid || idx + ':' + title.slice(0, 24)),
        title: title.slice(0, 140),
        rawDate: txt.slice(0, 260),
        url: vid
          ? 'https://studio.youtube.com/video/' + vid + '/edit'
          : location.href,
      })
    })
  } else if (location.hostname.includes('tiktok.com')) {
    const rows = document.querySelectorAll(
      '[data-tt*="post"], [class*="PostItem"], [class*="video-row"], tr, [role="row"], [class*="ItemContainer"]',
    )
    rows.forEach((row, idx) => {
      const txt = (row.innerText || '').replace(/\s+/g, ' ').trim()
      if (!txt || txt.length > 500) return
      const hasTime = /\b\d{1,2}[:.]\d{2}\b/.test(txt)
      if (!schedKeyword.test(txt) && !hasTime) return
      if (!/\d/.test(txt)) return
      const title =
        row
          .querySelector('a, [class*="title"], [class*="desc"], p, span')
          ?.innerText?.trim() || 'TikTok คลิปตั้งเวลา'
      const href = row.querySelector('a[href]')?.href || location.href
      items.push({
        i: 1,
        extId: 'tt:' + idx + ':' + title.slice(0, 24),
        title: title.slice(0, 140),
        rawDate: txt.slice(0, 260),
        url: href,
      })
    })
  } else if (
    location.hostname.includes('facebook.com')
  ) {
    const rows = document.querySelectorAll(
      '[role="row"], [role="listitem"], [role="article"], tr, [data-pagelet]',
    )
    rows.forEach((row, idx) => {
      const txt = (row.innerText || '').replace(/\s+/g, ' ').trim()
      if (!txt || txt.length > 600) return
      const onScheduledView =
        location.search.includes('SCHEDULED') ||
        location.pathname.includes('scheduled')
      if (!onScheduledView && !schedKeyword.test(txt)) return
      if (!/\b\d{1,2}[:.]\d{2}\b/.test(txt)) return
      const isIg =
        /instagram/i.test(txt) ||
        row.querySelector('[aria-label*="Instagram" i], img[alt*="Instagram" i]') !==
          null
      const plat = isIg ? 3 : defaultPlat ?? 0
      const lines = (row.innerText || '')
        .split(/\n/)
        .map((l) => l.trim())
        .filter(
          (l) =>
            l.length > 2 &&
            !/^(กำหนดเวลาแล้ว|ตั้งเวลาไว้|scheduled|reels|facebook|instagram|แก้ไข|เผยแพร่เลย)$/i.test(
              l,
            ),
        )
      const title = lines[0] || (isIg ? 'Instagram Reel ตั้งเวลา' : 'Facebook Reel ตั้งเวลา')
      const href = row.querySelector('a[href]')?.href || location.href
      items.push({
        i: plat,
        extId: (isIg ? 'ig:' : 'fb:') + idx + ':' + title.slice(0, 24),
        title: title.slice(0, 140),
        rawDate: txt.slice(0, 260),
        url: href,
      })
    })
  }

  return { blocked: false, items: items.slice(0, 60) }
}

export function collect(source, pages) {
  const result = {
    source: source.url,
    name: null,
    followers: null,
    posts: null,
    clips: [],
  }
  const byUrl = new Map()
  const links = new Set()
  for (const page of pages) {
    if (page.name && !result.name) result.name = page.name
    for (const t of page.metrics || []) {
      const match = t.match(
        /^(?:(ผู้ติดตาม|followers?|subscribers?|โพสต์|posts?|วิดีโอ|videos?)\s+(.+)|(.+?)\s+(ผู้ติดตาม|followers?|subscribers?|โพสต์|posts?|วิดีโอ|videos?))$/i,
      )
      if (!match) continue
      const key = /ผู้ติดตาม|followers?|subscribers?/i.test(
        match[1] || match[4],
      )
        ? 'followers'
        : 'posts'
      const value = parseViews(
        (match[2] || match[3]).replace(/\s*(คน|รายการ|ราย)$/, ''),
      )
      if (value && result[key] == null) {
        result[key] = value.views
        result[key + 'Estimate'] = value.estimate
      }
    }
    for (const clip of page.clips || []) {
      const ref = clipUrl(clip.url)
      if (!ref || ref.i !== source.i) continue
      links.add(ref.url)
      const values = clip.candidates
        .map((t) =>
          parseViews(
            t
              .replace(/^(?:เล่น|จำนวนการเล่น)\s*/, '')
              .replace(/\s*(?:plays?|ครั้งที่รับชม|ครั้งที่เล่น)$/i, ''),
          ),
        )
        .filter(Boolean)
      if (!values.length || new Set(values.map((v) => v.views)).size !== 1)
        continue
      const id = ref.url.match(/[\w-]+\/?$/)?.[0].replace('/', '')
      const prev = byUrl.get(ref.url)
      const bestTitle =
        clip.title && !/^(WangLaaa|@wang\.laaa)\s*·/i.test(clip.title)
          ? clip.title
          : prev?.title || clip.title || 'คลิป ' + id
      byUrl.set(ref.url, {
        url: ref.url,
        title: bestTitle,
        ...values[0],
        ...(clip.comments ? { comments: clip.comments } : {}),
        ...(Number.isInteger(clip.commentsTotal)
          ? { commentsTotal: clip.commentsTotal }
          : {}),
      })
    }
  }
  result.clips = [...byUrl.values()]
  result.discovered = links.size
  return result
}

export function clipUrl(raw) {
  try {
    const u = new URL(raw)
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return
    const host = u.hostname.replace(/^(www|m|web)\./, '')
    const p = u.pathname
    if (host === 'youtube.com' || host === 'youtu.be') {
      const id =
        host === 'youtu.be'
          ? p.slice(1)
          : p === '/watch'
            ? u.searchParams.get('v')
            : p.match(/^\/(?:shorts|live)\/([\w-]+)/)?.[1]
      if (/^[\w-]{11}$/.test(id || ''))
        return { i: 2, url: 'https://www.youtube.com/watch?v=' + id }
    }
    if (host === 'tiktok.com' && /^\/@[\w.-]+\/video\/\d+\/?$/.test(p))
      return { i: 1, url: 'https://www.tiktok.com' + p.replace(/\/$/, '') }
    if (host === 'instagram.com' && /^\/(reel|p|tv)\/[\w-]+\/?$/.test(p))
      return {
        i: 3,
        url: 'https://www.instagram.com' + p.replace(/\/$/, '') + '/',
      }
    if (host === 'facebook.com') {
      const id =
        p.match(/^\/(?:reel|[\w.\-]+\/videos)\/(\d+)/)?.[1] ||
        (/^\/watch\/?$/.test(p) && u.searchParams.get('v'))
      if (/^\d+$/.test(id || ''))
        return { i: 0, url: 'https://www.facebook.com/watch/?v=' + id }
    }
  } catch {}
}
export function parseViews(raw) {
  const m = String(raw || '')
    .trim()
    .replace(/[๐-๙]/g, (c) => c.charCodeAt(0) - 3664)
    .match(
      /^(?:(?:ยอดดู|การดู|ยอดวิว|การรับชม|รับชม|views?)\s*[:]?\s*)?(\d+(?:,\d{3})*(?:\.\d+)?)\s*(พันล้าน|ล้าน|แสน|หมื่น|พัน|[kmb])?\s*(?:views?|ครั้ง|วิว|การรับชม)?$/i,
    )
  if (!m) return
  const scale = {
    k: 1000,
    m: 1e6,
    b: 1e9,
    พัน: 1e3,
    หมื่น: 1e4,
    แสน: 1e5,
    ล้าน: 1e6,
    พันล้าน: 1e9,
  }
  const views =
    Number(m[1].replaceAll(',', '')) * (scale[m[2]?.toLowerCase()] || 1)
  if (
    Number.isSafeInteger(Math.round(views)) &&
    (m[2] || Number.isInteger(views))
  )
    return { views: Math.round(views), estimate: !!m[2] }
}

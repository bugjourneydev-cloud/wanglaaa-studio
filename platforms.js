import { createReadStream, statSync } from 'node:fs'
import { setTimeout as sleep } from 'node:timers/promises'
const env = process.env
const tokens = [
  env.FB_PAGE_TOKEN,
  env.TIKTOK_TOKEN,
  env.YOUTUBE_TOKEN,
  env.IG_TOKEN,
]
const accounts = [env.FB_PAGE_ID, null, null, env.IG_ACCOUNT_ID]
const graph =
  'https://graph.facebook.com/' + (env.GRAPH_VERSION || 'v24.0') + '/'
const youtube = 'https://www.googleapis.com/youtube/v3/'
const tik = 'https://open.tiktokapis.com/v2/'
export const enabled = () =>
  tokens.map(
    (t, i) =>
      !!(
        t &&
        i !== 1 &&
        (i === 2 || accounts[i]) &&
        env.ALLOW_PUBLISH === 'yes'
      ),
  )
async function call(i, url, options = {}) {
  if (!tokens[i]) throw Error('missing credentials')
  const { headers, ...init } = options
  const r = await fetch(url, {
    signal: AbortSignal.timeout(120000),
    redirect: 'error',
    ...init,
    headers: { Authorization: 'Bearer ' + tokens[i], ...headers },
  })
  if (!r.ok) throw Error('API ' + r.status)
  const data = await r.json()
  if (data.error && data.error.code !== 'ok') throw Error('API error')
  return data
}
const json = (body) => ({
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
})
const form = (body) => ({ method: 'POST', body: new URLSearchParams(body) })
const yt = (path, query) =>
  call(2, youtube + path + '?' + new URLSearchParams(query))
const meta = (i, path, query = {}) =>
  call(i, graph + path + '?' + new URLSearchParams(query))
const key = (i, id) => i + ':' + id
const num = (x) => (x == null ? null : Number(x))
async function youtubeComments(videoId, owner) {
  const comments = []
  const threads = await yt('commentThreads', {
    part: 'snippet',
    videoId,
    textFormat: 'plainText',
    maxResults: 50,
  })
  for (const t of threads.items) {
    const c = t.snippet.topLevelComment
    if (
      !c.snippet.authorChannelId?.value ||
      c.snippet.authorChannelId.value === owner
    )
      continue
    let answered = false,
      pageToken = ''
    if (t.snippet.totalReplyCount)
      do {
        const page = await yt('comments', {
          part: 'snippet',
          parentId: c.id,
          pageToken,
          maxResults: 100,
        })
        answered = page.items.some(
          (a) => a.snippet.authorChannelId?.value === owner,
        )
        pageToken = page.nextPageToken
      } while (!answered && pageToken)
    if (!answered)
      comments.push({
        id: key(2, c.id),
        text: c.snippet.textDisplay,
        canReply: true,
      })
  }
  return { comments, incomplete: !!threads.nextPageToken }
}
async function youtubeData() {
  const me = (
    await yt('channels', {
      mine: true,
      part: 'statistics,contentDetails,snippet',
    })
  ).items[0]
  const feed = await yt('playlistItems', {
    playlistId: me.contentDetails.relatedPlaylists.uploads,
    part: 'contentDetails',
    maxResults: 12,
  })
  const ids = feed.items.map((v) => v.contentDetails.videoId)
  const videos = ids.length
    ? (await yt('videos', { id: ids.join(','), part: 'snippet,statistics' }))
        .items
    : []
  const clips = []
  for (const v of videos) {
    const c = {
      i: 2,
      title: v.snippet.title,
      url: 'https://www.youtube.com/watch?v=' + v.id,
      views: num(v.statistics.viewCount),
      comments: [],
      incomplete: true,
    }
    try {
      Object.assign(c, await youtubeComments(v.id, me.id))
    } catch {}
    clips.push(c)
  }
  return {
    name: me.snippet.title,
    followers: me.statistics.hiddenSubscriberCount
      ? null
      : num(me.statistics.subscriberCount),
    posts: num(me.statistics.videoCount),
    views: num(me.statistics.viewCount),
    clips,
  }
}
async function metaComments(i, id, owner) {
  const comments = [],
    fields = i === 0 ? 'id,from,message' : 'id,from,text'
  const first = await meta(i, id + '/comments', {
    fields,
    limit: 50,
    ...(i === 0 ? { filter: 'toplevel' } : {}),
  })
  let incomplete = !!first.paging?.next
  for (const c of first.data) {
    if (!c.from?.id) {
      incomplete = true
      continue
    }
    if (c.from.id === owner) continue
    let after = '',
      answered = false,
      uncertain = false
    do {
      const res = await meta(i, c.id + (i === 0 ? '/comments' : '/replies'), {
        fields: 'id,from',
        limit: 100,
        ...(after ? { after } : {}),
      })
      answered = res.data.some((a) => a.from?.id === owner)
      if (res.data.some((a) => !a.from?.id)) uncertain = true
      after = res.paging?.next && res.paging.cursors?.after
      if (res.paging?.next && !after) uncertain = true
    } while (after && !answered)
    if (uncertain) incomplete = true
    if (!answered && !uncertain)
      comments.push({
        id: key(i, c.id),
        text: c.message || c.text || 'ความคิดเห็น',
        canReply: true,
      })
  }
  return { comments, incomplete }
}
async function metaData(i) {
  const id = accounts[i]
  if (!id) throw Error('missing id')
  const me = await meta(i, id, {
    fields:
      i === 0
        ? 'id,name,followers_count'
        : 'id,username,followers_count,media_count',
  })
  const list = await meta(i, id + (i === 0 ? '/videos' : '/media'), {
    fields:
      i === 0
        ? 'id,description,permalink_url,views'
        : 'id,caption,permalink,media_type',
    limit: 12,
  })
  const clips = []
  for (const v of list.data) {
    if (i === 3 && v.media_type !== 'VIDEO') continue
    const c = {
      i,
      title: (v.caption || v.description || 'วิดีโอ').slice(0, 100),
      url:
        i === 0
          ? new URL(
              v.permalink_url || '/watch/?v=' + v.id,
              'https://www.facebook.com',
            ).href
          : v.permalink,
      views: num(v.views),
      comments: [],
      incomplete: true,
    }
    if (i === 3)
      try {
        c.views = num(
          (await meta(i, v.id + '/insights', { metric: 'views' })).data[0]
            .values[0].value,
        )
      } catch {}
    try {
      Object.assign(c, await metaComments(i, v.id, me.id))
    } catch {}
    clips.push(c)
  }
  return {
    name: me.name || me.username,
    followers: num(me.followers_count),
    posts: num(me.media_count),
    views: null,
    clips,
  }
}
async function tiktokData() {
  const me = (
    await call(
      1,
      tik + 'user/info/?fields=display_name,follower_count,video_count',
    )
  ).data.user
  const feed = (
    await call(
      1,
      tik + 'video/list/?fields=id,title,share_url,view_count',
      json({ max_count: 12 }),
    )
  ).data
  return {
    name: me.display_name,
    followers: num(me.follower_count),
    posts: num(me.video_count),
    views: null,
    clips: feed.videos.map((v) => ({
      i: 1,
      title: v.title || 'TikTok',
      views: num(v.view_count),
      url: v.share_url,
      incomplete: true,
      comments: [],
    })),
  }
}
export function syncChannel(i) {
  return i === 2 ? youtubeData() : i === 1 ? tiktokData() : metaData(i)
}
export async function reply(i, id, message) {
  const raw = encodeURIComponent(id.slice(2))
  if (i === 2)
    return call(
      i,
      youtube + 'comments?part=snippet',
      json({ snippet: { parentId: id.slice(2), textOriginal: message } }),
    )
  if (i === 0 || i === 3)
    return call(
      i,
      graph + raw + (i === 0 ? '/comments' : '/replies'),
      form({ message }),
    )
  throw Error('unsupported')
}
export async function publish(i, job, file) {
  if (!enabled()[i]) throw Error('publishing disabled')
  const size = statSync(file).size
  const stream = () => ({
    duplex: 'half',
    body: createReadStream(file),
    signal: AbortSignal.timeout(900000),
    redirect: 'error',
  })
  if (i === 2) {
    const start = await fetch(
      'https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status',
      {
        ...json({
          snippet: { title: job.title, description: job.caption },
          status: { privacyStatus: job.privacy },
        }),
        headers: {
          Authorization: 'Bearer ' + tokens[i],
          'Content-Type': 'application/json',
          'X-Upload-Content-Type': 'video/mp4',
          'X-Upload-Content-Length': String(size),
        },
        signal: AbortSignal.timeout(30000),
        redirect: 'error',
      },
    )
    if (!start.ok) throw Error('session')
    const url = new URL(start.headers.get('location'))
    if (url.protocol !== 'https:' || !url.hostname.endsWith('.googleapis.com'))
      throw Error('unexpected host')
    const result = await call(i, url, {
      ...stream(),
      method: 'PUT',
      headers: { 'Content-Length': String(size), 'Content-Type': 'video/mp4' },
    })
    return result.id ? 'accepted' : 'check'
  }
  const route = graph + accounts[i] + (i === 0 ? '/video_reels' : '/media')
  const session = await call(
    i,
    route,
    form(
      i === 0
        ? { upload_phase: 'start' }
        : {
            media_type: 'REELS',
            upload_type: 'resumable',
            caption: job.caption,
          },
    ),
  )
  const url = new URL(session.upload_url || session.uri)
  if (
    url.protocol !== 'https:' ||
    !['rupload.facebook.com', 'rupload.instagram.com'].includes(url.hostname)
  )
    throw Error('unexpected host')
  await call(i, url, {
    ...stream(),
    method: 'POST',
    headers: {
      Authorization: 'OAuth ' + tokens[i],
      offset: '0',
      file_size: String(size),
      'Content-Length': String(size),
      'Content-Type': 'application/octet-stream',
    },
  })
  if (i === 0) {
    const finish = await call(
      i,
      route,
      form({
        upload_phase: 'finish',
        video_id: session.video_id,
        video_state: 'PUBLISHED',
        title: job.title,
        description: job.caption,
      }),
    )
    return finish.success ? 'accepted' : 'check'
  }
  for (let n = 0; n < 20; n++) {
    await sleep(15000)
    const result = await meta(i, session.id, { fields: 'status_code' })
    if (result.status_code === 'FINISHED') {
      const post = await call(
        i,
        graph + accounts[i] + '/media_publish',
        form({ creation_id: session.id }),
      )
      return post.id ? 'accepted' : 'check'
    }
    if (['ERROR', 'EXPIRED'].includes(result.status_code)) break
  }
  return 'check'
}

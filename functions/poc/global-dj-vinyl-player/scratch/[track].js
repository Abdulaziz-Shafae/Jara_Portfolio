const tracks = new Set(['alrawabi.mp3', 'lowkey.mp3', 'dawaran.mp3', 'asli.mp3', '3arabiya.mp3', '966.mp3'])
const audioOrigin = 'https://pub-e3e7d5ad35914c7f92be11355fa1b577.r2.dev'

export async function onRequestGet({ params }) {
  if (!tracks.has(params.track)) return new Response('Track not found', { status: 404 })
  const upstream = await fetch(`${audioOrigin}/${params.track}?jara-scratch=1`)
  if (!upstream.ok) return new Response('Audio unavailable', { status: 502 })
  return new Response(upstream.body, {
    headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'public, max-age=3600' },
  })
}

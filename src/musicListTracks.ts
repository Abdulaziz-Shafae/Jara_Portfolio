import { alRawabiArtwork } from './tracks'

export const platforms = [
  { id: 'youtube', name: 'YouTube', icon: 'youtube.png' },
  { id: 'spotify', name: 'Spotify', icon: 'spotify.png' },
  { id: 'apple', name: 'Apple Music', icon: 'apple-music.png' },
  { id: 'anghami', name: 'Anghami', icon: 'anghami.png' },
] as const

type Platform = typeof platforms[number]['id']

export interface MusicListTrack {
  title: string
  language?: 'ar'
  year: number
  cover: string
  roundedCover?: boolean
  record?: string
  subtitle?: string
  credit?: string
  star?: boolean
  story?: boolean
  art?: string
  links?: Partial<Record<Platform, string>>
}

const nationalDay: MusicListTrack = {
  title: '966', year: 2020, cover: 'b230d.png', subtitle: 'Single · Saudi National Day release',
  story: true, links: { youtube: 'https://www.youtube.com/watch?v=hpAs1ZFubUM',
    spotify: 'https://open.spotify.com/track/3PflE6uFFthNWVo0kgLUdX' },
}

const arabiya: MusicListTrack = {
  title: '3ARABIYA', year: 2025, cover: 'ed884.png', story: true,
  links: { apple: 'https://music.apple.com/us/album/3arabiya-single/1841217674' },
}

export const chapters: { heading: string; tracks: MusicListTrack[] }[] = [
  { heading: 'SAUDI FOCUS', tracks: [
    { title: 'S.A.U.D.I', year: 2025, cover: '6e1e2.png', art: '268b2.png', star: true,
      links: { youtube: 'https://www.youtube.com/watch?v=LcxA8q7McPw' } },
    { ...nationalDay, record: 'c74cb.svg' },
    { title: 'JEDDAH CITY', year: 2026, cover: '0fb94.png', subtitle: 'Music video',
      links: { youtube: 'https://www.youtube.com/watch?v=1Xturh7x8pU' } },
    arabiya,
  ] },
  { heading: 'STORIES', tracks: [
    { ...nationalDay, star: true },
    { title: 'AFA', year: 2022, cover: '3a846.png', roundedCover: true, subtitle: 'Music video', story: true,
      links: { youtube: 'https://www.youtube.com/watch?v=_5LLD1jphP4', apple: 'https://music.apple.com/us/song/1641366103',
        spotify: 'https://open.spotify.com/track/61sFahxJGZjEQgASy45VTX', anghami: 'https://play.anghami.com/video/1074536263' } },
    { title: 'BAKTOM', year: 2023, cover: '8c47a.png', story: true,
      links: { spotify: 'https://open.spotify.com/track/00RZAphqszZAEbYc4iZIvv', apple: 'https://music.apple.com/us/album/baktom/1710537359?i=1710537365' } },
    { title: '3ADI', year: 2023, cover: 'f122b.png', star: true, story: true,
      links: { apple: 'https://music.apple.com/us/song/1699611905' } },
    { title: 'FEESH', year: 2024, cover: '64250.png', story: true },
    arabiya,
    { title: 'MAKANI', year: 2025, cover: '40766.png', roundedCover: true, subtitle: 'Music video', story: true,
      links: { youtube: 'https://www.youtube.com/watch?v=0TnkOxx7JLs', apple: 'https://music.apple.com/us/song/1790960619' } },
    { title: 'MORALS', year: 2025, cover: '6be2d.png', subtitle: 'Single · UK drill · music video', star: true, story: true },
  ] },
  { heading: 'SHOWS', tracks: [
    { title: 'مدرسة الروابي', language: 'ar', year: 2021, cover: alRawabiArtwork, roundedCover: true, subtitle: 'Anthem remix · with El Far3i',
      credit: 'Soundtrack · Netflix · AlRawabi School for Girls',
      links: { youtube: 'https://www.youtube.com/watch?v=fx2oLCxSlHU', anghami: 'https://play.anghami.com/song/1026647999',
        apple: 'https://music.apple.com/us/album/alrawabi-anthem-remix-single/1658422060' } },
  ] },
  { heading: 'BRANDS', tracks: [
    { title: 'JEET - LIPTON ICE TEA', year: 2023, cover: '0dc73.png', subtitle: 'Brand · Artist album',
      links: { anghami: 'https://play.anghami.com/song/1100066054' } },
  ] },
]

export const musicListAsset = (file: string) => file.startsWith('/') ? file : '/music-list/' + file

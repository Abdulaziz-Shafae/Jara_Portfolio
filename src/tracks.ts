const audioBaseUrl = 'https://pub-e3e7d5ad35914c7f92be11355fa1b577.r2.dev'

export interface Track {
  title: string
  artwork: string
  audio: string
}

export const alRawabiArtwork = '/music-list/33ae5.png'

export const tracks: Track[] = [
  { title: 'AlRawabi Anthem Remix', artwork: alRawabiArtwork, audio: audioBaseUrl + '/alrawabi.mp3' },
  { title: 'Lowkey', artwork: 'c743a.png', audio: audioBaseUrl + '/lowkey.mp3' },
  { title: 'DAWARAN', artwork: 'fc866.png', audio: audioBaseUrl + '/dawaran.mp3' },
  { title: 'Asil', artwork: '61f0f.png', audio: audioBaseUrl + '/asli.mp3' },
  { title: '3ARABIYA', artwork: 'c183f.png', audio: audioBaseUrl + '/3arabiya.mp3' },
  { title: '966', artwork: 'f2ee7.png', audio: audioBaseUrl + '/966.mp3' },
]

export const asset = (filename: string) => filename.startsWith('/') ? filename : '/music/' + filename

// Durations from loadedmetadata on the six R2 masters, indexed by crate slot.
export const trackDurations = [117.81805, 160.055147, 150.813605, 174.706939, 159.056689, 209.74585]
export const listeningOrder = [2, 1, 0, 5, 4, 3]

export function displayTitle(track: Track) {
  if (track === tracks[1]) return 'LOWKEY'
  if (track === tracks[3]) return 'ASLI'
  return track.title
}

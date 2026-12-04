const audioBaseUrl = 'https://pub-e3e7d5ad35914c7f92be11355fa1b577.r2.dev'

export interface Track {
  title: string
  artwork: string
  audio: string
}

export const tracks: Track[] = [
  { title: 'AlRawabi Anthem Remix', artwork: '48c49.png', audio: audioBaseUrl + '/alrawabi.mp3' },
  { title: 'Lowkey', artwork: 'c743a.png', audio: audioBaseUrl + '/lowkey.mp3' },
  { title: 'DAWARAN', artwork: 'fc866.png', audio: audioBaseUrl + '/dawaran.mp3' },
  { title: 'Asil', artwork: '61f0f.png', audio: audioBaseUrl + '/asli.mp3' },
  { title: '3ARABIYA', artwork: 'c183f.png', audio: audioBaseUrl + '/3arabiya.mp3' },
  { title: '966', artwork: 'f2ee7.png', audio: audioBaseUrl + '/966.mp3' },
]

export const asset = (filename: string) => '/music/' + filename

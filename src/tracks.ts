export interface Track {
  title: string
  artwork: string
  duration: number
  audio?: string
}

export const tracks: Track[] = [
  { title: 'مدرسة الروابي', artwork: '48c49.png', duration: 180 },
  { title: 'Lowkey', artwork: 'c743a.png', duration: 180 },
  { title: 'DAWARAN', artwork: 'fc866.png', duration: 180 },
  { title: 'Asil', artwork: '61f0f.png', duration: 180 },
  { title: 'عربية', artwork: 'c183f.png', duration: 180 },
  { title: '966', artwork: 'f2ee7.png', duration: 180 },
]

export const asset = (filename: string) => '/music/' + filename

export const pages = [
  { number: 1, title: 'JARA in the Press', detail: 'Issue 01. Press archive, 2026. 13 features. Saudi Arabia’s first female rapper.' },
  { number: 2, title: 'Contents', detail: 'In this issue' },
  { number: 3, title: 'Arab News', detail: 'Meet Jara, the artist taking Saudi Arabia’s rap scene by storm. 6 Arab female artists to keep on repeat.' },
  { number: 4, title: 'Mille Arabia', detail: 'The Saudi Rappers You Need To Be Listening to Right Now' },
  { number: 5, title: 'Virgin Radio Dubai', detail: 'Jara – Regional Artist Spotlight' },
  { number: 6, title: 'Harper’s Bazaar Arabia', detail: 'Bold Moves and Beautiful Accidents: Saudi Rapper Jara On Mental Health And Making Change Happen' },
  { number: 7, title: 'What’s On', detail: 'Regional Artist Spotlight interview with Jara' },
  { number: 8, title: 'CNN Arabic', detail: 'السعودية جارا تمرر رسائلها إلى النساء من خلال أغاني الراب' },
  { number: 9, title: 'Vogue Arabia', detail: 'Portrait of Jara' },
  { number: 10, title: 'ELLE Arabia', detail: 'حوار شيّق مع مغنية الراب السعودية جارا' },
  { number: 11, title: 'Numéro Netherlands', detail: 'In Conversation with Jara, Saudi Arabia’s Hip-Hop Gem' },
  { number: 16, title: 'Jamalouki back cover', detail: 'تعلّمي أن تقعي في حبّ طاقتك الأنثوية، عندها ستتمكّنين من تغيير حياتك.' },
]

export const desktop = [[1], [2, 3], [4, 5], [6, 7], [8, 9], [10, 11], [16]]
export const mobile = pages.map(page => [page.number])

export const articleLinks: Record<number, { url: string; x: number; y: number; printed?: boolean }> = {
  3: { url: 'https://www.arabnews.com/art-culture/meet-jara-the-artist-taking-saudi-arabias-rap-scene-by-storm-1776691', x: 40, y: 534 },
  4: { url: 'https://www.milleworld.com/saudi-rappers-you-need-to-be-listening-to/', x: 46, y: 544, printed: false },
  5: { url: 'https://www.virginradiodubai.com/trending/regional-artist-spotlight/jara-regional-artist-spotlight/', x: 287, y: 544 },
  6: { url: 'https://www.harpersbazaararabia.com/culture/celebrity/saudi-rapper-jara', x: 288, y: 542 },
  7: { url: 'https://whatson.ae/2021/05/drumroll-please-the-next-featured-act-for-the-regional-artist-spotlight-is/', x: 287, y: 542 },
  8: { url: 'https://arabic.cnn.com/style/video/2023/09/19/v143625-jara-saudi-rapper', x: 159, y: 543 },
  10: { url: 'https://ellearabia.com/حوار-شيّق-مع-مغنية-الراب-السعودية-جارا', x: 288, y: 544, printed: false },
  16: { url: 'https://jamalouki.net/لايف-ستايل/منوعات/مقابلة-مع-مغنية-الراب-السعودية-jara', x: 286, y: 550, printed: false },
}

export function pageAsset(number: number) {
  return '/press-magazine/' + number + '.webp'
}

// The projects, in reading order: the image on the home card, the tint of the section behind it,
// and the slug of its own page (/work/<slug>/ and /ar/work/<slug>/).
export const cases = [
  { id: 'canva', slug: 'canva-course', cover: 'canva-01', pos: '50% 50%', tint: '#efeaff' },
  { id: 'booth', slug: 'cat-booth', cover: 'booth-09', pos: '58% 60%', tint: '#ffe9e2' },
  { id: 'helloworld', slug: 'hello-world-x', cover: 'speaker-01', pos: '50% 34%', tint: '#ecece8' },
  { id: 'podcat', slug: 'podcat', cover: 'podcat-02', pos: '50% 20%', tint: '#ffe6ee' },
  { id: 'station', slug: 'cat-station', cover: 'station-01', pos: '50% 30%', tint: '#e7f1e4' },
  { id: 'catathon', slug: 'catathon', cover: 'poster:catathon-01', pos: '50% 40%', tint: '#e2f0ea' },
  { id: 'scoop', slug: 'cat-scoop', cover: 'scoop-02', pos: '50% 40%', tint: '#fff0dc' },
] as const;

export type CaseId = (typeof cases)[number]['id'];

// Three languages of the canvas: English, Russian, Japanese. The key is the English string from the code and from works.ts, so the data are the same for all languages.
// Everything that is not in English is in this file, the rest of the code has only English in it.
// The language of the page is in <html lang>. On the server (Canvas.astro) the language is passed as the second argument.
// There must be no new text without a translation: tests/canvas.test.ts looks for strings that ROWS does not have.
export const LANGS = ['en', 'ru', 'ja'] as const
export type Lang = typeof LANGS[number]
export const LANG: Lang = typeof document === 'undefined' ? 'en' : (LANGS.find(l => l === document.documentElement.lang) ?? 'en')
/** the name of each language in the language itself */
export const NAMES: Record<Lang, string> = { en: 'English', ru: 'Русский', ja: '日本語' }

/** [English, Russian, Japanese]; # stands for a number: “Work 07”, “Piece 2” */
const ROWS: [string, string, string][] = [
  // sections
  ['Commissions', 'Заказы', '依頼'],
  ['Projects 2026', 'Проекты 2026', 'プロジェクト 2026'],
  ['Projects 2025', 'Проекты 2025', 'プロジェクト 2025'],
  ['Projects 2023–2024', 'Проекты 2023–2024', 'プロジェクト 2023–2024'],
  ['Handmade', 'Сделано руками', 'ハンドメイド'],
  ['Rental', 'Аренда', 'レンタル'],
  // menu and controls
  ['Portfolio', 'Портфолио', 'ポートフォリオ'],
  ['All works', 'Все работы', 'すべての作品'],
  ['All', 'Все', 'すべて'],
  ['Index', 'Список', '一覧'],
  ['Index of works', 'Список работ', '作品一覧'],
  ['Sections', 'Разделы', 'セクション'],
  ['Close', 'Закрыть', '閉じる'],
  ['Start', 'Начало', 'はじめ'],
  ['Scroll ↓', 'Листайте ↓', 'スクロール ↓'],
  ['Back to start ↑', 'В начало ↑', 'はじめに戻る ↑'],
  ['Language', 'Язык', '言語'],
  ['Design and development: Pontelis ↗', 'Дизайн и разработка: Pontelis ↗', 'デザイン・開発: Pontelis ↗'],
  ['Team', 'Команда', 'チーム'],
  // the first screen and the finale
  ['“One line from the author goes here, two rows at most”', '«Здесь одна фраза от автора, не длиннее двух строк»', '「ここに作者のひとこと。長くても二行」'],
  ['A short text about you: who you are, what you do and for whom. Three lines is a good length.', 'Короткий текст о себе: кто вы, что делаете и для кого. Хорошо, когда он помещается в три строки.', '短い自己紹介：名前、仕事の内容、お客さま。三行に収まるくらいがちょうどいい長さです。'],
  ['For work, write here', 'По работе пишите сюда', 'お仕事のご相談はこちら'],
  ['Portrait of the author', 'Портрет автора', '作者のポートレート'],
  ['The animated canvas needs WebGL 2. This is its simple version.', 'Полотну с анимацией нужен WebGL 2. Здесь его простая версия.', 'アニメーション版には WebGL 2 が必要です。これはシンプル版です。'],
  // the HTML layer (Plain.astro)
  ['In short', 'Коротко', '概要'],
  ['Name', 'Имя', '名前'],
  ['Profession and city', 'Профессия и город', '職業と拠点'],
  ['Profession, city', 'Профессия, город', '職業、都市'],
  ['Services', 'Услуги', 'サービス'],
  ['What can be commissioned, separated by commas', 'Что можно заказать, через запятую', '依頼できること'],
  ['Works', 'Работы', '作品'],
  ['Contact', 'Связаться', '連絡先'],
  ['Pieces', 'Вещи', 'アイテム'],
  ['Other works', 'Другие работы', 'ほかの作品'],
  // titles and lines under works: in parts between “ · ”
  ['Pieces to rent', 'Вещи напрокат', 'レンタルのアイテム'],
  ['Role', 'Роль', '役割'],
  ['photo @photo', 'фото @photo', '写真 @photo'],
  ['photo Name Surname', 'фото Name Surname', '写真 Name Surname'],
  ['Piece @brand', 'Вещь @brand', 'アイテム @brand'],
  ['piece @brand, piece @brand', 'вещь @brand, вещь @brand', 'アイテム @brand、アイテム @brand'],
  ['One photo on black', 'Одно фото на чёрном', '黒地に一枚'],
  ['“One line about the rental”', '«Одна фраза об аренде»', '「レンタルについてひとこと」'],
  ['Look breakdown', 'Разбор образа', 'ルックの内訳'],
  ['plus a piece @brand', 'ещё вещь @brand', 'ほかに @brand'],
  // the team of the shoot
  ['Photo', 'Фото', '写真'], ['Production', 'Продакшн', 'プロダクション'], ['Models', 'Модели', 'モデル'], ['Model', 'Модель', 'モデル'], ['Video', 'Видео', '映像'],
  ['Lighting', 'Свет', '照明'], ['Hair', 'Волосы', 'ヘア'], ['Make-up', 'Макияж', 'メイク'], ['Nails', 'Маникюр', 'ネイル'],
  ['Make-up and hair', 'Макияж и волосы', 'ヘアメイク'], ['Thanks to', 'Спасибо', 'Special thanks'],
  // stories under works and close-ups
  ['video', 'видео', '動画'],
  ['from two series, 4 frames', 'из двух серий, 4 кадра', '2つのシリーズより、4枚'],
  ['one trip, 11 frames', 'одна поездка, 11 кадров', 'ひとつの旅、11枚'],
  ['Series caption', 'Подпись к серии', 'シリーズのキャプション'],
  ['The whole post', 'Пост целиком', '投稿のすべて'],
  ['From the post', 'Кадры из поста', '投稿より'],
  ['post caption', 'подпись к посту', '投稿のキャプション'],
  // one piece, different looks (looks.ts)
  ['“One line from the author about this piece”', '«Одна фраза автора об этой вещи»', '「このアイテムについて作者のひとこと」'],
  ['what else is worn, in one line', 'что ещё надето, одной строкой', 'ほかに着ているもの、一行で'],
  // rental
  ['Five pieces and rental', 'Пять вещей и аренда', '5つのアイテムとレンタル'],
  ['material and how it was made', 'материал и как сделано', '素材と作り方'], ['handmade', 'ручная работа', 'ハンドメイド'],
  ['One line from the author about this piece', 'Одна фраза автора об этой вещи', 'このアイテムについて作者のひとこと'],
  ['A short line', 'Короткая фраза', '短いひとこと'],
  ['A longer line that takes two rows and shows how much room there is under an open piece', 'Фраза подлиннее, она занимает две строки и показывает, сколько места есть под раскрытой вещью', '二行になる長めの文。開いたアイテムの下にどれだけ余白があるかを示します'],
  // titles with a number
  ['Work #', 'Работа #', '作品 #'], ['Piece #', 'Вещь #', 'アイテム #'], ['Part #', 'Часть #', 'パート #'], ['Look #', 'Образ #', 'ルック #'],
  ['Work # with a long title', 'Работа # с длинным названием', '作品 #、長いタイトル'],
  ['Work # with a long title that takes two rows', 'Работа # с длинным названием, которое встаёт в две строки', '作品 #、二行になる長いタイトルの作品'],
  // descriptions for search engines (addr.ts)
  ['A description of the site for search engines, one or two sentences.', 'Описание сайта для поиска, одна или две фразы.', '検索エンジン向けのサイトの説明。一、二文で。'],
  ['A description of work # for search engines: what it is, for whom and who shot it.', 'Описание работы # для поиска: что это, для кого и кто снимал.', '作品 # の検索エンジン向けの説明：内容、依頼主、撮影者。'],
  ['A description of the rental page for search engines.', 'Описание страницы проката для поиска.', 'レンタルページの検索エンジン向けの説明。'],
  // what is on the photos (alt.ts)
  ['Grey placeholder: a half-length figure', 'Серая заглушка: фигура по пояс', 'グレーの仮画像：上半身の人物'],
  // an address that does not exist (404.astro)
  ['This page does not exist.', 'Такой страницы нет.', 'このページはありません。'],
]
const DICT = { ru: new Map(ROWS.map(r => [r[0], r[1]])), ja: new Map(ROWS.map(r => [r[0], r[2]])) }

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']
/** Russian has two forms: “March 2026” and “5 March” */
const MONTHS_RU = ['январь', 'февраль', 'март', 'апрель', 'май', 'июнь', 'июль', 'август', 'сентябрь', 'октябрь', 'ноябрь', 'декабрь']
const MONTHS_OF_RU = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря']

/** the translation of a string. A string made of parts with “ · ” is translated part by part, numbers and “October 2026” are worked out here; what is not in the dictionary stays as it is */
export function T(s: string, lang: Lang = LANG): string {
  if (lang === 'en') return s
  const hit = DICT[lang].get(s); if (hit !== undefined) return hit
  if (s.includes(' · ')) return s.split(' · ').map(p => T(p, lang)).join(' · ')
  const n = /\d+/.exec(s)?.[0], num = n && DICT[lang].get(s.replace(n, '#')); if (num) return num.replace('#', n)
  const m = /^([A-Z][a-z]+) (\d{4})$/.exec(s), k = m ? MONTHS.indexOf(m[1]) : -1
  return m && k >= 0 ? (lang === 'ru' ? `${MONTHS_RU[k]} ${m[2]}` : `${m[2]}年${k + 1}月`) : s
}
/** a day: [year, month, day] */
export const day = (d: [number, number, number] | null, lang: Lang = LANG) => !d ? '' :
  lang === 'ru' ? `${d[2]} ${MONTHS_OF_RU[d[1] - 1]} ${d[0]}` : lang === 'ja' ? `${d[0]}年${d[1]}月${d[2]}日` : `${d[2]} ${MONTHS[d[1] - 1]} ${d[0]}`
/** the form a Russian word takes after a number: one for 1, another for 2 to 4, the third for 5 and more */
const form = (n: number, a: string, b: string, c: string) => n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? b : c
export const frames = (n: number, lang: Lang = LANG) => lang === 'ru' ? `${n} ${form(n, 'кадр', 'кадра', 'кадров')}` : lang === 'ja' ? `${n}枚` : `${n} ${n === 1 ? 'frame' : 'frames'}`
export const works = (n: number, lang: Lang = LANG) => lang === 'ru' ? `${n} ${form(n, 'работа', 'работы', 'работ')}` : lang === 'ja' ? `${n}作品` : `${n} ${n === 1 ? 'work' : 'works'}`
/** “6 frames and 2 videos” */
export const framesAndVideos = (f: number, v: number, lang: Lang = LANG) => frames(f, lang) + (!v ? '' : lang === 'ru' ? ` и ${v} видео` : lang === 'ja' ? `と動画${v}本` : ` and ${v} ${v === 1 ? 'video' : 'videos'}`)
/** “frame 3”: the caption of a frame of a post, for alt */
export const frameNo = (n: number, lang: Lang = LANG) => ({ en: `frame ${n}`, ru: `кадр ${n}`, ja: `カット${n}` })[lang]
/** alt of a frame that has no description yet (alt.ts) */
export const placeholder = (f: string, lang: Lang) => ({ en: `Placeholder for frame ${f}`, ru: `Заглушка кадра ${f}`, ja: `仮画像 ${f}` })[lang]
export const quote = (s: string, lang: Lang = LANG) => ({ en: `“${s}”`, ru: `«${s}»`, ja: `「${s}」` })[lang]
/** lines with a number or a title inside the phrase */
export const say = {
  story: (t: string) => ({ en: 'Story: ', ru: 'Рассказ: ', ja: 'ストーリー：' })[LANG] + t,
  below: (f: string, part = false) => ({ en: `below: ${part ? 'from the post' : 'the whole post'}, ${f} ↓`, ru: `ниже: ${part ? 'из поста' : 'весь пост'}, ${f} ↓`, ja: `下へ：投稿${part ? 'より' : 'のすべて'}、${f} ↓` })[LANG],
  /** part: only a part of the post is shown */
  post: (f: string, d: string, part = false) => ({ en: `${part ? 'from the post' : 'the whole post'}, ${f} · ${d}`, ru: `${part ? 'из поста' : 'весь пост'}, ${f} · ${d}`, ja: `投稿${part ? 'より' : 'のすべて'}、${f} · ${d}` })[LANG],
  under: (c: string) => ({ en: `${c} below\u00a0↓`, ru: `ниже ${c}\u00a0↓`, ja: `下に${c}\u00a0↓` })[LANG],
  face: (n: number) => ({ en: `face · ${frames(n)} of the post below`, ru: `лицо · ниже ${String(n).padStart(2, '0')} ${frames(n, 'ru').split(' ')[1]} поста`, ja: `顔 · 下に投稿の${frames(n)}` })[LANG],
  next: (t: string) => ({ en: 'next  ', ru: 'дальше  ', ja: '次へ  ' })[LANG] + (t || ({ en: 'all works', ru: 'все работы', ja: 'すべての作品' })[LANG]) + '  →',
}

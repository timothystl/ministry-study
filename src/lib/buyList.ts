import { amazonSearchUrl } from './amazon'
import type { Library } from './model'
import type { WishlistRow } from './wishlist'

// A reading or buy list kept as Markdown: "## Section" headings and "**Sub-section**" lines become
// categories (a book's topics), and each "- [ ] [Title](link) — Author (year). Note." line is a
// book. A ticked box ("[x]") means it is already ordered or on the shelf, so it comes in as owned.
// Research papers (links to Google Scholar) are not books and are left out.
export interface BuyListResult {
  rows: WishlistRow[]
  owned: number
  papers: number
  categories: string[]
}
const plain = (text: string) => text.replace(/[*_`]/g, '').replace(/\s+/g, ' ').trim()
const initial = /(^|\s)[A-Za-z]\.$/
const label = /^(ed|eds|trans|tr|rev|dr)\.?$/i
// "Author (year). Note", or "Author. Note" when there is no year.
export function parseCredit(rest: string): { author: string; year: string; note: string } {
  const text = plain(rest)
  const paren = /^(.*?)\s*\(([^)]*)\)\s*\.?\s*(.*)$/.exec(text)
  if (paren) {
    const year = /\b(1[0-9]{3}|20[0-9]{2})\b(?!s)/.exec(paren[2])?.[1] || ''
    const note = [year ? '' : paren[2], paren[3]].filter(Boolean).join('. ')
    return { author: paren[1].replace(/\.$/, '').trim(), year, note: note.trim() }
  }
  const parts = text.split(/(?<=\.)\s+(?=[A-Z"“])/)
  let author = parts.shift() || ''
  while (parts.length && (initial.test(author) || label.test(author.replace(/\.$/, ''))))
    author = `${author} ${parts.shift()}`
  const prefixed = /^(?:eds?|ed)\.\s+(.*)$/i.exec(author)
  return {
    author: (prefixed ? prefixed[1] : author).replace(/\.$/, '').trim(),
    year: '',
    note: parts.join(' ').trim(),
  }
}
export function parseBuyList(markdown: string): BuyListResult {
  const rows: WishlistRow[] = []
  const categories: string[] = []
  let section = ''
  let sub = ''
  let owned = 0
  let papers = 0
  for (const line of markdown.replace(/^﻿/, '').split(/\r?\n/)) {
    const heading = /^##\s+(.+?)\s*$/.exec(line)
    if (heading) {
      section = plain(heading[1])
      sub = ''
      continue
    }
    const subheading = /^\*\*(.+?)\*\*\s*$/.exec(line.trim())
    if (subheading) {
      sub = plain(subheading[1])
      continue
    }
    if (/^\s*[-*]\s+\[.+?\]\(\S*scholar\.google\.\S*?\)/i.test(line)) {
      papers++
      continue
    }
    const item = /^\s*[-*]\s+\[([ xX])\]\s+\[(.+?)\]\((\S+?)\)\s*(?:[—–-]\s*(.*))?$/.exec(line)
    if (!item) continue
    if (/scholar\.google\./i.test(item[3])) {
      papers++
      continue
    }
    const credit = parseCredit(item[4] || '')
    const topics = [section, sub].filter(Boolean)
    for (const t of topics) if (!categories.includes(t)) categories.push(t)
    const have = item[1].toLowerCase() === 'x'
    if (have) owned++
    rows.push({
      title: plain(item[2]),
      author: credit.author,
      year: credit.year,
      notes: credit.note,
      topics,
      owned: have,
      source: 'Reading list',
      sourceMetadata: { 'Reading list link': item[3] },
    })
  }
  if (!rows.length)
    throw new Error(
      'No books were found. Each book is a line like "- [ ] [Title](link) — Author (year)".',
    )
  if (rows.length > 2000) throw new Error('Please import at most 2,000 books at a time.')
  return { rows, owned, papers, categories }
}

// The wishlist as a Markdown buy list, grouped by category, each book linked to a search on Amazon.
// Amazon does not let other sites add to a wishlist, so this is the way to take the list there.
export function buyListMarkdown(library: Library, now = new Date()): string {
  const books = library.books.filter((b) => b.wishlist)
  const groups = new Map<string, typeof books>()
  for (const b of books) {
    const key = b.topics.length ? b.topics.slice(0, 2).join(' › ') : 'Not yet sorted'
    groups.set(key, [...(groups.get(key) || []), b])
  }
  const out = [
    '# Buy list',
    '',
    `${books.length} books on your wishlist, ${now.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}. Each links to Amazon's book search so you can choose the edition. Tick the box once it is ordered.`,
  ]
  let lastSection = ''
  for (const [key, list] of [...groups].sort((a, b) => a[0].localeCompare(b[0]))) {
    const [section, sub] = key.split(' › ')
    if (section !== lastSection) {
      out.push('', `## ${section}`, '')
      lastSection = section
    } else out.push('')
    if (sub) out.push(`**${sub}**`, '')
    for (const b of list.sort((x, y) => x.title.localeCompare(y.title))) {
      const credit = [b.author, b.year && `(${b.year})`].filter(Boolean).join(' ')
      const note = b.notes.replace(/\s+/g, ' ').trim()
      out.push(
        `- [ ] [${b.title.replace(/[[\]]/g, '')}](${amazonSearchUrl(b)})${credit ? ` — ${credit}` : ''}${note ? `${credit ? '.' : ' —'} ${note}` : ''}`,
      )
    }
  }
  return out.join('\n') + '\n'
}

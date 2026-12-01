import { describe, expect, it } from 'vitest'
import { buyListMarkdown, parseBuyList, parseCredit } from './buyList'
import { blankBook, type Library } from './model'
import { previewWishlist } from './wishlist'

// Invented books: the real reading list stays out of this public repository.
const SAMPLE = `# Buy list

Every book from an invented reading list.

## Start here: first two to order

- [ ] [The Quiet Garden](https://www.amazon.com/s?k=The+Quiet+Garden+Ada+Vale&i=stripbooks) — Ada Vale (2026). Friction.
- [x] [Bread and Bells](https://www.amazon.com/s?k=Bread+and+Bells&i=stripbooks) — Ben Orchard and Cora Lane (2008). Already on the shelf.

## The shelf beyond

Notes about the shelf.

**Catholic**

- [ ] [Waiting Rooms](https://www.amazon.com/s?k=Waiting+Rooms&i=stripbooks) — Dr. Mia Stone. Contains "Reflections on Waiting."
- [ ] [Collected Sermons](https://www.amazon.com/s?k=Collected+Sermons&i=stripbooks) — ed. Rob Hale and Sue Park. A one-volume source.
- [ ] [Old Letters](https://www.amazon.com/s?k=Old+Letters&i=stripbooks) — Anne of Elm (late 1300s)

**Reformed**

- [ ] [Small Mercies](https://www.amazon.com/s?k=Small+Mercies&i=stripbooks) — G. K. Reed. Contains "Why Work?"

## Papers

- ["A Study of Waiting"](https://scholar.google.com/scholar?q=study+of+waiting) — Pat Doe (2001)
`
const library = (): Library => ({
  version: 1,
  books: [],
  series: [],
  loans: [],
  sermons: [],
  prayers: [],
  prayerSets: [],
  notes: [],
  hymns: [],
  liturgies: [],
  resources: [],
  ideaSources: [],
  visuals: [],
  sample: false,
})

describe('reading list', () => {
  it('reads sections as categories, and each book with its author, year and note', () => {
    const { rows, owned, papers, categories } = parseBuyList(SAMPLE)
    expect(rows).toHaveLength(6)
    expect(papers).toBe(1)
    expect(owned).toBe(1)
    expect(categories).toEqual([
      'Start here: first two to order',
      'The shelf beyond',
      'Catholic',
      'Reformed',
    ])
    expect(rows[0]).toMatchObject({
      title: 'The Quiet Garden',
      author: 'Ada Vale',
      year: '2026',
      notes: 'Friction.',
      topics: ['Start here: first two to order'],
      owned: false,
    })
    expect(rows[1]).toMatchObject({ owned: true, author: 'Ben Orchard and Cora Lane' })
    expect(rows[2]).toMatchObject({
      author: 'Dr. Mia Stone',
      notes: 'Contains "Reflections on Waiting."',
      topics: ['The shelf beyond', 'Catholic'],
    })
    expect(rows[3].author).toBe('Rob Hale and Sue Park')
    expect(rows[4]).toMatchObject({ author: 'Anne of Elm', year: '', notes: 'late 1300s' })
    expect(rows[5].author).toBe('G. K. Reed')
    expect(() => parseBuyList('# nothing here')).toThrow(/No books/)
  })
  it('splits credits with initials, editors and parentheses', () => {
    expect(parseCredit('K. Anders Ericsson and Robert Pool (2016)')).toEqual({
      author: 'K. Anders Ericsson and Robert Pool',
      year: '2016',
      note: '',
    })
    expect(parseCredit('Dorothy L. Sayers. Contains "Why Work?"')).toEqual({
      author: 'Dorothy L. Sayers',
      year: '',
      note: 'Contains "Why Work?"',
    })
    expect(parseCredit('Thomas Chalmers')).toEqual({
      author: 'Thomas Chalmers',
      year: '',
      note: '',
    })
  })
  it('adds the books as a categorized wishlist, owned ones as owned, and categorizes existing books', () => {
    const { rows } = parseBuyList(SAMPLE)
    const existing = {
      ...blankBook(),
      title: 'Small Mercies',
      author: 'G. K. Reed',
      wishlist: true,
    }
    const start: Library = { ...library(), books: [existing] }
    const preview = previewWishlist(rows, start, 'Physical')
    expect(preview.added).toBe(5)
    expect(preview.updated).toBe(1)
    expect(preview.entries.find((e) => e.title === 'Small Mercies')?.action).toBe('Add categories')
    const books = preview.library.books
    const bread = books.find((b) => b.title === 'Bread and Bells')!
    expect(bread).toMatchObject({ ownership: 'Owned', wishlist: false })
    const garden = books.find((b) => b.title === 'The Quiet Garden')!
    expect(garden).toMatchObject({
      ownership: 'Not owned',
      wishlist: true,
      year: '2026',
      topics: ['Start here: first two to order'],
    })
    expect(books.find((b) => b.id === existing.id)!.topics).toEqual([
      'The shelf beyond',
      'Reformed',
    ])
    // the same list again changes nothing
    const again = previewWishlist(rows, preview.library, 'Physical')
    expect(again.added).toBe(0)
    expect(again.updated).toBe(0)
  })
  it('exports the wishlist as a buy list that reads back in', () => {
    const { rows } = parseBuyList(SAMPLE)
    const lib = previewWishlist(rows, library(), 'Physical').library
    const md = buyListMarkdown(lib, new Date('2026-12-01T12:00:00Z'))
    expect(md).toContain('## Start here: first two to order')
    expect(md).toContain('**Catholic**')
    expect(md).toContain('https://www.amazon.com/s?k=The+Quiet+Garden+Ada+Vale&i=stripbooks')
    expect(md).not.toContain('Bread and Bells') // owned, so not on the wishlist
    const back = parseBuyList(md)
    expect(back.rows.map((r) => r.title).sort()).toEqual(
      [
        'Collected Sermons',
        'Old Letters',
        'Small Mercies',
        'The Quiet Garden',
        'Waiting Rooms',
      ].sort(),
    )
    expect(back.rows.find((r) => r.title === 'Waiting Rooms')).toMatchObject({
      author: 'Dr. Mia Stone',
      topics: ['The shelf beyond', 'Catholic'],
    })
  })
})

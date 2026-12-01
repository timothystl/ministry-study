import { readFile } from 'node:fs/promises'
import { test, expect } from '@playwright/test'
import { nav } from './helpers'

// Invented books: the real reading list stays out of this public repository.
const LIST = `# Buy list

## Start here: first two to order

- [ ] [The Quiet Garden](https://www.amazon.com/s?k=The+Quiet+Garden&i=stripbooks) — Ada Vale (2026). Friction.
- [x] [Bread and Bells](https://www.amazon.com/s?k=Bread+and+Bells&i=stripbooks) — Ben Orchard (2008). On the shelf.

## The shelf beyond

**Catholic**

- [ ] [Waiting Rooms](https://www.amazon.com/s?k=Waiting+Rooms&i=stripbooks) — Mia Stone (1992)
- [ ] [Small Mercies](https://www.amazon.com/s?k=Small+Mercies&i=stripbooks) — Rob Hale (2001)

## Papers

- ["A Study of Waiting"](https://scholar.google.com/scholar?q=waiting) — Pat Doe (2001)
`

test('a reading list becomes a categorized wishlist, and goes back out as a buy list', async ({
  page,
}) => {
  await page.goto('/')
  await nav(page, 'Wishlist')
  await page.getByRole('button', { name: 'Import wishlist' }).click()
  const dialog = page.getByRole('dialog')
  await dialog.getByRole('button', { name: 'Reading list' }).click()
  await dialog.getByLabel('Choose reading list').setInputFiles({
    name: 'buy-list.md',
    mimeType: 'text/markdown',
    buffer: Buffer.from(LIST),
  })
  await expect(
    dialog.getByText(/4 books in 3 categories; 1 already have; 1 research papers left out/),
  ).toBeVisible()
  await dialog.getByRole('button', { name: 'Preview import' }).click()
  await expect(dialog.getByText('4 new books')).toBeVisible()
  await dialog.getByRole('button', { name: 'Import 4 books' }).click()

  // Owned books are not on the wishlist; the rest are, with their categories.
  await expect(page.getByRole('heading', { name: 'Wishlist' })).toBeVisible()
  await expect(page.getByText('The Quiet Garden')).toBeVisible()
  await expect(page.getByText('Bread and Bells')).toHaveCount(0)
  const category = page.getByLabel('Category')
  for (const name of ['Catholic (2)', 'Start here: first two to order (1)', 'The shelf beyond (2)'])
    await expect(category.locator('option', { hasText: name })).toHaveCount(1)
  await category.selectOption({ label: 'Catholic (2)' })
  await expect(page.getByText('Waiting Rooms')).toBeVisible()
  await expect(page.getByText('The Quiet Garden')).toHaveCount(0)

  // Going the other way: the wishlist as a buy list, linked to Amazon.
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export buy list' }).click()
  const file = await download
  expect(file.suggestedFilename()).toBe('buy-list.md')
  const text = await readFile((await file.path())!, 'utf8')
  expect(text).toContain('## The shelf beyond')
  expect(text).toContain('**Catholic**')
  expect(text).toContain(
    '[Waiting Rooms](https://www.amazon.com/s?k=Waiting+Rooms+Mia+Stone&i=stripbooks)',
  )
  expect(text).not.toContain('Bread and Bells')

  // A wishlist book links to Amazon, and "I have it now" takes it off the wishlist.
  await page.getByText('Waiting Rooms').first().click()
  await expect(page.getByRole('link', { name: 'Find on Amazon' })).toHaveAttribute(
    'href',
    /amazon\.com\/s\?k=Waiting\+Rooms/,
  )
  await page.getByRole('button', { name: 'I have it now' }).click()
  await expect(page.getByRole('link', { name: 'Find on Amazon' })).toHaveCount(0)
})

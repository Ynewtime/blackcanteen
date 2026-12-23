import { test } from 'bun:test'
import assert from 'node:assert/strict'
import { additions, backupFormat, maxEntries, newEntry, readBackup, readEntries } from '../src/personal.ts'

const manual = newEntry({ id: 'manual-abcd1234', name: '巷口蔬果铺' }, '  个人备注  ')
const publicEntry = newEntry({ id: 'furun', name: '哈尔滨福润食品' })

test('backup restores notes, ignores extra properties and always takes public names from the catalog', () => {
  const data = [manual, { ...publicEntry, name: '冒名', href: 'bad' }]
  const raw = JSON.stringify({ format: backupFormat, entries: data })
  assert.deepEqual(readBackup(raw), [manual, publicEntry])
  assert.equal(manual.note, '个人备注')
})

test('merging a backup is additive and idempotent, duplicate custom names are ignored', () => {
  const sameStore = { ...manual, id: 'manual-eeee1111', name: '巷口 蔬果铺' }
  assert.deepEqual(additions([manual], [sameStore, publicEntry]), [publicEntry])
  assert.deepEqual(additions([publicEntry], [publicEntry]), [])
  assert.deepEqual(additions([], [manual, sameStore]), [manual])
  assert.deepEqual(additions([manual], [{ ...manual, note: '尝试覆盖' }]), [])
})

test('malformed backups cannot add forged entities, invalid dates or overlong notes', () => {
  for (const bad of [
    'not json', '[]', '{"format":"wrong","entries":[]}', '{"entries":null}',
    JSON.stringify({ format: backupFormat, entries: [null] }),
  ]) assert.throws(() => readBackup(bad))
  for (const invalid of [
    { id: 'fake' }, { id: '__proto__' }, { name: '' }, { name: '   ' },
    { createdAt: 'yesterday' }, { note: 'a'.repeat(241) }, { id: '' }, { id: 'manual-1' },
  ]) assert.throws(() => readEntries([{ ...manual, ...invalid }]))
  assert.throws(() => readEntries([manual, manual]))
  assert.throws(() => readEntries(Array.from({ length: maxEntries + 1 })))
})
test('old personal selections round-trip even for dismissed public records', () => {
  const shop = newEntry({ id:'sz-26440300003772161', name:'深圳大福来商贸' },'私人备注')
  const old = newEntry({ id:'husi', name:'上海福喜食品' })
  const batch = [publicEntry, shop, old, manual]
  assert.deepEqual(readEntries(batch), batch)
  const restored = readBackup(JSON.stringify({format:backupFormat, entries:batch}))
  assert.deepEqual(restored, batch)
  assert.deepEqual(additions([publicEntry,shop], restored), [old,manual])
})

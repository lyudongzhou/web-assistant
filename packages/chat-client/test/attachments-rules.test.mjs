import test from 'node:test'
import assert from 'node:assert/strict'
import {
  formatFileSize,
  looksBinaryText,
  readFileAsAttachment,
} from '../src/lib/attachments.ts'
import {
  clearUserRules,
  loadUserRules,
  saveUserRules,
  toActiveChatUserRules,
} from '../src/lib/userRulesStorage.ts'

test('formatFileSize：字节 / KB / MB 格式化', () => {
  assert.equal(formatFileSize(480), '480 B')
  assert.equal(formatFileSize(1536), '1.5 KB')
  assert.equal(formatFileSize(2 * 1024 * 1024), '2.00 MB')
})

test('readFileAsAttachment：读取 CSV 文本并在超长时截断，二进制文件拒绝', async () => {
  const csvFile = {
    name: 'bills.csv',
    type: 'text/csv',
    size: 24,
    async text() {
      return 'date,amount\n2026-12-01,42'
    },
  }
  const att = await readFileAsAttachment(csvFile, { maxChars: 100 })
  assert.equal(att.name, 'bills.csv')
  assert.equal(att.truncated, undefined)
  assert.match(att.content, /42/)

  const truncatedAtt = await readFileAsAttachment(csvFile, { maxChars: 10 })
  assert.equal(truncatedAtt.truncated, true)
  assert.equal(truncatedAtt.content.length, 10)

  const binFile = {
    name: 'photo.png',
    type: 'image/png',
    size: 100,
    async text() {
      return 'PNG\u0000\u0001\u0002'
    },
  }
  assert.equal(looksBinaryText('PNG\u0000abc'), true)
  await assert.rejects(() => readFileAsAttachment(binFile), /二进制文件/)
})

test('userRulesStorage：localStorage 读写、启用过滤与一键清除', () => {
  const store = new Map()
  globalThis.window = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v)),
      removeItem: (k) => store.delete(k),
    },
  }
  try {
    const key = 'wa:test-rules'
    saveUserRules(
      [
        { id: 'r1', name: '餐饮习惯', content: '星巴克归类到下午茶', enabled: true, updatedAt: 1 },
        { id: 'r2', name: '禁用规则', content: '不应下发', enabled: false, updatedAt: 2 },
      ],
      key,
    )
    const loaded = loadUserRules(key)
    assert.equal(loaded.length, 2)
    const active = toActiveChatUserRules(loaded)
    assert.deepEqual(active, [{ id: 'r1', name: '餐饮习惯', content: '星巴克归类到下午茶' }])

    clearUserRules(key)
    assert.deepEqual(loadUserRules(key), [])
  } finally {
    delete globalThis.window
  }
})

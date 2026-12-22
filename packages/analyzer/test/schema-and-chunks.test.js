import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { parseComponent } from '../dist/parseComponent.js'
import { splitManifestIntoChunks, writeManifestArtifacts } from '../dist/analyze.js'

test('parseComponent: 提取 defineExpose 方法的 paramNames 与标准 inputSchema（AST 回退）', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-schema-'))
  const file = path.join(dir, 'Orders.vue')
  fs.writeFileSync(
    file,
    `<script setup lang="ts">
/** 按条件筛选订单 */
function filterOrders(
  query: { status: 'paid' | 'pending'; minAmount?: number },
  page: number = 1,
) {
  return { query, page }
}

const resetFilters = () => {}

defineExpose({ filterOrders, resetFilters })
</script>
<template><div /></template>
`,
    'utf8',
  )

  const parsed = parseComponent(file)
  const filter = parsed.exposes.find((m) => m.name === 'filterOrders')
  assert.ok(filter)
  assert.deepEqual(filter.paramNames, ['query', 'page'])
  assert.deepEqual(filter.inputSchema, {
    type: 'object',
    properties: {
      query: {
        type: 'object',
        properties: {
          status: { type: 'string', enum: ['paid', 'pending'] },
          minAmount: { type: 'number' },
        },
        required: ['status'],
      },
      page: { type: 'number' },
    },
    required: ['query'],
  })

  const reset = parsed.exposes.find((m) => m.name === 'resetFilters')
  assert.ok(reset)
  assert.equal(reset.paramNames, undefined)
  assert.deepEqual(reset.inputSchema, { type: 'object', properties: {} })

  fs.rmSync(dir, { recursive: true, force: true })
})

test('writeManifestArtifacts: 默认切片写出精简 manifest + pages/<tag>.json 并清理过期切片，--inline 写出单文件', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-chunks-'))
  const outPath = path.join(dir, 'manifest.json')
  const fullManifest = {
    version: 2,
    containers: {},
    rules: [{ name: 'global', instructions: '全局规则' }],
    pages: [
      {
        tag: 'order-list',
        name: 'OrderList',
        path: '/orders',
        title: '订单列表',
        framework: 'vue',
        description: '订单管理',
        exposes: [
          {
            name: 'filter',
            signature: '(status: string) => void',
            paramNames: ['status'],
            inputSchema: { type: 'object', properties: { status: { type: 'string' } }, required: ['status'] },
          },
        ],
        rules: [
          { name: 'no-delete', instructions: '不可直接删除' },
          { name: 'disabled-rule', instructions: '忽略', disabled: true },
        ],
        dataSources: [{ match: '/api/orders', description: '订单接口' }],
      },
    ],
  }

  // 预置一个过期切片，验证会被自动清理
  fs.mkdirSync(path.join(dir, 'pages'), { recursive: true })
  const staleChunk = path.join(dir, 'pages', 'removed-page.json')
  fs.writeFileSync(staleChunk, '{}', 'utf8')

  const splitRes = writeManifestArtifacts(fullManifest, outPath)
  assert.equal(splitRes.manifest.chunkDir, 'pages')
  assert.equal(splitRes.chunkFiles.length, 1)
  assert.equal(fs.existsSync(staleChunk), false)

  const diskIndex = JSON.parse(fs.readFileSync(outPath, 'utf8'))
  assert.equal(diskIndex.chunkDir, 'pages')
  assert.equal(diskIndex.pages[0].exposes, undefined)
  assert.equal(diskIndex.pages[0].rules, undefined)
  assert.deepEqual(diskIndex.pages[0].exposeNames, ['filter'])
  assert.equal(diskIndex.pages[0].hasRules, true)
  assert.equal(diskIndex.pages[0].dataSourceCount, 1)

  const diskChunk = JSON.parse(fs.readFileSync(path.join(dir, 'pages', 'order-list.json'), 'utf8'))
  assert.equal(diskChunk.found, true)
  assert.equal(diskChunk.exposes[0].name, 'filter')
  assert.deepEqual(diskChunk.exposes[0].paramNames, ['status'])
  assert.equal(diskChunk.rules.length, 1)
  assert.equal(diskChunk.rules[0].name, 'no-delete')

  // inline 模式写出完整单文件
  const inlinePath = path.join(dir, 'inline', 'manifest.json')
  const inlineRes = writeManifestArtifacts(fullManifest, inlinePath, { inline: true })
  assert.equal(inlineRes.chunkFiles.length, 0)
  const diskInline = JSON.parse(fs.readFileSync(inlinePath, 'utf8'))
  assert.equal(diskInline.chunkDir, undefined)
  assert.equal(diskInline.pages[0].exposes.length, 1)

  // splitManifestIntoChunks 纯函数校验
  const { indexManifest, chunks } = splitManifestIntoChunks(fullManifest, 'chunks')
  assert.equal(indexManifest.chunkDir, 'chunks')
  assert.ok(chunks['order-list'])

  fs.rmSync(dir, { recursive: true, force: true })
})

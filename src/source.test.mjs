// 源详情页纯函数的单测：仓库名推导与下载地址按 target 分组。
import assert from 'node:assert/strict'
import test from 'node:test'

import {
  buildDownloadGroups,
  deleteConfirmMatches,
  deriveRepo,
  filterSources,
  nextEditComponent,
  repoLeaf,
  SOURCE_TAB_KEY,
} from './source.ts'

const image = (target, reference = `${target}/demo:v1`) => ({
  target,
  reference,
  state: 'ok',
  digest: null,
})

const pkg = (storage, file) => ({
  storage,
  key: `demo/v1/${file}`,
  file,
  size: 10,
  sha256: null,
  state: 'ok',
  download_path: `/api/downloads/demo/v1/${file}?storage=${storage}`,
})

test('deleteConfirmMatches 忽略首尾空白但要求完整源名', () => {
  assert.equal(deleteConfirmMatches('demo', 'demo'), true)
  assert.equal(deleteConfirmMatches('  demo  ', 'demo'), true)
  assert.equal(deleteConfirmMatches('Dem', 'demo'), false)
  assert.equal(deleteConfirmMatches('demo2', 'demo'), false)
  assert.equal(deleteConfirmMatches('', 'demo'), false)
  assert.equal(deleteConfirmMatches('   ', 'demo'), false)
})

test('filterSources 按关键词与 Release 同步方式过滤', () => {
  const sources = [
    { component: 'wist-agent', repository: 'dayu-sec/wist-agent', registry: 'ghcr.io', image: 'ghcr.io/dayu-sec/wist-agent', releases: true },
    { component: 'warp-parse', repository: 'wp-labs/warp-parse', registry: 'ghcr.io', image: 'ghcr.io/wp-labs/warp-parse', releases: false },
  ]
  assert.deepEqual(
    filterSources(sources, '', '').map((item) => item.component),
    ['wist-agent', 'warp-parse'],
  )
  assert.deepEqual(
    filterSources(sources, ' WARP ', '').map((item) => item.component),
    ['warp-parse'],
  )
  assert.deepEqual(
    filterSources(sources, 'dayu-sec', '').map((item) => item.component),
    ['wist-agent'],
  )
  assert.deepEqual(
    filterSources(sources, '', 'auto').map((item) => item.component),
    ['wist-agent'],
  )
  assert.deepEqual(
    filterSources(sources, '', 'manual').map((item) => item.component),
    ['warp-parse'],
  )
  assert.deepEqual(filterSources(sources, 'nothing', ''), [])
})

test('deriveRepo 从仓库输入推导组件名与 ghcr 镜像', () => {
  assert.deepEqual(deriveRepo('dayu-sec/wist-agent'), {
    component: 'wist-agent',
    image: 'ghcr.io/dayu-sec/wist-agent',
  })
  assert.deepEqual(deriveRepo('https://github.com/dayu-sec/wist-agent.git'), {
    component: 'wist-agent',
    image: 'ghcr.io/dayu-sec/wist-agent',
  })
  assert.deepEqual(deriveRepo('git@github.com:dayu-sec/wist-agent.git'), {
    component: 'wist-agent',
    image: 'ghcr.io/dayu-sec/wist-agent',
  })
  assert.equal(deriveRepo('wist-agent'), null)
  assert.equal(deriveRepo(''), null)
})

test('repoLeaf 支持 owner/repo、GitHub URL 与 .git 后缀', () => {
  assert.equal(repoLeaf('dayu-sec/wist-agent'), 'wist-agent')
  assert.equal(repoLeaf('https://github.com/dayu-sec/wist-agent.git'), 'wist-agent')
  assert.equal(repoLeaf('git@github.com:dayu-sec/wist-agent.git'), 'wist-agent')
  assert.equal(repoLeaf('  dayu-sec/wist-agent/  '), 'wist-agent')
  assert.equal(repoLeaf('wist-agent'), null)
  assert.equal(repoLeaf(''), null)
})

test('nextEditComponent 只在未手动改过组件名时跟随仓库名', () => {
  assert.equal(
    nextEditComponent('wist-agent', 'dayu-sec/wist-agent', 'dayu-sec/wist-agent2', 'wist-agent'),
    'wist-agent2',
  )
  assert.equal(
    nextEditComponent('wist-agent2', 'dayu-sec/wist-agent2', 'dayu-sec/wist-agent3'),
    'wist-agent3',
  )
  assert.equal(
    nextEditComponent('custom-name', 'dayu-sec/wist-agent', 'dayu-sec/wist-agent2', 'wist-agent'),
    null,
  )
  assert.equal(nextEditComponent('wist-agent', 'dayu-sec/wist-agent', '', 'wist-agent'), null)
})

test('下载地址按 target 顺序分组，源镜像放最后，未知 storage 追加在后面', () => {
  const downloads = {
    component: 'demo',
    version: 'v1',
    expires_in: 300,
    images: [
      image('source', 'ghcr.io/dayu-sec/demo:v1'),
      image('txc-hk'),
      image('txc-cn'),
      image('custom-target'),
    ],
    packages: [pkg('txc-cn', 'a.tar.gz'), pkg('txc-cn', 'b.tar.gz'), pkg('ali-cn', 'c.tar.gz')],
  }

  const groups = buildDownloadGroups(downloads, ['txc-cn', 'txc-hk'])

  assert.deepEqual(
    groups.map((group) => group.key),
    ['txc-cn', 'txc-hk', 'custom-target', 'ali-cn', SOURCE_TAB_KEY],
  )
  assert.equal(groups[0].label, 'txc-cn')
  assert.equal(groups[0].images.length, 1)
  assert.deepEqual(
    groups[0].packages.map((item) => item.file),
    ['a.tar.gz', 'b.tar.gz'],
  )
  assert.equal(groups[1].packages.length, 0)
  assert.equal(groups[3].images.length, 0)
  assert.equal(groups[3].packages.length, 1)
  assert.equal(groups[4].label, '源站')
  assert.deepEqual(
    groups[4].images.map((item) => item.reference),
    ['ghcr.io/dayu-sec/demo:v1'],
  )
  assert.deepEqual(groups[4].packages, [])
})

test('纯 Release 包源只出现包 storage tab，不伪造源站 tab', () => {
  const downloads = {
    component: 'demo',
    version: 'v1',
    expires_in: 300,
    images: [],
    packages: [pkg('txc-cn', 'agent.tar.gz')],
  }

  const groups = buildDownloadGroups(downloads, ['txc-cn'])

  assert.deepEqual(groups.map((group) => group.key), ['txc-cn'])
  assert.equal(groups[0].images.length, 0)
  assert.equal(groups[0].packages.length, 1)
})

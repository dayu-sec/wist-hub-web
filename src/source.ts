/** 源详情页的纯函数：仓库名推导与下载地址按 target 分组（方便单测）。 */

import type { ComponentDownloads } from './api'

export interface DownloadGroup {
  key: string
  label: string
  images: ComponentDownloads['images']
  packages: ComponentDownloads['packages']
}

export const SOURCE_TAB_KEY = '__source__'

export interface DerivedRepo {
  component: string
  image: string
}

/** 前端只做预览；真正的推导与校验在 ctrl 的 `POST /api/sources`。 */
export function deriveRepo(input: string): DerivedRepo | null {
  let path = input.trim()
  if (!path) return null
  for (const prefix of [
    'git@github.com:',
    'https://github.com/',
    'http://github.com/',
    'github.com/',
  ]) {
    if (path.startsWith(prefix)) {
      path = path.slice(prefix.length)
      break
    }
  }
  path = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '')
  const [owner, leaf] = path.split('/')
  if (!owner || !leaf) return null
  const repo = leaf.replace(/\.git$/, '')
  if (!repo) return null
  return { component: repo, image: `ghcr.io/${owner}/${repo}` }
}

/** 删除源的二次确认：必须完整输入源名（忽略用户输入的首尾空白）。 */
export function deleteConfirmMatches(input: string, component: string): boolean {
  return input.trim() === component
}

export type ReleaseFilterMode = '' | 'auto' | 'manual'

export interface FilterableSource {
  component: string
  repository: string
  registry: string
  image: string
  releases: boolean
}

/** 源列表筛选：关键词匹配组件 / 仓库 / registry / 镜像，按 Release 包同步方式过滤。 */
export function filterSources<T extends FilterableSource>(
  sources: T[],
  query: string,
  releaseMode: ReleaseFilterMode,
): T[] {
  const needle = query.trim().toLowerCase()
  return sources.filter((source) => {
    if (releaseMode === 'auto' && !source.releases) return false
    if (releaseMode === 'manual' && source.releases) return false
    if (!needle) return true
    return [source.component, source.repository, source.registry, source.image].some((value) =>
      value.toLowerCase().includes(needle),
    )
  })
}

/** 从 GitHub 仓库输入里取最后一段（组件名约定）。 */
export function repoLeaf(input: string): string | null {
  let path = input.trim()
  if (!path) return null
  for (const prefix of [
    'git@github.com:',
    'https://github.com/',
    'http://github.com/',
    'github.com/',
  ]) {
    if (path.startsWith(prefix)) {
      path = path.slice(prefix.length)
      break
    }
  }
  path = path.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '')
  const [, leaf] = path.split('/')
  if (!leaf) return null
  const repo = leaf.replace(/\.git$/, '')
  return repo || null
}

/**
 * 编辑仓库时组件名是否要跟随：仅当用户没有单独改过组件名时才自动跟随。
 * 返回 `null` 表示保持用户当前填写的组件名。
 */
export function nextEditComponent(
  editComponent: string,
  repository: string,
  nextRepository: string,
  sourceComponent?: string,
): string | null {
  const leaf = repoLeaf(nextRepository)
  if (!leaf) return null
  const previousLeaf = repoLeaf(repository)
  if (
    !editComponent ||
    editComponent === previousLeaf ||
    editComponent === sourceComponent
  ) {
    return leaf
  }
  return null
}

/** 下载地址按 target 分组；上游源镜像单独放在「源站」tab。 */
export function buildDownloadGroups(
  downloads: ComponentDownloads,
  targetOrder: string[],
): DownloadGroup[] {
  const groups = new Map<string, DownloadGroup>()
  const ensure = (name: string) => {
    let group = groups.get(name)
    if (!group) {
      group = { key: name, label: name, images: [], packages: [] }
      groups.set(name, group)
    }
    return group
  }

  let sourceImage: ComponentDownloads['images'][number] | null = null
  for (const image of downloads.images) {
    if (image.target === 'source') {
      sourceImage = image
      continue
    }
    ensure(image.target).images.push(image)
  }
  for (const pkg of downloads.packages) {
    ensure(pkg.storage).packages.push(pkg)
  }

  const ordered: DownloadGroup[] = []
  const seen = new Set<string>()
  for (const name of targetOrder) {
    const group = groups.get(name)
    if (group) {
      ordered.push(group)
      seen.add(name)
    }
  }
  for (const [name, group] of groups) {
    if (!seen.has(name)) ordered.push(group)
  }
  if (sourceImage) {
    ordered.push({
      key: SOURCE_TAB_KEY,
      label: '源站',
      images: [sourceImage],
      packages: [],
    })
  }
  return ordered
}

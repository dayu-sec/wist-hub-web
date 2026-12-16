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

export const UNGROUPED_GROUP = '__ungrouped__'

export interface GroupableSource {
  group?: string | null
}

export interface FilterableSource extends GroupableSource {
  component: string
  repository: string
  registry: string
  image: string
  releases: boolean
}

export function sourceGroupKey(source: GroupableSource): string {
  const value = source.group?.trim()
  return value ? value : UNGROUPED_GROUP
}

export function sourceGroupLabel(key: string): string {
  return key === UNGROUPED_GROUP ? '未分组' : key
}

/** 可用分组列表：显式声明（含空组）+ 源上出现过的分组，按名排序；有未分组源时把「未分组」放最后。 */
export function availableSourceGroups(
  sources: GroupableSource[],
  groups: string[] = [],
): string[] {
  const keys = new Set<string>()
  for (const group of groups) {
    const value = group.trim()
    if (value) keys.add(value)
  }
  let hasUngrouped = false
  for (const source of sources) {
    const key = sourceGroupKey(source)
    if (key === UNGROUPED_GROUP) hasUngrouped = true
    keys.add(key)
  }
  if (!hasUngrouped) keys.delete(UNGROUPED_GROUP)
  return [...keys].sort((left, right) => {
    if (left === UNGROUPED_GROUP) return 1
    if (right === UNGROUPED_GROUP) return -1
    return left.localeCompare(right)
  })
}

export interface SourceGroup<T extends GroupableSource = GroupableSource> {
  key: string
  label: string
  sources: T[]
}

/** 把源按分组聚合成展示区块；组内保持原顺序，显式声明但还没放源的空组也保留。 */
export function groupSources<T extends GroupableSource>(
  sources: T[],
  groups: string[] = [],
): SourceGroup<T>[] {
  const order = availableSourceGroups(sources, groups)
  const buckets = new Map<string, T[]>(order.map((key) => [key, []]))
  for (const source of sources) {
    buckets.get(sourceGroupKey(source))?.push(source)
  }
  return order.map((key) => ({
    key,
    label: sourceGroupLabel(key),
    sources: buckets.get(key) ?? [],
  }))
}

/** 源列表筛选：关键词匹配组件 / 仓库 / registry / 镜像，按 Release 包同步方式与分组过滤。 */
export function filterSources<T extends FilterableSource>(
  sources: T[],
  query: string,
  releaseMode: ReleaseFilterMode,
  group = '',
): T[] {
  const needle = query.trim().toLowerCase()
  return sources.filter((source) => {
    if (group && sourceGroupKey(source) !== group) return false
    if (releaseMode === 'auto' && !source.releases) return false
    if (releaseMode === 'manual' && source.releases) return false
    if (!needle) return true
    return [source.component, source.repository, source.registry, source.image].some((value) =>
      value.toLowerCase().includes(needle),
    )
  })
}

export interface ComponentGroupSource {
  component: string
  group?: string | null
}

export interface SyncRunLike {
  component: string
  state: string
}

/** 同步记录里一个组件所属的分组 key（拓扑里找不到的组件归未分组）。 */
export function componentGroupKey(
  sources: ComponentGroupSource[],
  component: string,
): string {
  const source = sources.find((item) => item.component === component)
  return sourceGroupKey(source ?? { group: null })
}

/** 同步记录的分组筛选选项：显式分组 + 源分组 + 未分组。 */
export function syncGroupOptions(
  sources: ComponentGroupSource[],
  declaredGroups: string[],
  runComponents: string[] = [],
): string[] {
  const keys = new Set(availableSourceGroups(sources, declaredGroups))
  const known = new Set(sources.map((source) => source.component))
  for (const component of runComponents) {
    if (!known.has(component)) keys.add(UNGROUPED_GROUP)
  }
  return [...keys].sort((left, right) => {
    if (left === UNGROUPED_GROUP) return 1
    if (right === UNGROUPED_GROUP) return -1
    return left.localeCompare(right)
  })
}

/** 同步记录的组件筛选选项（随分组收窄）。 */
export function syncComponentOptions(
  sources: ComponentGroupSource[],
  runComponents: string[],
  group = '',
): string[] {
  const names = new Set<string>()
  for (const source of sources) {
    if (!group || sourceGroupKey(source) === group) names.add(source.component)
  }
  for (const component of runComponents) {
    if (!group || componentGroupKey(sources, component) === group) names.add(component)
  }
  return [...names].sort((left, right) => left.localeCompare(right))
}

/** 同步记录筛选：分组优先，其次组件与状态。 */
export function filterSyncRuns<T extends SyncRunLike>(
  runs: T[],
  sources: ComponentGroupSource[],
  filters: { group?: string; component?: string; state?: string } = {},
): T[] {
  const groups = new Map<string, string>()
  for (const source of sources) {
    groups.set(source.component, sourceGroupKey(source))
  }
  return runs.filter((run) => {
    const groupKey = groups.get(run.component) ?? UNGROUPED_GROUP
    if (filters.group && groupKey !== filters.group) return false
    if (filters.component && run.component !== filters.component) return false
    return !filters.state || run.state === filters.state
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

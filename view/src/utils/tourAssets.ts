import { API_BASE_URL } from '../config/api'

/** 登录过期（401）时抛出，由查看器提示重新登录。 */
export class TourAuthExpiredError extends Error {
  constructor() {
    super('登录已过期，请重新登录')
    this.name = 'TourAuthExpiredError'
  }
}

export class TourAssetError extends Error {
  readonly status: number
  constructor(status: number, message: string) {
    super(message)
    this.name = 'TourAssetError'
    this.status = status
  }
}

export function tourAssetUrl(tourId: number, assetKey: string): string {
  return `${API_BASE_URL}/tours/${tourId}/assets/${encodeURIComponent(assetKey)}`
}

export function sharedTourAssetUrl(shareToken: string, planId: number, assetKey: string): string {
  return `${API_BASE_URL}/share/tours/${encodeURIComponent(shareToken)}/plans/${planId}/assets/${encodeURIComponent(assetKey)}`
}

async function fetchAsset(
  tourId: number,
  assetKey: string,
  token: string,
  signal?: AbortSignal,
  shareToken?: string, revision?: number,
): Promise<Blob> {
  const url = shareToken ? sharedTourAssetUrl(shareToken, tourId, assetKey) : tourAssetUrl(tourId, assetKey)
  const headers: Record<string, string> = shareToken ? {} : { Authorization: `Bearer ${token}` }
  const res = await fetch(revision ? url + '?revision=' + revision : url, { headers, signal })
  if (!shareToken && res.status === 401) throw new TourAuthExpiredError()
  if (!res.ok) throw new TourAssetError(res.status, `素材加载失败：${assetKey}`)
  return res.blob()
}

/**
 * 通过鉴权接口（或公开分享 token 接口）加载私有素材，并在会话内缓存为 blob: URL。
 * 卸载时必须调用 revokeAll() 释放内存。
 */
export function createTourAssetLoader(tourId: number, token: string, shareToken?: string, revision?: number) {
  const urls = new Map<string, string>()
  const pending = new Map<string, Promise<string>>()
  const controller = new AbortController()

  const getImageUrl = (assetKey: string): Promise<string> => {
    const cached = urls.get(assetKey)
    if (cached) return Promise.resolve(cached)
    const inFlight = pending.get(assetKey)
    if (inFlight) return inFlight
    const p = fetchAsset(tourId, assetKey, token, controller.signal, shareToken, revision)
      .then((blob) => {
        const url = URL.createObjectURL(blob)
        urls.set(assetKey, url)
        return url
      })
      .finally(() => pending.delete(assetKey))
    pending.set(assetKey, p)
    return p
  }

  const getArrayBuffer = async (assetKey: string): Promise<ArrayBuffer> => {
    const blob = await fetchAsset(tourId, assetKey, token, controller.signal, shareToken, revision)
    return blob.arrayBuffer()
  }

  /** 已缓存的 blob URL（同步读取，未加载时返回 undefined）。 */
  const peek = (assetKey: string) => urls.get(assetKey)

  const revokeAll = () => {
    controller.abort()
    urls.forEach((url) => URL.revokeObjectURL(url))
    urls.clear()
    pending.clear()
  }

  return { getImageUrl, getArrayBuffer, peek, revokeAll }
}

export type TourAssetLoader = ReturnType<typeof createTourAssetLoader>

/** 单张受保护图片 → blob URL（会员中心封面、后台缩略图）。调用方负责 revoke。 */
export async function fetchProtectedImageUrl(tourId: number, assetKey: string, token: string, signal?: AbortSignal): Promise<string> {
  const blob = await fetchAsset(tourId, assetKey, token, signal)
  return URL.createObjectURL(blob)
}

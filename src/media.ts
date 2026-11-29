import axios from 'axios'
import { api } from './api'

/** 直传授权：COS 返回预签名 PUT 地址，VOD 返回客户端上传签名。 */
interface MediaGrant {
  ticket: string
  provider: string
  key: string
  expiresAt: number
  uploadUrl?: string
  method?: string
  vod?: {
    signature: string
    expiresAt: number
    subAppId: number
    region: string
  }
}

export interface UploadedMedia {
  url: string
  fileKey: string
  fileId?: string
}

const MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
  pdf: 'application/pdf',
  mp3: 'audio/mpeg',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  aac: 'audio/aac',
  mp4: 'video/mp4',
  mov: 'video/quicktime',
  m3u8: 'application/vnd.apple.mpegurl'
}

function resolveMime(file: File): string {
  if (file.type) return file.type
  const ext = file.name.split('.').pop()?.toLowerCase() || ''
  return MIME_BY_EXT[ext] || 'application/octet-stream'
}

/**
 * 管理端非视频直传：申请短期授权 → 浏览器 PUT 到 COS → 完成确认。
 * 使用原生 axios，避免业务拦截器把管理端 token 发送给对象存储。
 */
export async function uploadMedia(file: File): Promise<UploadedMedia> {
  const mime = resolveMime(file)
  const grant = await api.post<MediaGrant>('/api/v1/admin/media/upload-signature', {
    filename: file.name,
    mime,
    size: file.size
  })
  if (!grant.uploadUrl) {
    throw new Error('上传授权无效')
  }
  await axios.put(grant.uploadUrl, file, {
    headers: { 'Content-Type': mime },
    timeout: 300000
  })
  return api.post<UploadedMedia>('/api/v1/admin/media/upload-complete', { ticket: grant.ticket })
}

/**
 * 管理端视频直传：签发客户端上传签名后由 VOD Web SDK 上传，完成后按 FileId 核验。
 * 签名有效期与服务端授权一致，超时后需重新发起上传。
 */
export async function uploadVideo(file: File): Promise<UploadedMedia> {
  const mime = resolveMime(file)
  const grant = await api.post<MediaGrant>('/api/v1/admin/vod/upload-signature', {
    filename: file.name,
    mime,
    size: file.size
  })
  if (!grant.vod?.signature) {
    throw new Error('上传授权无效')
  }
  // 点播 SDK 体积较大，仅在上传视频时按需加载。
  const { default: TcVod } = await import('vod-js-sdk-v6')
  const tcVod = new TcVod({
    appId: grant.vod.subAppId || undefined,
    getSignature: () => Promise.resolve(grant.vod!.signature)
  })
  const uploader = tcVod.upload({
    mediaFile: file,
    // 点播媒体名不允许包含路径与特殊字符。
    mediaName: file.name.replace(/[:*?<>"\\/|]/g, '_')
  })
  const result = await uploader.done()
  const fileId = result?.fileId as string | undefined
  if (!fileId) {
    throw new Error('视频上传失败')
  }
  return api.post<UploadedMedia>('/api/v1/admin/vod/upload-complete', {
    ticket: grant.ticket,
    fileId
  })
}

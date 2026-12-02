import axios from 'axios'

export const TOKEN_KEY = 'beacon_admin_token'
export const ADMIN_KEY = 'beacon_admin_profile'

const http = axios.create({
  // 未显式配置时使用同源地址：生产由 nginx 同域反代，开发环境用 .env 指向本地后端
  baseURL: import.meta.env.VITE_API_BASE || '',
  timeout: 15000
})

http.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY)
  if (token) {
    config.headers.Authorization = `Bearer ${token}`
  }
  return config
})

http.interceptors.response.use(
  (resp) => {
    const body = resp.data
    if (body && typeof body.code === 'number') {
      if (body.code === 0) {
        return body.data
      }
      if (body.code === 40100 || body.code === 40301) {
        clearAuth()
        if (!location.pathname.startsWith('/login')) {
          location.assign('/login')
        }
      }
      return Promise.reject(new Error(body.message || '请求失败'))
    }
    return body
  },
  (err) => {
    const message = err?.response?.data?.message || err.message || '网络异常'
    if (err?.response?.status === 401) {
      clearAuth()
      if (!location.pathname.startsWith('/login')) {
        location.assign('/login')
      }
    }
    return Promise.reject(new Error(message))
  }
)

export function clearAuth() {
  localStorage.removeItem(TOKEN_KEY)
  localStorage.removeItem(ADMIN_KEY)
}

export function saveAuth(token: string, admin?: unknown) {
  localStorage.setItem(TOKEN_KEY, token)
  if (admin) {
    localStorage.setItem(ADMIN_KEY, JSON.stringify(admin))
  }
}

export function getAdminProfile(): any {
  const raw = localStorage.getItem(ADMIN_KEY)
  if (!raw) return null
  try {
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export const api = {
  get<T = any>(url: string, params?: any): Promise<T> {
    return http.get(url, { params }) as unknown as Promise<T>
  },
  post<T = any>(url: string, data?: any): Promise<T> {
    return http.post(url, data) as unknown as Promise<T>
  },
  put<T = any>(url: string, data?: any): Promise<T> {
    return http.put(url, data) as unknown as Promise<T>
  },
  delete<T = any>(url: string): Promise<T> {
    return http.delete(url) as unknown as Promise<T>
  }
}

export default http

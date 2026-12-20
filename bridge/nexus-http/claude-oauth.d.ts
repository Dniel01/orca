export const CLAUDE_OAUTH_FILE: string
export const CLAUDE_CALLBACK: string

export function redirectAllowed(uri: string): boolean
export function revokeClaudeOauth(file?: string): void

export type ClaudeOAuthStore = {
  read(): Record<string, unknown>
  write(data: Record<string, unknown>): void
}

export type ClaudeOAuthRequest = {
  method?: string
  headers?: Record<string, string | string[] | undefined>
  bodyText?: string
  on?(event: string, cb: (chunk?: string) => void): void
}

export type ClaudeOAuthResponse = {
  writeHead(status: number, headers: Record<string, string>): void
  end(body?: string): void
}

export function createClaudeOAuth(options?: {
  file?: string
  store?: ClaudeOAuthStore
  now?: () => number
  notify?: (code: string) => void
  origin?: string
}): {
  handle(req: ClaudeOAuthRequest, res: ClaudeOAuthResponse, url: URL): Promise<boolean>
  challenge(req: ClaudeOAuthRequest, res: ClaudeOAuthResponse): void
  authorized(req: ClaudeOAuthRequest): boolean
  metadata(req: ClaudeOAuthRequest, res: ClaudeOAuthResponse, url: URL): boolean
}

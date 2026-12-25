import type { NextFunction, Request, Response } from 'express'
import { createRemoteJWKSet, jwtVerify } from 'jose'

const keys = createRemoteJWKSet(new URL(process.env.JWKS_URL!))

export type User = { id: string; companyId: string }

export async function requireUser(req: Request, res: Response, next: NextFunction) {
  try {
    const token = req.headers.authorization?.replace(/^Bearer /, '') ?? ''
    const { payload } = await jwtVerify(token, keys, { issuer: process.env.JWT_ISSUER!, audience: 'support-bot' })
    res.locals.user = { id: String(payload.sub), companyId: String(payload.company_id) } satisfies User
    next()
  } catch {
    res.status(401).json({ error: 'Sign in first' })
  }
}

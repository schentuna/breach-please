import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (items) => items.forEach((c) => response.cookies.set(c.name, c.value, c.options)),
      },
    },
  )
  const { data } = await supabase.auth.getUser()
  if (!data.user) return NextResponse.redirect(new URL('/login', request.url))
  return response
}

export const config = { matcher: ['/admin/:path*', '/api/orders/:path*'] }

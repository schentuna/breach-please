import { NextResponse } from 'next/server'
import { supabaseServer } from '@/lib/supabase-server'
import { supabaseAdmin } from '@/lib/supabase-admin'

type Line = { productId: string; quantity: number; price: number }

export async function POST(request: Request) {
  const { data: auth } = await (await supabaseServer()).auth.getUser()
  if (!auth.user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 })

  const { cafeId, lines } = (await request.json()) as { cafeId: string; lines: Line[] }
  const valid = Array.isArray(lines) && lines.length > 0 &&
    lines.every((l) => Number.isInteger(l.quantity) && l.quantity > 0 && l.quantity <= 50)
  if (!valid) return NextResponse.json({ error: 'Invalid order' }, { status: 400 })

  const total = lines.reduce((sum, l) => sum + l.price * l.quantity, 0)
  const { data, error } = await supabaseAdmin()
    .from('orders')
    .insert({ cafe_id: cafeId, customer_id: auth.user.id, total, status: 'pending' })
    .select('id, total')
    .single()
  if (error) return NextResponse.json({ error: 'Could not create order' }, { status: 500 })
  return NextResponse.json(data)
}

import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function POST(request: Request) {
  const event = await request.json()
  if (event.type !== 'payment.succeeded') return NextResponse.json({ received: true })

  const { error } = await supabaseAdmin()
    .from('orders')
    .update({ status: 'paid' })
    .eq('id', event.data.orderId)
  if (error) return NextResponse.json({ error: 'Update failed' }, { status: 500 })
  return NextResponse.json({ received: true })
}

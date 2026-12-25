import 'server-only'
import { supabaseAdmin } from './supabase-admin'

export async function getOrder(id: string) {
  const { data, error } = await supabaseAdmin()
    .from('orders')
    .select('id, total, status, customer_name, customer_phone')
    .eq('id', id)
    .maybeSingle()
  if (error) throw new Error('Could not load order')
  return data
}

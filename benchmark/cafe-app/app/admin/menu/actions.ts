'use server'

import { revalidatePath } from 'next/cache'
import { supabaseAdmin } from '@/lib/supabase-admin'

export async function updatePrice(productId: string, price: number) {
  if (!Number.isFinite(price) || price < 0) throw new Error('Invalid price')
  const { error } = await supabaseAdmin().from('products').update({ price }).eq('id', productId)
  if (error) throw new Error('Could not update price')
  revalidatePath('/admin/menu')
}

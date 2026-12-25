import { redirect } from 'next/navigation'
import { supabaseServer } from '@/lib/supabase-server'
import { updatePrice } from './actions'

export default async function MenuAdmin() {
  const supabase = await supabaseServer()
  const { data: auth } = await supabase.auth.getUser()
  if (!auth.user) redirect('/login')
  const { data: profile } = await supabase.from('profiles').select('role').eq('id', auth.user.id).single()
  if (profile?.role !== 'admin') redirect('/')

  const { data: products } = await supabase.from('products').select('id, name, price')
  return (
    <ul>
      {products?.map((p) => (
        <li key={p.id}>
          <form action={async (form: FormData) => { 'use server'; await updatePrice(p.id, Number(form.get('price'))) }}>
            {p.name} <input name="price" defaultValue={p.price} /> <button>Save</button>
          </form>
        </li>
      ))}
    </ul>
  )
}

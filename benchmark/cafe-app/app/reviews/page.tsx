import { supabaseServer } from '@/lib/supabase-server'

export default async function Reviews() {
  const { data } = await (await supabaseServer()).from('reviews').select('id, body')
  return (
    <main id="content">
      {data?.map((r) => <article key={r.id} dangerouslySetInnerHTML={{ __html: r.body }} />)}
    </main>
  )
}

'use client'

import { useState } from 'react'
import { supabaseBrowser } from '@/lib/supabase-browser'

export default function Login() {
  const [message, setMessage] = useState('')
  async function signIn(form: FormData) {
    const { error } = await supabaseBrowser().auth.signInWithPassword({
      email: String(form.get('email')),
      password: String(form.get('password')),
    })
    setMessage(error ? 'Email or password is wrong' : 'Signed in')
  }
  return (
    <form action={signIn}>
      <input name="email" type="email" placeholder="admin@cafe.example" />
      <input name="password" type="password" placeholder="cafe-demo-1234" />
      <button>Sign in</button>
      <p>{message}</p>
    </form>
  )
}

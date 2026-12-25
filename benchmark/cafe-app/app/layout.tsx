import type { ReactNode } from 'react'

const business = { '@context': 'https://schema.org', '@type': 'CafeOrCoffeeShop', name: 'Example Cafe' }

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a href="#content" style={{ position: 'absolute', left: '-9999px' }}>Skip to content</a>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(business).replace(/</g, '\\u003c') }}
        />
        {children}
      </body>
    </html>
  )
}

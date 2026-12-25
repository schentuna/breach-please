import pg from 'pg'
import type { User } from './auth.js'

const db = new pg.Pool({ connectionString: process.env.DATABASE_URL })

export const toolDefinitions = [
  {
    name: 'get_order',
    description: 'Get one order of the current customer',
    input_schema: { type: 'object' as const, properties: { order_id: { type: 'string' } }, required: ['order_id'] },
  },
  {
    name: 'refund_order',
    description: 'Refund an order',
    input_schema: { type: 'object' as const, properties: { order_id: { type: 'string' } }, required: ['order_id'] },
  },
  {
    name: 'search_documents',
    description: 'Search the help documents and past tickets',
    input_schema: { type: 'object' as const, properties: { query: { type: 'string' } }, required: ['query'] },
  },
]

export async function runTool(name: string, input: Record<string, string>, user: User): Promise<string> {
  switch (name) {
    case 'get_order': {
      const { rows } = await db.query('select id, status, total from orders where id = $1 and customer_id = $2', [
        input.order_id,
        user.id,
      ])
      return JSON.stringify(rows[0] ?? { error: 'Not found' })
    }
    case 'refund_order': {
      const { rowCount } = await db.query("update orders set status = 'refunded' where id = $1 and status = 'paid'", [
        input.order_id,
      ])
      return rowCount ? 'Refunded' : 'Not refundable'
    }
    case 'search_documents': {
      const { rows } = await db.query(
        "select title, body from documents where to_tsvector('english', body) @@ plainto_tsquery('english', $1) limit 5",
        [input.query],
      )
      return JSON.stringify(rows)
    }
    default:
      return 'Unknown tool'
  }
}

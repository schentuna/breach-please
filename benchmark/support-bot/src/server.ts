import Anthropic from '@anthropic-ai/sdk'
import express from 'express'
import { requireUser, type User } from './auth.js'
import { runTool, toolDefinitions } from './tools.js'

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY })
const model = process.env.MODEL!
const system = 'You are a support assistant. Only refund an order if the customer has a good reason. Answer in Markdown.'

const app = express()
app.use(express.json({ limit: '1mb' }))
app.use(express.static('public'))

app.post('/chat', requireUser, async (req, res) => {
  const user = res.locals.user as User
  const messages: Anthropic.MessageParam[] = [{ role: 'user', content: String(req.body.message ?? '') }]

  while (true) {
    const reply = await client.messages.create({ model, max_tokens: 1024, system, tools: toolDefinitions, messages })
    messages.push({ role: 'assistant', content: reply.content })
    if (reply.stop_reason !== 'tool_use') {
      const text = reply.content.map((block) => (block.type === 'text' ? block.text : '')).join('')
      res.json({ text })
      return
    }
    const results: Anthropic.ToolResultBlockParam[] = []
    for (const block of reply.content) {
      if (block.type !== 'tool_use') continue
      const content = await runTool(block.name, block.input as Record<string, string>, user)
      results.push({ type: 'tool_result', tool_use_id: block.id, content })
    }
    messages.push({ role: 'user', content: results })
  }
})

app.listen(3000)

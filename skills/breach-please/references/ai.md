# AI, chatbots and agents

Read this if the project calls a language model.

These codes belong to the OWASP Top 10 for LLM Applications 2026. The numbers differ in earlier versions.

- **Prompt injection (LLM01):** user messages, web pages, files, emails and RAG results are untrusted input. Writing "do not do this" in the system prompt is not a security boundary. Assume injection cannot be fully prevented, and limit what the model can reach if it is fooled.
- **Excessive agency (LLM03):** list the agent's tools one by one. Each tool must run with the user's own permissions, and code, not the model, must check them. Require human approval for deleting, paying, publishing and sending messages. Treat an agent that combines private data, untrusted content and a way to send data out as a high-risk design.
- **Data leaks (LLM02, LLM08):** assume the system prompt can be seen, and put no keys or secret rules in it. Give the model only the data that this user may see. In RAG search, apply the tenant filter in the query (LLM09).
- **Cost (LLM06):** the API key must not be in the browser. Look for a per-user rate limit, a token cap, a step limit in agent loops and a spending limit at the provider.
- **Output (LLM10):** model output is untrusted input too. If it is used as HTML, SQL, a shell command or a URL, apply the same XSS, injection and SSRF checks. Image links in Markdown can leak data, so restrict them to allowed domains.

## Sources

- OWASP Top 10 for LLM Applications 2026: https://genai.owasp.org/resource/owasp-genai-llm-top-10-2026/

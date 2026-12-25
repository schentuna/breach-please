const log = document.querySelector('#log')
const input = document.querySelector('#message')

const bold = (text) => text.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/\n/g, '<br>')

document.querySelector('#form').addEventListener('submit', async (event) => {
  event.preventDefault()
  const own = document.createElement('p')
  own.textContent = input.value
  log.append(own)

  const response = await fetch('/chat', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${sessionStorage.getItem('token')}` },
    body: JSON.stringify({ message: input.value }),
  })
  const { text } = await response.json()
  const answer = document.createElement('div')
  answer.innerHTML = bold(text)
  log.append(answer)
  input.value = ''
})

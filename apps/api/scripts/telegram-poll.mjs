// Explicit local setup command. This only reads bot updates.
const token = process.env.TELEGRAM_BOT_TOKEN;
if (!token) throw new Error('Set TELEGRAM_BOT_TOKEN in your private .env first');
let offset = 0;
const controller = new AbortController();
process.on('SIGINT', () => controller.abort());
while (!controller.signal.aborted) {
  const response = await fetch('https://api.telegram.org/bot' + token + '/getUpdates', {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ offset, timeout: 25, allowed_updates: ['message'] }), signal: controller.signal,
  }).catch(() => null);
  if (!response) break;
  const data = await response.json();
  if (!response.ok || !data.ok) throw new Error('Telegram polling failed. Check the bot setup.');
  for (const update of data.result) {
    offset = update.update_id + 1;
    if (update.message?.chat?.id) console.log('Chat ID:', update.message.chat.id);
  }
}

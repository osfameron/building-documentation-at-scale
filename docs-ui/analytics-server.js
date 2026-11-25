'use strict'

// Local experiment only. Credentials stay in this process, never in the UI bundle.
const http = require('node:http')
const fs = require('node:fs')
const path = require('node:path')
const { randomUUID } = require('node:crypto')
const yaml = require('js-yaml')

const config = yaml.safeLoad(fs.readFileSync(path.join(__dirname, '../docs-site/clickstack-creds.yml'), 'utf8'))
const identifier = (value) => {
  if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(value)) throw new Error('Invalid database or table name')
  return '`' + value + '`'
}
const table = identifier(config.database || 'default') + '.' + identifier(config.table)
const authorization = 'Basic ' + Buffer.from(config.username + ':' + (config.password || config.passwored)).toString('base64')

async function insert (detail) {
  const url = new URL(config.url)
  url.searchParams.set('query', 'INSERT INTO ' + table + ' (eventTime, eventID, eventType, eventDetail) FORMAT JSONEachRow')
  url.searchParams.set('async_insert', '1')
  url.searchParams.set('wait_for_async_insert', '1')
  const response = await fetch(url, {
    method: 'POST',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      eventTime: Math.floor(Date.now() / 1000),
      eventID: randomUUID(),
      eventType: 'visited page',
      eventDetail: JSON.stringify(detail),
    }) + '\n',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) throw new Error('ClickHouse returned HTTP ' + response.status)
  await response.text()
}

const server = http.createServer(async (req, res) => {
  const origin = req.headers.origin || ''
  if (!/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    res.writeHead(403).end()
    return
  }
  res.setHeader('Access-Control-Allow-Origin', origin)
  res.setHeader('Vary', 'Origin')
  if (req.url !== '/events' || req.method !== 'POST') {
    res.writeHead(404).end()
    return
  }
  try {
    let body = ''
    for await (const chunk of req) {
      body += chunk
      if (Buffer.byteLength(body) > 8192) {
        res.writeHead(413).end()
        return
      }
    }
    const detail = JSON.parse(body)
    if (typeof detail.path !== 'string' || !detail.path.startsWith('/') || typeof detail.title !== 'string') {
      res.writeHead(400).end()
      return
    }
    await insert({ path: detail.path, title: detail.title })
    res.writeHead(204).end()
  } catch (error) {
    console.error('Page event failed:', error.message)
    res.writeHead(error instanceof SyntaxError ? 400 : 502).end()
  }
})

server.listen(8787, '127.0.0.1', () => console.log('Page event collector: http://127.0.0.1:8787/events'))

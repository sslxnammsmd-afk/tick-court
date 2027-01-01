import {
  readFileSync,
  writeFileSync,
  existsSync,
  mkdirSync,
  copyFileSync,
  mkdtempSync,
  rmSync,
} from 'node:fs'
import { join, dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { tmpdir } from 'node:os'
import { spawn, execFileSync } from 'node:child_process'
import { createInterface } from 'node:readline'
import assert from 'node:assert/strict'
import { cases } from './cases.mjs'
import { scenario } from './replay.mjs'
const base = dirname(fileURLToPath(import.meta.url))
const pkg = join(base, 'node_modules')
const tool = (name, bin) => join(pkg, '@knolo', name, 'bin', bin + '.mjs')
const box = tool('box', 'knolo-box'),
  cli = tool('cli', 'knolo'),
  mcp = tool('mcp', 'knolo-mcp')
const scratch = mkdtempSync(join(tmpdir(), 'tickcourt-'))
process.on('exit', () => {
  if (dirname(scratch) === resolve(tmpdir()) && scratch.startsWith(join(tmpdir(), 'tickcourt-')))
    rmSync(scratch, { recursive: true, force: true, maxRetries: 4 })
})
const dest = join(base, 'proof')
const env = {
  ...process.env,
  HOME: scratch,
  USERPROFILE: scratch,
  GROK_HOME: join(scratch, 'isolated'),
  KNOLO_HOME: join(scratch, '.knolo'),
}
const run = (...args) =>
  execFileSync(process.execPath, args, { cwd: scratch, env, encoding: 'utf8' })
const read = (p) => readFileSync(p, 'utf8')
const js = (o) => JSON.stringify(o)
function material(c) {
  return [
    '# ' + c.query + ' | ' + c.symptom,
    'Rule: ' + c.invariant,
    'Input: ' + js(c.trace),
    'Fault: ' + c.fault,
    'Broken: ' + js(c.observed),
    'Expected: ' + js(c.expected),
    'Repair: ' + c.fix,
    'Control: ' + c.control,
    'Limit: ' + c.limit,
    'Case ID: ' + c.id,
  ].join('\n')
}
const config = join(scratch, 'box.config.json')
const home = join(scratch, '.knolo', 'box')
const mount = join(home, 'knolo-mcp.json')
const mode = process.argv[2] || 'verify'
assert.ok(['demo', 'build', 'verify', 'ask'].includes(mode))
const published = mode === 'verify' || mode === 'ask'
const image = published ? join(dest, 'skills.v5') : join(scratch, 'share', 'skills.v5')
const receipt = published ? join(dest, 'sample.receipt.json') : join(scratch, 'sample.receipt.json')
let bundle
if (published) {
  bundle = JSON.parse(read(receipt))
  for (const op of ['verify', 'cite']) {
    const out = run(cli, 'receipt', op, receipt, '--pack', image)
    const actual = JSON.parse(out)
    assert.deepEqual(actual, JSON.parse(read(join(dest, op + '.txt'))))
    if (op === 'verify') assert.equal(actual.ok, true)
    if (mode === 'verify') console.log(out.trim())
  }
  // Mount the exact artifact reviewers downloaded using its public read policy.
  mkdirSync(home, { recursive: true })
  const policyPath = join(home, 'policy.json')
  writeFileSync(policyPath, js(bundle.policy))
  writeFileSync(
    mount,
    js({
      agentId: 'tickcourt',
      auditDir: join(home, 'audit'),
      mounts: [
        {
          id: 'skills',
          path: image,
          sha256: bundle.pack.byteSha256,
          stateRoot: bundle.pack.stateRoot,
          policyPath,
          agents: ['tickcourt'],
          principal: 'box:reader',
        },
      ],
    }),
  )
} else {
  if (mode === 'build') assert.ok(!existsSync(dest), 'proof already exists')
  const skills = join(scratch, 'skills'),
    managed = join(scratch, 'managed')
  mkdirSync(skills)
  mkdirSync(managed)
  for (const { id } of cases) {
    const folder = join(skills, id)
    mkdirSync(folder)
    writeFileSync(join(folder, 'SKILL.md'), material(scenario(id)) + '\n')
  }
  run(
    box,
    'init',
    '--config',
    config,
    '--skills',
    skills,
    '--managed-skills',
    managed,
    '--agent',
    'tickcourt',
  )
  run(box, 'build', '--config', config)
  mkdirSync(dirname(image))
  run(box, 'export', '--config', config, '--out', dirname(image), '--license', 'Apache-2.0')
  assert.ok(existsSync(image))
}
const child = spawn(process.execPath, [mcp, '--config', mount], {
  env,
  cwd: scratch,
  stdio: ['pipe', 'pipe', 'inherit'],
})
const lines = createInterface({ input: child.stdout })[Symbol.asyncIterator]()
let seq = 0
const tell = (r) => child.stdin.write(js({ jsonrpc: '2.0', ...r }) + '\n')
async function ask(method, params) {
  tell({ method, params, id: ++seq })
  while (true) {
    const line = await lines.next()
    assert.ok(!line.done)
    const reply = JSON.parse(line.value)
    if (reply.id !== seq) continue
    if (reply.error) throw Error(js(reply.error))
    if (reply.result.isError) throw Error(js(reply.result.content).slice(0, 400))
    return reply.result
  }
}
let sample
const guard = setTimeout(() => child.kill(), 25000)
try {
  await ask('initialize', {
    protocolVersion: '2025-11-25',
    capabilities: {},
    clientInfo: { name: 'tickcourt', version: '1.0.0' },
  })
  tell({ method: 'notifications/initialized' })
  const defs = await ask('tools/list', {})
  const search = defs.tools.find((t) => t.name === 'knolo_search')
  assert.ok(search)
  const questions =
    mode === 'ask' ? [{ query: process.argv.slice(3).join(' ') || cases[0].query }] : cases
  for (const item of questions) {
    const a = await ask('tools/call', { name: 'knolo_search', arguments: { query: item.query } })
    const body = a.structuredContent || JSON.parse(a.content[0].text)
    const hit = body.hits[0]
    if (mode === 'ask') {
      console.log(hit?.excerpt || 'No matching case. Try a query from the README.')
      continue
    }
    const c = scenario(item.id)
    assert.deepEqual(c.corrected, c.expected)
    assert.notDeepEqual(c.observed, c.expected)
    assert.ok(hit?.excerpt.includes('skills/' + item.id + '/SKILL.md'), 'wrong case: ' + item.id)
    assert.ok(readFileSync(image).includes(Buffer.from(material(c))), 'source mismatch: ' + item.id)
    if (published && !sample) {
      const record = bundle.receipt
      assert.equal(record.query, item.query)
      assert.equal(record.hitCount, 1)
      assert.equal(hit.objectId, record.queryResult.hits[0].objectId)
      assert.equal(hit.resultRoot, record.queryResult.resultRoot)
    }
    console.log('found', item.id, '| broken', js(c.observed), '| corrected', js(c.corrected))
    sample ??= body
  }
} finally {
  child.stdin.end()
  child.kill()
  clearTimeout(guard)
}
if (!published) {
  const receiptId = sample.hits[0].receiptId
  assert.match(receiptId, /^qr_[a-f0-9]+$/)
  run(cli, 'receipt', 'export', receiptId, '--config', mount, '--out', receipt)
  const files = { 'skills.v5': image, 'sample.receipt.json': receipt }
  for (const op of ['verify', 'cite']) {
    const out = run(cli, 'receipt', op, 'sample.receipt.json', '--pack', 'share/skills.v5')
    if (op === 'verify') assert.equal(JSON.parse(out).ok, true)
    console.log(op, out.trim())
    const f = join(scratch, op + '.txt')
    writeFileSync(f, out)
    files[op + '.txt'] = f
  }
  for (const f of Object.values(files)) {
    const data = readFileSync(f).toString('utf8')
    assert.ok(
      !/([A-Za-z]:[\\/]|Users[\\/]|\/home\/|\/tmp\/|[\w.-]+@[\w.-]+\.\w+|cph_|Bearer |local-private|tickcourt-[a-zA-Z0-9]{6})/.test(
        data,
      ),
      'private path in ' + f.split(/[\\/]/).pop(),
    )
  }
  if (mode === 'build') {
    mkdirSync(dest)
    for (const [name, f] of Object.entries(files)) copyFileSync(f, join(dest, name))
  }
}

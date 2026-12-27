const { pipeline } = require('node:stream/promises')
const { createReadStream, createWriteStream } = require('node:fs')
const { execFileSync } = require('node:child_process')
const path = require('node:path')
const { createHash } = require('node:crypto')

async function checksum(file, algorithm = 'sha256', encoding = 'hex') {
  const hash = createHash(algorithm)
  for await (const chunk of createReadStream(file)) hash.update(chunk)
  return hash.digest(encoding)
}

async function fetchFile(url, file) {
  const response = await fetch(url)
  if (!response.ok) throw Error('HTTP ' + response.status + ' downloading ' + url)
  await pipeline(response.body, createWriteStream(file))
}

async function extractTool(temp, target, tool, release) {
  const name = tool + (target.startsWith('win32-') ? '.exe' : '')
  const archive = path.join(temp, 'tool.tgz')
  const url = `https://registry.npmjs.org/@${tool}-installer/${target}/-/${target}-${release.version}.tgz`
  await fetchFile(url, archive)
  if (await checksum(archive, 'sha512', 'base64') !== release.integrity)
    throw Error(tool + ' archive checksum mismatch')
  execFileSync('tar', ['-xzf', archive, '-C', temp, 'package/' + name])
  return path.join(temp, 'package', name)
}

module.exports = { checksum, fetchFile, extractTool }

const fs = require('node:fs/promises')
const path = require('node:path')
const { generate } = require('./generate-manifest.cjs')
const { checksum, fetchFile, extractTool } = require('./utils.cjs')

const bin = path.join(__dirname, '..', 'bin')

async function installTool(name, expected, download) {
  const dest = path.join(bin, name)
  const current = await checksum(dest).catch(error => {
    if (error.code !== 'ENOENT') throw error
  })
  if (current !== expected) {
    console.log('Installing', name)
    const temp = await fs.mkdtemp(path.join(bin, '.install-'))
    try {
      const file = await download(temp)
      if (await checksum(file) !== expected) throw Error(name + ' checksum mismatch')
      await fs.rename(file, dest)
    } finally {
      await fs.rm(temp, { recursive: true, force: true })
    }
  }
  await fs.chmod(dest, 0o755)
}

async function install() {
  await fs.mkdir(bin, { recursive: true })
  const manifest = path.join(__dirname, '..', 'tool-manifest.json')
  const contents = await fs.readFile(manifest, 'utf8').catch(async error => {
    if (error.code !== 'ENOENT') throw error
    await generate()
    return fs.readFile(manifest, 'utf8')
  })
  const releases = JSON.parse(contents)
  const target = process.platform + '-' + process.arch
  const tools = releases[target]
  if (!tools) throw Error('Unsupported platform: ' + target)
  const suffix = process.platform === 'win32' ? '.exe' : ''
  const { 'yt-dlp': yt, ...archives } = tools
  const { version, asset, sha256 } = yt
  await installTool('yt-dlp' + suffix, sha256, async temp => {
    const file = path.join(temp, asset)
    await fetchFile('https://github.com/yt-dlp/yt-dlp/releases/download/' + version + '/' + asset, file)
    return file
  })

  for (const [tool, release] of Object.entries(archives)) {
    const name = tool + suffix
    await installTool(name, release.sha256, temp =>
      extractTool(temp, target, tool, release))
  }
  console.log('Installed media tools for', target)
}

install().catch(error => {
  console.error(error)
  process.exitCode = 1
})

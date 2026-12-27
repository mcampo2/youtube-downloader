const fs = require('node:fs/promises')
const os = require('node:os')
const path = require('node:path')
const { checksum, extractTool } = require('./utils.cjs')

const manifest = path.join(__dirname, '..', 'tool-manifest.json')
const platforms = [
  'darwin-arm64',
  'darwin-x64',
  'linux-arm64',
  'linux-x64',
  'win32-x64'
]

function getYtDlpAsset(platform) {
  if (platform.startsWith('darwin-')) return 'yt-dlp_macos'
  if (platform === 'linux-arm64') return 'yt-dlp_linux_aarch64'
  if (platform === 'linux-x64') return 'yt-dlp_linux'
  if (platform === 'win32-x64') return 'yt-dlp.exe'
  throw Error('No yt-dlp asset for ' + platform)
}

async function metadata(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(30000) })
  if (!response.ok) throw Error('HTTP ' + response.status + ' fetching ' + url)
  return response.json()
}

function youtubeRelease(release, asset) {
  const version = release.tag_name
  const digest = release.assets.find(item => item.name === asset)?.digest
  if (!/^\d{4}\.\d{2}\.\d{2}(?:\.\d+)?$/.test(version) || !/^sha256:[a-f0-9]{64}$/.test(digest))
    throw Error('Invalid yt-dlp release or missing digest for ' + asset)
  return { version, asset, sha256: digest.slice(7) }
}

async function npmRelease(target, tool, previous) {
  const name = '@' + tool + '-installer/' + target
  const pkg = await metadata('https://registry.npmjs.org/' + name.replace('/', '%2f') + '/latest')
  const version = pkg.version
  const integrity = pkg.dist?.integrity?.match(/^sha512-([A-Za-z0-9+/]{86}==)$/)?.[1]
  if (pkg.name !== name || !/^\d+\.\d+\.\d+$/.test(version) || !integrity)
    throw Error('Invalid release metadata for ' + name)

  // An identical archive contains the same executable.
  if (previous?.integrity === integrity && /^[a-f0-9]{64}$/.test(previous.sha256))
    return { version, integrity, sha256: previous.sha256 }

  console.log('Verifying', name, version)
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'tool-release-'))
  try {
    const binary = await extractTool(temp, target, tool, { version, integrity })
    return { version, integrity, sha256: await checksum(binary) }
  } finally {
    await fs.rm(temp, { recursive: true, force: true })
  }
}

async function generate() {
  const original = await fs.readFile(manifest, 'utf8').catch(error => {
    if (error.code !== 'ENOENT') throw error
    return '{}'
  })
  const previous = JSON.parse(original)
  const latest = await metadata('https://api.github.com/repos/yt-dlp/yt-dlp/releases/latest')
  const next = {}
  for (const target of platforms) {
    const yt = youtubeRelease(latest, getYtDlpAsset(target))
    const [ffmpeg, ffprobe] = await Promise.all(['ffmpeg', 'ffprobe'].map(tool =>
      npmRelease(target, tool, previous[target]?.[tool])))
    next[target] = { ffmpeg, ffprobe, 'yt-dlp': yt }
  }

  const output = JSON.stringify(next, null, 2) + '\n'
  if (original === output) return console.log('Tool manifest is up to date.')
  const temp = manifest + '.' + process.pid + '.tmp'
  try {
    await fs.writeFile(temp, output)
    await fs.rename(temp, manifest)
  } finally {
    await fs.rm(temp, { force: true })
  }
  console.log('Updated tool-manifest.json.')
}

module.exports = { generate }

if (require.main === module) generate().catch(error => {
  console.error(error)
  process.exitCode = 1
})

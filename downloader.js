const { spawn } = require('node:child_process')
const { createInterface } = require('node:readline')
const path = require('node:path')
const fs = require('node:fs/promises')
const bin = path.join(__dirname, 'bin')

function videoURL(input) {
  const url = new URL(input)
  const host = url.hostname.replace(/^(www|m|music)\./, '')
  let id
  if (host === 'youtu.be') id = url.pathname.slice(1)
  if (host === 'youtube.com') {
    id = url.pathname === '/watch' ? url.searchParams.get('v')
      : url.pathname.match(/^\/(?:shorts|live|embed)\/([^/]+)/)?.[1]
  }
  if (!/^https?:$/.test(url.protocol) || !/^[\w-]{11}$/.test(id || ''))
    throw Error('Enter a valid YouTube video URL.')
  return 'https://www.youtube.com/watch?v=' + id
}

function run(url, args, signal, onLine) {
  signal.throwIfAborted()
  return new Promise((resolve, reject) => {
    const child = spawn(path.join(bin, 'yt-dlp'), [
      '--ignore-config', '--no-playlist', '--no-warnings', '--no-color',
      '--ffmpeg-location', bin, '--js-runtimes', 'node:' + process.execPath,
      ...args, '--', url
    ], { detached: true, env: { ...process.env, ELECTRON_RUN_AS_NODE: '1' },
      stdio: ['ignore', 'pipe', 'pipe'] })
    const cancel = () => {
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL') } catch {}
      }
    }
    signal.addEventListener('abort', cancel, { once: true })
    let error = ''
    child.stderr.on('data', chunk => { error = (error + chunk).slice(-2000) })
    createInterface({ input: child.stdout }).on('line', onLine)
    child.on('error', reject)
    child.on('close', code => {
      signal.removeEventListener('abort', cancel)
      if (signal.aborted) reject(signal.reason)
      else if (code) reject(Error(error.trim() || 'Download failed.'))
      else resolve()
    })
  })
}

async function inspect(url, signal) {
  let json
  await run(url, ['-J', '--skip-download'], signal, line => { json = line })
  const { title, formats, is_live } = JSON.parse(json)
  if (is_live) throw Error('Live streams are unsupported.')
  const heights = ext => [...new Set(formats.filter(f =>
    f.ext === ext && f.vcodec !== 'none' && f.height &&
    (ext !== 'mp4' || f.vcodec?.startsWith('avc1'))).map(f => f.height))]
    .sort((a, b) => b - a)
  return { title, mp4: heights('mp4'), webm: heights('webm') }
}

async function download(url, folder, format, quality, signal, update) {
  if (!['mp4','webm','mp3'].includes(format) || !Number.isInteger(quality) || quality < 1)
    throw Error('Select a valid format and quality.')
  const dir = await fs.mkdtemp(path.join(folder, '.youtube-'))
  try {
    // QuickTime cannot decode every video codec offered in an MP4 container.
    const video = '[ext=' + format + '][height=' + quality + ']' +
      (format === 'mp4' ? '[vcodec^=avc1]' : '')
    const audio = format === 'mp4' ? '[ext=m4a][acodec^=mp4a]' : '[ext=webm]'
    const combined = 'b' + video + (format === 'mp4' ? '[acodec^=mp4a]' : '')
    const args = format === 'mp3'
      ? ['-f','ba/b','-x','--audio-format','mp3','--audio-quality', quality + 'K']
      : ['-f','bv' + video + '+ba' + audio + '/' + combined, '--merge-output-format', format]
    await run(url, [...args, '-o', path.join(dir.replaceAll('%','%%'), '%(title).130B [%(id)s].%(ext)s'),
      '--newline','--progress','--progress-template',
      'download:PROGRESS %(progress._percent_str)s|%(progress._speed_str)s|%(progress._eta_str)s',
      '--progress-template','postprocess:PROCESSING'], signal, line => {
      if (line.startsWith('PROGRESS ')) {
        const [percent,speed,eta] = line.slice(9).split('|').map(value => value.trim())
        update({ percent: parseFloat(percent) || 0, label: [percent, speed.includes('Unknown') ? '' : speed, eta === 'NA' ? '' : 'ETA ' + eta].join('  ') })
      } else if (line === 'PROCESSING') update({ label: 'Processing…' })
    })
    const name = (await fs.readdir(dir)).find(file => file.endsWith('.' + format))
    if (!name) throw Error('No output file produced.')
    signal.throwIfAborted()
    const target = path.join(folder, name)
    try {
      await fs.copyFile(path.join(dir,name), target, fs.constants.COPYFILE_EXCL)
    } catch (error) {
      if (error.code === 'EEXIST') throw Error('This file already exists in the selected folder.')
      throw error
    }
    return target
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
}

module.exports = { videoURL, inspect, download }

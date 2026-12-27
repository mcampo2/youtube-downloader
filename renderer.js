const $ = selector => document.querySelector(selector)
const url = $('#url')
const format = $('#format')
const quality = $('#quality')
const bar = $('progress')
const statusText = $('.status')
const download = $('.download')
let info, timer

function status(label, percent) {
  statusText.textContent = statusText.title = label
  if (Number.isFinite(percent)) bar.value = percent
  else bar.removeAttribute('value')
}

function options() {
  const audio = format.value === 'mp3'
  const values = audio ? [320, 256, 192, 128] : info?.[format.value] || []
  quality.replaceChildren(...values.map(value => new Option(value + (audio ? ' kbps' : 'p'), value)))
  if (!values.length) quality.add(new Option(info ? 'Unavailable' : 'Automatic', ''))
  quality.disabled = !values.length
  download.disabled = !info || !values.length
  if (info) status(values.length ? 'Ready' : 'Choose a different format')
}

function busy(active) {
  for (const control of [url, format, quality, download, $('#paste'), $('#browse')])
    control.disabled = active
  $('#cancel').hidden = bar.hidden = !active
  download.hidden = active
  if (active) $('#show').hidden = true
  else options()
}

async function run(save) {
  busy(true)
  status(save ? 'Starting download…' : 'Checking video…')
  const result = await window.api.run({
    input: url.value.trim(),
    format: save ? format.value : null,
    quality: Number(quality.value)
  }).catch(error => ({ error: error.message }))
  if (!save && !result.error) {
    info = result
    $('#title').textContent = $('#title').title = info.title
    if (!info[format.value]?.length && format.value !== 'mp3')
      format.value = info.mp4.length ? 'mp4' : info.webm.length ? 'webm' : 'mp3'
  }
  busy(false)
  if (result.error) status(result.error)
  if (result.saved) {
    status('Download complete')
    $('#show').hidden = false
  }
}

url.oninput = () => {
  clearTimeout(timer)
  info = null
  $('#title').textContent = $('#title').title = ''
  $('#show').hidden = true
  options()
  status(url.value ? 'Enter a YouTube video link' : 'Ready')
  if (/^[a-z]+:\/\/\S+(?:v=|\/)[\w-]{11}(?:[?&#].*)?$/i.test(url.value.trim()))
    timer = setTimeout(() => run(false), 550)
}
url.onkeydown = event => {
  if (event.key === 'Enter') {
    clearTimeout(timer)
    run(false)
  }
}
$('#paste').onclick = async () => {
  url.value = (await window.api.paste()).trim()
  url.oninput()
}
function setFolder(folder) {
  $('#folder').value = $('#folder').title = folder
  $('#folder').scrollLeft = $('#folder').scrollWidth
}
window.api.folder().then(setFolder)
$('#browse').onclick = async () => setFolder(await window.api.browse())
format.onchange = options
download.onclick = () => run(true)
$('#cancel').onclick = () => window.api.cancel()
$('#show').onclick = () => window.api.show()
window.api.progress(({ label, percent }) => status(label, percent))
options()

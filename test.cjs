const {inspect,download,videoURL}=require('./downloader')
const fs=require('node:fs')
const assert=require('node:assert/strict')
const exec=require('node:child_process').execFileSync
const dir=fs.mkdtempSync(require('node:os').tmpdir()+'/yt-test-')
const file=dir+'/sample.mp4'
exec('./bin/ffmpeg',['-loglevel','error','-f','lavfi','-i','color=size=320x240','-f','lavfi','-i','sine','-t','2','-c:v','libx264','-c:a','aac',file])
exec('./bin/ffmpeg',['-loglevel','error','-i',file,'-c','copy','-f','dash',dir+'/clip.mpd'])
const server=require('node:http').createServer((req,res)=>{
  const source=dir+'/'+require('node:path').basename(req.url)
  if(!fs.existsSync(source)) return res.writeHead(404).end()
  res.writeHead(200,{'Content-Type':source.endsWith('.mpd')?'application/dash+xml':'video/mp4','Content-Length':fs.statSync(source).size})
  fs.createReadStream(source).pipe(res)
})
server.listen(0,'127.0.0.1',async()=>{
  try {
    assert.throws(()=>videoURL('https://example.com/watch?v=aaaaaaaaaaa'))
    assert.equal(videoURL('https://youtu.be/aaaaaaaaaaa?t=2'),'https://www.youtube.com/watch?v=aaaaaaaaaaa')
    const url='http://127.0.0.1:'+server.address().port+'/sample.mp4'
    const signal=new AbortController().signal
    const dash=url.replace('sample.mp4','clip.mpd')
    const metadata=await inspect(dash,signal)
    assert.deepEqual(metadata.mp4,[240])
    const video=await download(dash,dir,'mp4',240,signal,console.log)
    const streams=exec('./bin/ffprobe',['-v','error','-show_entries','stream=codec_type','-of','csv=p=0',video]).toString()
    assert.match(streams,/video/)
    assert.match(streams,/audio/)
    const codecs=exec('./bin/ffprobe',['-v','error','-show_entries','stream=codec_name','-of','csv=p=0',video]).toString()
    assert.deepEqual(codecs.trim().split('\n').sort(), ['aac','h264'])
    const result=await download(url,dir,'mp3',192,signal,console.log)
    assert.equal(exec('./bin/ffprobe',['-v','error','-show_entries','stream=codec_name','-of','csv=p=0',result]).toString().trim(),'mp3')
    const stop=new AbortController()
    const pending=download(url,dir,'mp3',192,stop.signal,()=>{})
    setTimeout(()=>stop.abort(),100)
    await assert.rejects(pending,{name:'AbortError'})
    assert.ok(!fs.readdirSync(dir).some(name=>name.startsWith('.youtube-')))
  } finally {server.close(); fs.rmSync(dir,{recursive:true,force:true})}
})

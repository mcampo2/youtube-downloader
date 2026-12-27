# YouTube Downloader

An Electron desktop app for saving individual YouTube videos as MP4 or WebM files, or extracting the audio as MP3. Paste a link to see the video title and available resolutions before downloading.

<img src="assets/screenshot.png" width="580" alt="YouTube Downloader with an empty video URL field, MP4 selected, and the Downloads folder as the destination">

## Installation

```sh
$ npm install
$ npm start
```

## Download a video or audio file

1. Copy a YouTube link and click **Paste**. Wait for the title to appear.
2. Choose **MP4** or **WebM** and select an available resolution. For audio only, choose **MP3** and select 128, 192, 256, or 320 kbps.
3. Keep the default Downloads folder or click **Browse…** to choose another destination.
4. Click **Download**. You can cancel while the download is in progress.
5. When the download finishes, click **Open File Location** to reveal the saved file.

The app accepts standard YouTube links, Shorts, and `youtu.be` links. A video link with a playlist parameter downloads only that video. Live streams and whole playlists are unsupported.

If a resolution is missing, try the other video format. MP4 options are limited to H.264 video for QuickTime compatibility.

# AI Media Player

A static, browser-based media player built with HTML, CSS, and JavaScript. It can be served directly from the filesystem or through the included Nginx Docker image.

## Getting started (no Docker)

1. Open `index.html` in your browser.

## Docker

Build and run the container:

```sh
docker build -t ai-media-player .
docker run --rm -p 8080:8080 ai-media-player
```

Then open http://localhost:8080.

## Project structure

- `index.html`
- `style.css`
- `script.js`
- `Dockerfile`
- `nginx.conf`

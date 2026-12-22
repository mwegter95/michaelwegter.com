/// <reference types="vitest/config" />
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// Shared bowling sessions live at /bowling/#<token>. GitHub Pages answers an unknown path with
// 404.html, which breaks link previews in Messages, so /bowling/ gets a real copy of the app shell
// with its own title and a noindex tag. It says nothing about any session.
function bowlingShell() {
  let outDir
  return {
    name: 'bowling-shell',
    apply: 'build',
    configResolved(config) { outDir = config.build.outDir },
    closeBundle() {
      const title = 'Shared bowling session'
      const about = 'Scorecard, videos, ball paths and stats'
      const html = readFileSync(`${outDir}/index.html`, 'utf8')
        .replace(/<title>.*?<\/title>/, `<title>${title}</title>\n    <meta name="robots" content="noindex, nofollow" />\n    <meta name="referrer" content="no-referrer" />`)
        .replace(/(<meta name="description" content=")[^"]*/, `$1${about}`)
        .replace(/(<meta property="og:title" content=")[^"]*/, `$1${title}`)
        .replace(/(<meta property="og:description" content=")[^"]*/, `$1${about}`)
        .replace(/\s*<meta property="og:url"[^>]*>/, '')
      mkdirSync(`${outDir}/bowling`, { recursive: true })
      writeFileSync(`${outDir}/bowling/index.html`, html)
    },
  }
}

export default defineConfig({
  plugins: [react(), bowlingShell()],
  base: '/',
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false,
  },
})

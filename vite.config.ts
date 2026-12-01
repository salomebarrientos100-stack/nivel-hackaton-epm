import fs from 'node:fs'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'
import { viteSingleFile } from 'vite-plugin-singlefile'

// `npm run html` arma nivel.html: un solo archivo que abre con doble clic, sin servidor.
// Lleva los datos del reto adentro, así que es solo para uso local: no se sube ni se publica.
function datosEmbebidos(): Plugin {
  return {
    name: 'nivel-datos-embebidos',
    transformIndexHtml(html) {
      const datos = fs.readFileSync('public/data/hogares.json', 'utf8').replace(/</g, '\\u003c')
      const icono = `data:image/svg+xml;base64,${fs.readFileSync('public/favicon.svg').toString('base64')}`
      return html
        .replace('href="/favicon.svg"', `href="${icono}"`)
        .replace('</head>', `<script>window.__NIVEL_DATOS__=${datos}</script></head>`)
    },
  }
}

// https://vite.dev/config/
export default defineConfig(({ mode }) => mode === 'standalone'
  ? { plugins: [react(), datosEmbebidos(), viteSingleFile()], publicDir: false, build: { outDir: 'dist-standalone' } }
  : { plugins: [react()] })

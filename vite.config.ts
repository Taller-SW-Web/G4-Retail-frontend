/// <reference types="vitest/config" />
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import vercel from './vercel.json'

/** Lo mínimo del proxy de desarrollo que se usa aquí, sin depender de los tipos de Node. */
type ProxyConEventos = {
  on: (evento: 'proxyReq', manejador: (peticion: { removeHeader: (nombre: string) => void }) => void) => void
}

/**
 * Las mismas cabeceras de seguridad que sirve Vercel (seguridad.md SEG-1), para que `vite preview`
 * muestre en local cualquier recurso que la CSP bloquearía en producción.
 */
const cabecerasProduccion = Object.fromEntries(
  vercel.headers.flatMap((regla) => regla.headers.map((c) => [c.key, c.value] as const)),
)

export default defineConfig({
  plugins: [react(), tailwindcss()],
  preview: {
    headers: cabecerasProduccion,
  },
  server: {
    proxy: {
      '/api/v1/auth': {
        target: 'https://g7-auth-service.onrender.com',
        changeOrigin: true,
        secure: false,
        // G7 responde 403 a peticiones con Origin localhost; el proxy local no debe reenviarlo.
        configure: (proxy) => {
          const emisor = proxy as unknown as ProxyConEventos
          emisor.on('proxyReq', (peticion) => peticion.removeHeader('origin'))
        },
      },
    },
  },
  test: {
    environment: 'node',
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.test.{ts,tsx}', 'src/**/*.d.ts'],
      reporter: ['text', 'html', 'json', 'json-summary'],
    },
  },
})

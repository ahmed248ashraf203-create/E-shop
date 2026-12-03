import react, { reactCompilerPreset } from '@vitejs/plugin-react'
import babel from '@rolldown/plugin-babel'
import { defineConfig, loadEnv } from 'vite'

// https://vite.dev/config/
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  return {
  plugins: [
    react(),
    babel({ presets: [reactCompilerPreset()] })
  ],
  server: env.VITE_WP_PROXY_TARGET ? {
    proxy: {
      '/wp-api': {
        target: env.VITE_WP_PROXY_TARGET,
        changeOrigin: true,
        // Set-Cookie is forwarded by the proxy; rewrite its backend path to the
        // browser-visible proxy path, and remove upstream Domain if configured.
        cookieDomainRewrite: '',
        cookiePathRewrite: { '/wp': '/wp-api', '/wp/': '/wp-api/' },
        rewrite: (path) => path.replace(/^\/wp-api/, '/wp'),
      },
    },
  } : undefined,
  }
})

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import path from 'path'

export default defineConfig({
  plugins: [react()],
  css: {
    postcss: {
      plugins: [
        {
          postcssPlugin: 'taro-design-px-to-rem',
          Declaration(decl) {
            const file = decl.source?.input?.file || ''
            if (file.endsWith('h5-responsive.css')) return
            if (!decl.value || !decl.value.includes('px')) return
            decl.value = decl.value.replace(/(-?\d+(?:\.\d+)?)px\b/g, (match, num) => {
              const n = parseFloat(num)
              if (Math.abs(n) <= 1) return match
              return `${Number((n / 100).toFixed(4))}rem`
            })
          }
        }
      ]
    }
  },
  resolve: {
    dedupe: ['react', 'react-dom'],
    alias: {
      '@tarojs/taro': path.resolve(__dirname, 'h5-shim/taro.ts'),
      '@tarojs/components': path.resolve(__dirname, 'h5-shim/components.tsx'),
      react: path.resolve(__dirname, 'node_modules/react'),
      'react-dom': path.resolve(__dirname, 'node_modules/react-dom')
    }
  },
  define: {
    'process.env.TARO_ENV': JSON.stringify('h5')
  },
  appType: 'mpa',
  build: {
    rollupOptions: { input: path.resolve(__dirname, 'h5.html') }
  },
  server: {
    host: '127.0.0.1',
    port: 10086,
    open: '/h5.html',
    proxy: {
      '/api': 'http://127.0.0.1:8000',
      '/uploads': 'http://127.0.0.1:8000',
      '/assets': 'http://127.0.0.1:8000'
    }
  }
})

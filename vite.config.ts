import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [
    {
      name: 'katex-modern-fonts',
      enforce: 'pre',
      transform(code, id) {
        if (id.replaceAll('\\', '/').endsWith('/katex/dist/katex.min.css')) {
          // All three supported WebViews support WOFF2. Avoid bundling font duplicates.
          return code.replace(/(format\(["']?woff2["']?\)),[^;}]+/g, '$1')
        }
      },
    },
  ],
  build: {
    target: ['es2021', 'safari15'],
    cssTarget: 'safari15',
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            { name: 'math', test: /node_modules[\\/]katex[\\/]/ },
            { name: 'syntax', test: /node_modules[\\/]@lezer[\\/]/ },
            { name: 'editor', test: /node_modules[\\/]@codemirror[\\/]/ },
          ],
        },
      },
    },
  },
})

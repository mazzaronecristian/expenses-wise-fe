const target = process.env.PROXY_TARGET?.replace(/\/+$/, '')

if (!target) {
  throw new Error('Imposta PROXY_TARGET su Vercel con l’URL pubblico del backend')
}

export const config = {
  framework: 'vite',
  rewrites: [
    { source: '/api/:path*', destination: `${target}/:path*` },
    { source: '/:path*', destination: '/index.html' },
  ],
}

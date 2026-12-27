import { loadEnv, type Plugin } from 'vite'

/** Serves api/interpret.ts during `npm run dev`, so developing doesn't need Vercel. */
export function devApi(): Plugin {
  return {
    name: 'dev-api',
    configureServer(server) {
      Object.assign(process.env, loadEnv('development', server.config.root, ''))
      server.middlewares.use('/api/interpret', async (req, res) => {
        const chunks: Buffer[] = []
        for await (const chunk of req) chunks.push(chunk as Buffer)
        const { POST } = (await server.ssrLoadModule('/api/interpret.ts')) as typeof import('./api/interpret.ts')
        const response =
          req.method === 'POST'
            ? await POST(
                new Request('http://localhost/api/interpret', {
                  method: 'POST',
                  headers: { authorization: req.headers.authorization ?? '' },
                  body: Buffer.concat(chunks),
                }),
              )
            : new Response(null, { status: 405 })
        res.writeHead(response.status, { 'content-type': 'application/json' }).end(await response.text())
      })
    },
  }
}

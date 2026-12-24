# Speech Engine client

Run `npm ci` in this directory and start the [API](../server/README.md). Run `npm run dev` and open [localhost:5173](http://localhost:5173). The local proxy forwards /api to 127.0.0.1 on port 5000.

Leave `VITE_API_BASE_URL` empty for the proxy. Values prefixed with VITE_ are public. Keep database, storage and ElevenLabs keys on the server.

Voice defaults are stored per account in this browser. The theme applies to the browser. Recordings and history are fetched through authenticated API routes.

Run `npm test` for page rendering tests, `npm run lint` for static checks and `npm run build` for the production bundle.

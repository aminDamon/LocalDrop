# LocalDrop

Send files between devices on the same network from the browser. Built with React, TypeScript, Vite and WebRTC (PeerJS), with a small Node signalling server.

## Run

```bash
git clone https://github.com/aminDamon/LocalDrop
cd LocalDrop
npm install
npm run server   # signalling server on port 9000 (HTTPS)
npm run dev      # web app, open to your network
```

Open the address Vite prints on both devices.

The server creates a self-signed certificate on first run (`server/cert.pem`, `server/key.pem`, both ignored by git), so each browser shows a certificate warning once. Accept it for the app and for port 9000. On Windows you may need to allow port 9000 through the firewall (`fix_firewall.ps1`, review it before running).

Intended for networks you trust.

## License

MIT

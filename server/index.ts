import express from "express";
import { ExpressPeerServer } from "peer";
import https from "https";
import cors from "cors";
import selfsigned from "selfsigned";
import fs from "fs";
import path from "path";
import { fileURLToPath } from 'url';
import os from "os";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const port = 9000;

// Helper to get local IP address
const getLocalIp = () => {
  const interfaces = os.networkInterfaces();
  const addresses: string[] = [];

  for (const name of Object.keys(interfaces)) {
    for (const iface of interfaces[name]!) {
      // Skip internal (i.e. 127.0.0.1) and non-ipv4 addresses
      if (iface.family === 'IPv4' && !iface.internal) {
        addresses.push(iface.address);
      }
    }
  }

  // Prioritize 192.168.x.x addresses (common for home networks)
  const preferred = addresses.find(ip => ip.startsWith('192.168.'));
  if (preferred) return preferred;

  // Next try 10.x.x.x or 172.16-31.x.x
  const secondary = addresses.find(ip => ip.startsWith('10.') || (ip.startsWith('172.') && parseInt(ip.split('.')[1]) >= 16 && parseInt(ip.split('.')[1]) <= 31));
  if (secondary) return secondary;

  return addresses[0] || 'localhost';
};

// Generate or load self-signed certificate
const certPath = path.join(__dirname, 'cert.pem');
const keyPath = path.join(__dirname, 'key.pem');

let pems;
if (fs.existsSync(certPath) && fs.existsSync(keyPath)) {
  pems = {
    cert: fs.readFileSync(certPath, 'utf8'),
    private: fs.readFileSync(keyPath, 'utf8')
  };
} else {
  const localIp = getLocalIp();
  const attrs = [{ name: 'commonName', value: localIp }];
  pems = await selfsigned.generate(attrs, { 
      algorithm: 'sha256',
      days: 30,
      extensions: [{
          name: 'subjectAltName',
          altNames: [
              { type: 2, value: 'localhost' },
              { type: 2, value: localIp },
              { type: 7, value: localIp } // IP Address
          ]
      }]
  });
   fs.writeFileSync(certPath, pems.cert);
  fs.writeFileSync(keyPath, pems.private);
}

const server = https.createServer({
  key: pems.private,
  cert: pems.cert
}, app);

app.use(cors());

const peerServer = ExpressPeerServer(server, {
  path: "/",
  allow_discovery: true,
  // @ts-ignore
  debug: true
});

peerServer.on('connection', (client) => {
  console.log(`Client connected: ${client.getId()}`);
});

peerServer.on('disconnect', (client) => {
  console.log(`Client disconnected: ${client.getId()}`);
});

peerServer.on('error', (err) => {
  console.error('PeerServer Error:', err);
});

app.get('/local-ip', (req, res) => {
  res.json({ ip: getLocalIp() });
});

app.use("/peerjs", peerServer);

server.listen(port, () => {
  console.log(`PeerJS Server running on port ${port} (HTTPS)`);
  console.log(`NOTE: You must accept the self-signed certificate at https://localhost:${port}/peerjs/peerjs/id if connection fails.`);
});

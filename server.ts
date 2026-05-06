/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
*/

import express from 'express';
import { createServer as createViteServer } from 'vite';
import { Server } from 'socket.io';
import { createServer } from 'http';
import { v4 as uuidv4 } from 'uuid';
import WebSocket from 'ws';
import {
  NetworkState,
  NetworkNode,
  NetworkEdge,
  DataPacket,
} from './src/shared/types.ts';

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: '*',
  },
});

const PORT = 3000;

const state: NetworkState = {
  nodes: {},
  edges: {},
  packets: {},
  epoch: 1,
  time: Date.now(),
};

// Generate an initial static mesh of nodes
const NUM_VALIDATORS = 5;
const NUM_ORACLES = 8;
const RADIUS = 40;

const validators: string[] = [];
const oracles: string[] = [];

for (let i = 0; i < NUM_VALIDATORS; i++) {
  const id = `val-${i}`;
  const angle = (i / NUM_VALIDATORS) * Math.PI * 2;
  const r = RADIUS * 0.4; // Inner ring
  state.nodes[id] = {
    id,
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    z: (Math.random() - 0.5) * 10,
    type: 'validator',
    status: 'active',
    label: `Validator ${i + 1}`,
  };
  validators.push(id);
}

for (let i = 0; i < NUM_ORACLES; i++) {
  const id = `oracle-${i}`;
  const angle = (i / NUM_ORACLES) * Math.PI * 2;
  const r = RADIUS * 0.9; // Outer ring
  state.nodes[id] = {
    id,
    x: Math.cos(angle) * r,
    y: Math.sin(angle) * r,
    z: (Math.random() - 0.5) * 10,
    type: 'oracle',
    status: 'active',
    label: `Oracle ${i + 1}`,
  };
  oracles.push(id);
}

// Interconnect nodes
validators.forEach((v1, i) => {
  // Connect validators to each other
  validators.forEach((v2, j) => {
    if (i < j) {
      const edgeId = `edge-${v1}-${v2}`;
      state.edges[edgeId] = {
        id: edgeId,
        sourceId: v1,
        targetId: v2,
        active: true,
      };
    }
  });

  // Connect oracles to some validators
  oracles.forEach((o, k) => {
    // Arbitrary pattern: each oracle connects to 2 closest validators visually/logically
    if (k % NUM_VALIDATORS === i || (k + 1) % NUM_VALIDATORS === i) {
      const edgeId = `edge-${o}-${v1}`;
      state.edges[edgeId] = {
        id: edgeId,
        sourceId: o,
        targetId: v1,
        active: true,
      };
    }
  });
});

io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);
  socket.emit('init', state);

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Simulation parameters
const TICK_RATE = 30; // 30 ticks per second
let lastEpochTime = Date.now();
const EPOCH_DURATION = 15000; // 15 seconds per epoch

let flareWs: WebSocket | null = null;
let currentBlockNum = 0;
let currentBlockHash = '';

function connectFlareRPC() {
  flareWs = new WebSocket('wss://flare-api.flare.network/ext/C/ws');
  
  flareWs.on('open', () => {
    console.log('Connected to Flare Network WSS');
    flareWs?.send(JSON.stringify({
      id: 1,
      method: 'eth_subscribe',
      params: ['newHeads']
    }));
  });

  flareWs.on('message', (data) => {
    try {
      const msg = JSON.parse(data.toString());
      if (msg.method === 'eth_subscription' && msg.params && msg.params.result) {
        const block = msg.params.result;
        currentBlockNum = parseInt(block.number, 16);
        currentBlockHash = block.hash;
        
        state.realTimeData = {
          blockNumber: currentBlockNum,
          blockHash: currentBlockHash
        };

        // Trigger block validation packets
        const vId = validators[Math.floor(Math.random() * validators.length)];
        validators.forEach(v2 => {
            if(vId !== v2) {
              const packetId = uuidv4();
              state.packets[packetId] = {
                id: packetId,
                sourceId: vId,
                targetId: v2,
                type: 'block_validation',
                progress: 0,
                speed: 0.1, // Faster block validation propagation
              };
            }
        });
      }
    } catch (err) {
      console.error('Error parsing WS message', err);
    }
  });

  flareWs.on('close', () => {
    console.log('Flare Network WSS connection closed, reconnecting in 5s...');
    setTimeout(connectFlareRPC, 5000);
  });

  flareWs.on('error', (err) => {
    console.error('Flare Network WSS Error:', err);
    flareWs?.close();
  });
}

connectFlareRPC();

setInterval(() => {
  const now = Date.now();
  
  // Advance epoch
  if (now - lastEpochTime > EPOCH_DURATION) {
    state.epoch++;
    lastEpochTime = now;
    
    // Kick off consensus bursts
    validators.forEach(v1 => {
      validators.forEach(v2 => {
        if (v1 !== v2 && Math.random() > 0.3) {
          const packetId = uuidv4();
          state.packets[packetId] = {
            id: packetId,
            sourceId: v1,
            targetId: v2,
            type: 'consensus',
            progress: 0,
            speed: 0.05 + Math.random() * 0.02,
          };
        }
      });
    });
  }

  // Random Oracle price submissions
  if (Math.random() < 0.2) {
    const oracleId = oracles[Math.floor(Math.random() * oracles.length)];
    // Send to connected validators
    Object.values(state.edges).forEach(edge => {
      if (edge.sourceId === oracleId) {
        const packetId = uuidv4();
        state.packets[packetId] = {
          id: packetId,
          sourceId: oracleId,
          targetId: edge.targetId,
          type: 'price_submission',
          progress: 0,
          speed: 0.02 + Math.random() * 0.01,
        };
      }
    });
  }

  // Heartbeats
  if (Math.random() < 0.1) {
    const vId = validators[Math.floor(Math.random() * validators.length)];
    validators.forEach(v2 => {
        if(vId !== v2) {
          const packetId = uuidv4();
          state.packets[packetId] = {
            id: packetId,
            sourceId: vId,
            targetId: v2,
            type: 'heartbeat',
            progress: 0,
            speed: 0.08,
          };
        }
    });
  }

  // Update packets
  for (const pId in state.packets) {
    state.packets[pId].progress += state.packets[pId].speed;
    if (state.packets[pId].progress >= 1) {
      delete state.packets[pId]; // packet arrived
      // could trigger some visual flash on node
    }
  }

  state.time = now;
  io.emit('state', state);

}, 1000 / TICK_RATE);

async function startServer() {
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    // In production, serve the built dist directory
    const path = require('path');
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();

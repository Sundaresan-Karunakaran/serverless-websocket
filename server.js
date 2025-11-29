// Traditional WebSocket Server for EC2
const WebSocket = require('ws');
const http = require('http');
const fs = require('fs');
const path = require('path');

const PORT = process.env.PORT || 3000;

const server = http.createServer((req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    fs.readFile(path.join(__dirname, 'public', 'index.html'), (err, data) => {
      if (err) {
        res.writeHead(500);
        res.end('Error loading page');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(data);
    });
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

const wss = new WebSocket.Server({ server });

const clients = new Set();

function broadcast(data) {
  const message = JSON.stringify(data);
  clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

wss.on('connection', (ws) => {
  console.log('New client connected');
  clients.add(ws);

  broadcast({
    type: 'user_count',
    count: clients.size,
    timestamp: Date.now()
  });

  ws.on('message', (data) => {
    try {
      const message = JSON.parse(data);
      
      message.serverTimestamp = Date.now();
      
      broadcast({
        type: 'chat_message',
        ...message,
        timestamp: Date.now()
      });
      
      console.log('Message broadcasted:', message.text);
    } catch (err) {
      console.error('Error processing message:', err);
    }
  });

  // Handle disconnection
  ws.on('close', () => {
    console.log('Client disconnected');
    clients.delete(ws);
    
    // Notify all clients about updated user count
    broadcast({
      type: 'user_count',
      count: clients.size,
      timestamp: Date.now()
    });
  });

  // Handle errors
  ws.on('error', (err) => {
    console.error('WebSocket error:', err);
    clients.delete(ws);
  });
});

// Start server
server.listen(PORT, () => {
  console.log(`WebSocket server running on port ${PORT}`);
  console.log(`Open http://localhost:${PORT} in your browser`);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  server.close(() => {
    console.log('HTTP server closed');
  });
});
const WebSocket = require('ws');

// --- Read CLI Arguments ---
const args = require('minimist')(process.argv.slice(2));
// Usage: node test-load.js --connections 100 --messages 10
const NUM_CLIENTS = args.connections || 50;
const MESSAGES_PER_CLIENT = args.messages || 10;
// --------------------------

async function testLoad(wsUrl) {
  const latencies = [];
  const clients = [];

  console.log(`Starting load test with ${NUM_CLIENTS} clients...`);

  // Connect clients
  for (let i = 0; i < NUM_CLIENTS; i++) {
    const ws = new WebSocket(wsUrl);
    clients.push(ws);
    
    await new Promise(resolve => ws.on('open', resolve));
  }

  console.log(`${NUM_CLIENTS} clients connected`);

  // Send messages and measure latency
  for (const ws of clients) {
    for (let i = 0; i < MESSAGES_PER_CLIENT; i++) {
      const start = Date.now();
      
      ws.send(JSON.stringify({
        username: 'test',
        text: `Message ${i}`,
        clientTimestamp: start
      }));

      await new Promise(resolve => {
        ws.once('message', () => {
          const latency = Date.now() - start;
          latencies.push(latency);
          resolve();
        });
      });
    }
  }

  // Calculate statistics
  const avg = latencies.reduce((a, b) => a + b) / latencies.length;
  const min = Math.min(...latencies);
  const max = Math.max(...latencies);

  console.log(`Average latency: ${avg.toFixed(2)}ms`);
  console.log(`Min latency: ${min}ms`);
  console.log(`Max latency: ${max}ms`);

  // Cleanup
  clients.forEach(ws => ws.close());
}

// Usage
testLoad('ws://localhost:3000');

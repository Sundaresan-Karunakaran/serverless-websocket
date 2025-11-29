# WebSocket Chat Benchmark

Minimal chat application for comparing WebSocket implementations across serverless platforms.

## Features

- ✅ Real-time message broadcasting to all connected clients
- ✅ User connection/disconnection tracking
- ✅ Online user count display
- ✅ Latency measurement (round-trip time)
- ✅ Clean, minimal UI
- ✅ Timestamp for all messages

## Project Structure

```
.
├── server.js           # Traditional WebSocket server (EC2)
├── public/
│   └── index.html      # Client interface (works with all versions)
├── aws-lambda/         # AWS Lambda + API Gateway version
├── vercel/             # Vercel + Pusher version
├── netlify/            # Netlify + Ably version
└── package.json
```

---

## Version 1: Traditional WebSocket (EC2 t3.micro)

### Local Testing

```bash
# Install dependencies
npm install

# Create public directory and add index.html
mkdir public
# Copy index.html to public/

# Run server
npm start

# Open browser
open http://localhost:3000
```

### EC2 Deployment

```bash
# 1. Launch EC2 t3.micro instance
# Amazon Linux 2 or Ubuntu 20.04
# Security group: Allow inbound on port 3000

# 2. SSH into instance
ssh -i your-key.pem ec2-user@your-instance-ip

# 3. Install Node.js
curl -fsSL https://rpm.nodesource.com/setup_18.x | sudo bash -
sudo yum install -y nodejs

# 4. Clone/upload your code
# Upload via scp or git clone

# 5. Install dependencies
npm install

# 6. Run with PM2 (keeps running)
sudo npm install -g pm2
pm2 start server.js --name websocket-chat
pm2 save
pm2 startup

# 7. Access via
# http://your-ec2-ip:3000
```

**Cost:** $7.488/month (t3.micro on-demand pricing)

---

## Version 2: AWS Lambda + API Gateway + DynamoDB

### Architecture
- API Gateway WebSocket API (connection manager)
- 3 Lambda functions: $connect, $disconnect, $default
- DynamoDB table for connection IDs

### Setup

```bash
cd aws-lambda

# Install dependencies
npm install

# Deploy using AWS CLI or Serverless Framework
# Coming soon: detailed AWS deployment guide
```

### Lambda Functions Needed

**$connect handler:**
- Store connectionId in DynamoDB
- Broadcast user count update

**$default handler (messages):**
- Get all connection IDs from DynamoDB
- Broadcast message to all connections using API Gateway Management API

**$disconnect handler:**
- Remove connectionId from DynamoDB
- Broadcast user count update

**Cost:** 
- API Gateway: $0.25/million connection-minutes + $1/million messages
- Lambda: $0.20/million requests
- DynamoDB: ~$0.25/month (low traffic)

---

## Version 3: Vercel + Pusher Channels

### Architecture
- Vercel Functions for authentication and publishing
- Pusher Channels for WebSocket connections

### Setup

```bash
cd vercel

# Install Vercel CLI
npm install -g vercel

# Install dependencies
npm install pusher

# Add environment variables
# PUSHER_APP_ID, PUSHER_KEY, PUSHER_SECRET, PUSHER_CLUSTER

# Deploy
vercel --prod
```

### Vercel Functions Needed

**api/publish.js:**
```javascript
const Pusher = require('pusher');

const pusher = new Pusher({
  appId: process.env.PUSHER_APP_ID,
  key: process.env.PUSHER_KEY,
  secret: process.env.PUSHER_SECRET,
  cluster: process.env.PUSHER_CLUSTER,
  useTLS: true
});

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const { username, text } = req.body;

  await pusher.trigger('chat', 'message', {
    username,
    text,
    timestamp: Date.now()
  });

  res.status(200).json({ success: true });
}
```

**Client changes:**
- Connect to Pusher WebSocket directly
- Send messages via HTTP POST to /api/publish

**Cost:**
- Vercel: Free tier (100GB bandwidth, 100 million edge requests)
- Pusher: Free tier (100 concurrent connections, 200k messages/day)
- Paid: $49/month for 500 connections

---

## Version 4: Netlify + Ably

### Architecture
- Netlify Functions for token generation
- Ably for WebSocket connections and message routing

### Setup

```bash
cd netlify

# Install Netlify CLI
npm install -g netlify-cli

# Install dependencies
npm install ably

# Add environment variables
# ABLY_API_KEY

# Deploy
netlify deploy --prod
```

### Netlify Functions Needed

**functions/auth.js:**
```javascript
const Ably = require('ably/promises');

exports.handler = async function(event, context) {
  const client = new Ably.Rest(process.env.ABLY_API_KEY);
  
  const tokenRequest = await client.auth.createTokenRequest({
    clientId: 'anonymous'
  });

  return {
    statusCode: 200,
    body: JSON.stringify(tokenRequest)
  };
};
```

**Client changes:**
- Request token from /api/auth
- Connect to Ably WebSocket with token
- Publish/subscribe to 'chat' channel

**Cost:**
- Netlify: Free tier (100GB bandwidth, 125k function invocations)
- Ably: Free tier (3 million messages/month, 200 concurrent connections)
- Paid: $29/month for 100 concurrent connections

---

## Testing & Benchmarking

### Load Testing Script

```javascript
// test-load.js
const WebSocket = require('ws');

const NUM_CLIENTS = 50;
const MESSAGES_PER_CLIENT = 10;

async function testLoad(wsUrl) {
  const latencies = [];
  const clients = [];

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
testLoad('ws://your-server-url');
```

### Metrics to Collect

1. **Latency:** Round-trip message time
2. **Connection time:** Time to establish WebSocket
3. **Throughput:** Messages per second
4. **Cold start:** First message vs subsequent (Lambda/Vercel/Netlify)
5. **Cost:** Calculate based on usage scenarios

---

## Research Notes

### Message Flow Comparison

**EC2 (Traditional):**
```
Client → WebSocket → Server → All Clients
(Direct, single hop)
```

**AWS Lambda:**
```
Client → API Gateway → Lambda → API Gateway Management API → Clients
(Multiple hops, state in DynamoDB)
```

**Vercel + Pusher:**
```
Client → HTTP → Vercel Function → Pusher API → Pusher → Clients
(External service, separate WebSocket connection)
```

**Netlify + Ably:**
```
Client → Ably (direct WebSocket)
(Token from Netlify Function, then direct to Ably)
```

### Expected Findings

- EC2: Lowest latency, flat cost
- AWS Lambda: Medium latency, complex setup, usage-based cost
- Vercel/Netlify: Higher latency (external service), simple setup, subscription cost

---

## License

MIT - Use for research and education

---

## Citation

If you use this in your research, please cite:
```
Karunakaran, S. (2024). "Serverless WebSockets": A Misnomer? 
Evaluating Real-Time Communication Workarounds on Modern Cloud Platforms.
```

# serverless-websocket

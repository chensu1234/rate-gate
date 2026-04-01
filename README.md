# 🔐 Rate Gate

**A powerful and elegant token bucket & leaky bucket rate limiter for Node.js**

[![npm version](https://img.shields.io/npm/v/rate-gate.svg)](https://www.npmjs.com/package/rate-gate)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/badge/node-%3E%3D14.0.0-brightgreen)](https://nodejs.org/)

> A smooth, production-ready rate limiting solution with beautiful CLI interface,
> multiple algorithms, and Redis support for distributed systems.

## ✨ Features

- **🔄 Two Classic Algorithms** — Token Bucket for burst handling, Leaky Bucket for strict rate limiting
- **⚡ Blazing Fast** — In-memory rate limiting with O(1) complexity
- **🌐 Distributed Ready** — Redis backend for multi-process/multi-server deployments
- **🎨 Beautiful CLI** — Interactive monitoring with real-time statistics
- **📊 Rich Metrics** — Track allowed/rejected requests, token utilization, throughput
- **🎯 Key-based Limiting** — Per-user, per-IP, per-endpoint rate limits from a single instance
- **🔧 Highly Configurable** — Tune capacity, refill rates, and algorithms per use case
- **📦 Library & CLI** — Use as a Node.js module or standalone command-line tool
- **🧪 Battle Tested** — Used in production environments

## 🏃 Quick Start

### Installation

```bash
# As a CLI tool (global)
npm install -g rate-gate

# As a library (project dependency)
npm install rate-gate
```

### CLI Usage

```bash
# Check if a request is allowed
rate-gate check api:users

# Consume tokens from a limiter
rate-gate consume api:users -n 5

# Monitor in real-time
rate-gate monitor api:main --auto

# Run a burst test
rate-gate burst api:users 1000

# Show status of all limiters
rate-gate status
```

### Library Usage

```javascript
const { TokenBucket } = require('rate-gate');

// Create a limiter: 100 tokens max, refill 10 per second
const limiter = new TokenBucket({
  capacity: 100,
  refillRate: 10
});

// Try to allow a request
if (limiter.tryConsume()) {
  // ✅ Allow the request
} else {
  // ❌ Rate limited - try again later
}
```

## ⚙️ Configuration

### Token Bucket Options

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `capacity` | number | 100 | Maximum tokens in bucket (burst size) |
| `refillRate` | number | 10 | Tokens added per second |
| `initialTokens` | number | capacity | Starting token count |

### Leaky Bucket Options

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `capacity` | number | 100 | Maximum queue size |
| `leakRate` | number | 10 | Requests processed per second |

### Configuration File

Create `config/default.json`:

```json
{
  "rateLimiters": {
    "api:primary": {
      "type": "token-bucket",
      "capacity": 1000,
      "refillRate": 100
    },
    "user:free": {
      "type": "token-bucket",
      "capacity": 10,
      "refillRate": 1
    }
  }
}
```

## 📋 Command Reference

### `rate-gate check <key>`

Perform a single rate limit check.

| Option | Alias | Description | Default |
|--------|-------|-------------|---------|
| `--capacity` | `-c` | Bucket capacity | 100 |
| `--rate` | `-r` | Refill rate (ops/sec) | 10 |
| `--type` | `-t` | Algorithm: `token-bucket` or `leaky-bucket` | token-bucket |
| `--force` | `-f` | Ignore rate limit (for testing) | false |

**Example:**
```bash
rate-gate check api:users -c 50 -r 5
```

### `rate-gate consume <key>`

Consume N tokens from a rate limiter.

| Option | Alias | Description | Default |
|--------|-------|-------------|---------|
| `--tokens` | `-n` | Number of tokens to consume | 1 |
| `--capacity` | `-c` | Bucket capacity | 100 |
| `--rate` | `-r` | Refill rate | 10 |

**Example:**
```bash
rate-gate consume api:users -n 5
```

### `rate-gate monitor [key]`

Interactive real-time monitoring mode.

| Option | Alias | Description | Default |
|--------|-------|-------------|---------|
| `--capacity` | `-c` | Bucket capacity | 100 |
| `--rate` | `-r` | Refill rate | 10 |
| `--duration` | `-d` | Monitor duration (seconds) | 60 |
| `--auto` | `-a` | Auto-generate demo traffic | false |

**Example:**
```bash
rate-gate monitor api:main --auto
```

### `rate-gate burst <key> <count>`

Stress test with burst traffic.

| Option | Alias | Description | Default |
|--------|-------|-------------|---------|
| `--capacity` | `-c` | Bucket capacity | 100 |
| `--rate` | `-r` | Refill rate | 10 |

**Example:**
```bash
rate-gate burst api:users 1000
```

### `rate-gate status`

Display status of all configured rate limiters.

| Option | Alias | Description | Default |
|--------|-------|-------------|---------|
| `--key` | `-k` | Specific key to check | all |
| `--capacity` | `-c` | Default capacity | 100 |
| `--rate` | `-r` | Default refill rate | 10 |

**Example:**
```bash
rate-gate status -k api:primary
```

## 📁 Project Structure

```
rate-gate/
├── bin/
│   └── rate-gate.js          # CLI entry point
├── config/
│   └── default.json         # Default configuration
├── log/                     # Log files (created at runtime)
├── src/
│   └── index.js             # Core library (TokenBucket, LeakyBucket, etc.)
├── test/
│   └── test.js              # Unit tests
├── README.md                 # This file
├── CHANGELOG.md             # Version history
├── LICENSE                  # MIT License
└── package.json             # Package manifest
```

## 🎓 How It Works

### Token Bucket Algorithm

The token bucket algorithm is ideal for APIs that want to allow **occasional bursts** while maintaining an average rate.

```
┌─────────────────────────────────────┐
│          Token Bucket                │
│                                      │
│   ┌─────┐    Refill: +10/sec        │
│   │ ▓▓▓ │ ──────────────────→ [✓]  │
│   │ ▓▓▓ │        Tokens            │
│   │ ▓▓▓ │                         │
│   │ ▓▓▓ │  Capacity: 100           │
│   └─────┘                         │
│                                      │
│   Each request consumes 1 token     │
└─────────────────────────────────────┘
```

**Use cases:**
- API rate limiting with burst allowance
- User-facing endpoints with "fair use" policies
- Any scenario where brief traffic spikes are acceptable

### Leaky Bucket Algorithm

The leaky bucket enforces a **strict, constant rate** by processing requests at fixed intervals.

```
┌─────────────────────────────────────┐
│          Leaky Bucket               │
│                                      │
│   Incoming        ┌─────────┐        │
│   Requests ──→    │ Queue   │──→ Out │
│                   │ Max: 50 │  5/sec │
│                   └─────────┘        │
│                                      │
│   Queue full = request rejected      │
└─────────────────────────────────────┘
```

**Use cases:**
- Strict rate enforcement
- Traffic shaping for payment gateways
- Preventing sudden traffic spikes

### Distributed Rate Limiting with Redis

For multi-process or multi-server deployments, use the Redis-backed limiter:

```javascript
const { RedisTokenBucket } = require('rate-gate');

const limiter = await RedisTokenBucket.create({
  redis: { host: 'localhost', port: 6379 },
  key: 'rate-limit:api',
  capacity: 1000,
  refillRate: 100
});

// Use same as in-memory version
if (await limiter.tryConsume()) {
  // Allowed
}
```

## 🔧 API Reference

### TokenBucket

```javascript
const limiter = new TokenBucket({
  capacity: 100,        // Max tokens
  refillRate: 10,       // Tokens per second
  initialTokens: 100    // Starting tokens (optional)
});

// Attempt to consume tokens
limiter.tryConsume(1);  // Returns: true/false

// Get current status
limiter.getStatus();
// Returns: { availableTokens, capacity, refillRate, allowed, rejected }

// Reset the bucket
limiter.reset();
```

### LeakyBucket

```javascript
const limiter = new LeakyBucket({
  capacity: 50,         // Max queue size
  leakRate: 5           // Processed per second
});

limiter.tryConsume();    // Returns: true/false
limiter.getStatus();
// Returns: { queueDepth, capacity, leakRate, allowed, rejected }
limiter.reset();
```

### RateGateManager

```javascript
const manager = new RateGateManager({
  type: 'token-bucket',           // or 'leaky-bucket'
  defaultCapacity: 100,
  defaultRefillRate: 10
});

// Get or create limiter for a key
const limiter = manager.getLimiter('user:123', {
  capacity: 50,                   // Override defaults
  refillRate: 5
});

limiter.tryConsume();

// Get all limiter statuses
manager.getAllStatus();

// Reset a specific limiter
manager.resetLimiter('user:123');

// Clear all limiters
manager.clear();
```

## 📝 CHANGELOG

### [1.0.0] - 2026-04-01

#### Added
- Initial release
- TokenBucket rate limiter algorithm
- LeakyBucket rate limiter algorithm
- RateGateManager for multi-key management
- RedisTokenBucket for distributed rate limiting
- Full CLI with check, consume, monitor, status, and burst commands
- Comprehensive unit tests
- Configuration file support

## 📄 License

MIT License - see [LICENSE](LICENSE) file for details.

---

Made with ❤️ for the Node.js community

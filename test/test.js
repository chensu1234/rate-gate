/**
 * rate-gate Test Suite
 * 
 * Basic unit tests for the rate limiter algorithms.
 * Run with: node test/test.js
 */

'use strict';

const { TokenBucket, LeakyBucket, RateGateManager } = require('../src/index');

// Test counters
let passed = 0;
let failed = 0;

/**
 * Simple assertion helper
 */
function assert(condition, message) {
  if (condition) {
    passed++;
    console.log(chalk.green('✓'), message);
  } else {
    failed++;
    console.log(chalk.red('✗'), message);
  }
}

// Chalk for colored output
const chalk = require('chalk');

// ============================================================
// TokenBucket Tests
// ============================================================

console.log(chalk.cyan('\n📦 TokenBucket Tests\n'));

const tb = new TokenBucket({ capacity: 10, refillRate: 10 });

// Test initial capacity
assert(
  tb.getAvailableTokens() === 10,
  'Initial capacity should be 10'
);

// Test consume
const consumed = tb.tryConsume(1);
assert(
  consumed === true,
  'Should successfully consume 1 token'
);

assert(
  tb.getAvailableTokens() === 9,
  'Should have 9 tokens after consuming 1'
);

// Test multiple consumes
let successCount = 0;
for (let i = 0; i < 10; i++) {
  if (tb.tryConsume(1)) successCount++;
}
assert(
  successCount === 9,
  'Should consume remaining 9 tokens'
);

// Test exhaustion
const exhausted = tb.tryConsume(1);
assert(
  exhausted === false,
  'Should reject when bucket is empty'
);

// Test refill (wait a bit)
setTimeout(() => {
  const refilled = tb.getAvailableTokens();
  assert(
    refilled > 0,
    `Should refill tokens over time (got ${refilled})`
  );
  
  // Test reset
  tb.reset();
  assert(
    tb.getAvailableTokens() === 10,
    'Reset should restore full capacity'
  );
  
  runLeakyBucketTests();
}, 200);

// ============================================================
// LeakyBucket Tests
// ============================================================

function runLeakyBucketTests() {
  console.log(chalk.cyan('\n💧 LeakyBucket Tests\n'));
  
  const lb = new LeakyBucket({ capacity: 5, leakRate: 10 });
  
  // Fill the bucket
  for (let i = 0; i < 5; i++) {
    const result = lb.tryConsume();
    assert(result === true, `Request ${i + 1} should be allowed`);
  }
  
  // Bucket should be full now
  const fullResult = lb.tryConsume();
  assert(
    fullResult === false,
    'Should reject when bucket is full'
  );
  
  // Wait for leak
  setTimeout(() => {
    const leaked = lb.getQueueDepth();
    assert(
      leaked < 5,
      `Should leak requests over time (depth: ${leaked})`
    );
    
    runManagerTests();
  }, 300);
}

// ============================================================
// RateGateManager Tests
// ============================================================

function runManagerTests() {
  console.log(chalk.cyan('\n🔑 RateGateManager Tests\n'));
  
  const manager = new RateGateManager({
    type: 'token-bucket',
    defaultCapacity: 100,
    defaultRefillRate: 10
  });
  
  // Test getting limiter for a key
  const limiter1 = manager.getLimiter('user:alice');
  const limiter2 = manager.getLimiter('user:alice');
  
  assert(
    limiter1 === limiter2,
    'Same key should return same limiter'
  );
  
  // Test different keys
  const limiter3 = manager.getLimiter('user:bob');
  assert(
    limiter1 !== limiter3,
    'Different keys should return different limiters'
  );
  
  // Test custom options per key
  const customLimiter = manager.getLimiter('user:vip', {
    capacity: 1000,
    refillRate: 100
  });
  
  const status = customLimiter.getStatus();
  assert(
    status.capacity === 1000,
    'Custom capacity should be applied'
  );
  
  assert(
    status.refillRate === 100,
    'Custom refillRate should be applied'
  );
  
  // Test getAllStatus
  manager.getLimiter('api:main').tryConsume(5);
  const allStatus = manager.getAllStatus();
  
  assert(
    Object.keys(allStatus).length >= 3,
    `Should have at least 3 limiters tracked (got ${Object.keys(allStatus).length})`
  );
  
  // Print summary
  setTimeout(printSummary, 100);
}

// ============================================================
// Summary
// ============================================================

function printSummary() {
  console.log(chalk.cyan('\n━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(chalk.white('  Test Summary'));
  console.log(chalk.cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(chalk.green(`  Passed: ${passed}`));
  console.log(chalk.red(`  Failed: ${failed}`));
  console.log(chalk.cyan('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
  
  process.exit(failed > 0 ? 1 : 0);
}

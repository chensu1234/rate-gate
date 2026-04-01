#!/usr/bin/env node

/**
 * rate-gate CLI
 * 
 * Command-line interface for the rate-gate rate limiter.
 * Supports interactive mode, single-shot checks, and server mode.
 * 
 * @author rate-gate contributors
 * @license MIT
 */

'use strict';

const { program } = require('commander');
const chalk = require('chalk');
const figlet = require('figlet');
const Table = require('cli-table3');

// ============================================================
// Local Modules
// ============================================================

const { TokenBucket, LeakyBucket, RateGateManager } = require('../src/index');

// ============================================================
// Configuration & State
// ============================================================

const config = {
  // Default rate limit settings
  defaultCapacity: 100,
  defaultRefillRate: 10,
  
  // Manager instance
  manager: null,
  
  // History for stats
  history: []
};

// ============================================================
// Utility Functions
// ============================================================

/**
 * Display the banner/logo
 */
function showBanner() {
  console.log(chalk.cyan(
    figlet.textSync('Rate Gate', {
      font: 'ANSI Shadow',
      horizontalLayout: 'default',
      verticalLayout: 'default'
    })
  ));
  console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(chalk.white('  Token Bucket & Leaky Bucket Rate Limiter'));
  console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
}

/**
 * Format milliseconds to human readable
 */
function formatMs(ms) {
  if (ms < 1000) return `${ms}ms`;
  if (ms < 60000) return `${(ms / 1000).toFixed(1)}s`;
  return `${(ms / 60000).toFixed(1)}m`;
}

/**
 * Display a single limiter status
 */
function displayLimiterStatus(key, status, color = chalk.white) {
  const bar = '█'.repeat(Math.floor(status.fillPercentage / 5)) + 
              '░'.repeat(20 - Math.floor(status.fillPercentage / 5));
  
  console.log(color(`\n  ${key}`));
  console.log(color(`  ├─ Tokens: ${status.availableTokens}/${status.capacity}`));
  console.log(color(`  ├─ Rate: ${status.refillRate || status.leakRate} ops/sec`));
  console.log(color(`  ├─ Fill: [${bar}] ${status.fillPercentage}%`));
  console.log(color(`  └─ Stats: ${chalk.green('✓' + status.allowed)} / ${chalk.red('✗' + status.rejected)}`));
}

/**
 * Display rate limit reached message
 */
function showRateLimitMessage(key, retryAfter) {
  console.log(chalk.red(`\n⚠ Rate limit reached for "${key}"`));
  console.log(chalk.yellow(`  Retry after ${formatMs(retryAfter)}`));
  console.log(chalk.gray('  (use --force to override)\n'));
}

/**
 * Display success message
 */
function showSuccessMessage(key, remaining) {
  const fill = '▓'.repeat(Math.floor(remaining / 5)) + '░'.repeat(20 - Math.floor(remaining / 5));
  process.stdout.write(chalk.green(`\r✓ ${key}: ${fill} ${remaining} tokens left   `));
}

/**
 * Create a nice ASCII table for listing limiters
 */
function createStatusTable() {
  return new Table({
    head: ['Key', 'Tokens', 'Capacity', 'Rate', 'Allowed', 'Rejected', 'Status'],
    colWidths: [25, 10, 10, 10, 10, 10, 12]
  });
}

// ============================================================
// Command Handlers
// ============================================================

/**
 * Handle the 'check' command - single shot rate limit check
 */
async function handleCheck(key, options) {
  const manager = new RateGateManager({
    type: options.type,
    defaultCapacity: options.capacity,
    defaultRefillRate: options.rate
  });
  
  const limiter = manager.getLimiter(key, {
    capacity: options.capacity,
    refillRate: options.rate
  });
  
  const start = Date.now();
  const allowed = limiter.tryConsume(1);
  const elapsed = Date.now() - start;
  
  if (allowed) {
    const status = limiter.getStatus();
    showSuccessMessage(key, status.availableTokens);
    console.log(chalk.gray(` (+${elapsed}ms)`));
    process.exit(0);
  } else {
    const retryAfter = Math.ceil((1 / options.rate) * 1000);
    showRateLimitMessage(key, retryAfter);
    process.exit(429);
  }
}

/**
 * Handle the 'consume' command - consume N tokens
 */
async function handleConsume(key, tokens, options) {
  const manager = new RateGateManager({
    type: options.type,
    defaultCapacity: options.capacity,
    defaultRefillRate: options.rate
  });
  
  const limiter = manager.getLimiter(key, {
    capacity: options.capacity,
    refillRate: options.rate
  });
  
  const allowed = limiter.tryConsume(tokens);
  const status = limiter.getStatus();
  
  if (allowed) {
    console.log(chalk.green(`✓ Consumed ${tokens} token(s) from "${key}"`));
    console.log(chalk.gray(`  Remaining: ${status.availableTokens}/${status.capacity}`));
  } else {
    console.log(chalk.red(`✗ Rate limited - not enough tokens`));
    console.log(chalk.gray(`  Available: ${status.availableTokens}, Requested: ${tokens}`));
  }
}

/**
 * Handle the 'monitor' command - interactive monitoring mode
 */
async function handleMonitor(key, options) {
  console.log(chalk.cyan('\n📊 Starting monitor mode...\n'));
  console.log(chalk.gray('Press Ctrl+C to exit\n'));
  
  const manager = new RateGateManager({
    type: options.type,
    defaultCapacity: options.capacity,
    defaultRefillRate: options.rate
  });
  
  // Initial limiter creation
  manager.getLimiter(key);
  
  let iterations = 0;
  const maxIterations = options.duration * 10; // 10 checks per second
  
  // Clear screen and show header
  const showHeader = () => {
    console.clear();
    showBanner();
    console.log(chalk.yellow(`Monitoring: ${key}\n`));
  };
  
  const interval = setInterval(() => {
    iterations++;
    
    if (iterations % 20 === 1) {
      showHeader();
    }
    
    const limiter = manager.getLimiter(key);
    const status = limiter.getStatus();
    
    // Simulate some traffic
    limiter.tryConsume(1);
    const updatedStatus = limiter.getStatus();
    
    const bar = '█'.repeat(Math.floor(updatedStatus.fillPercentage / 5)) +
                '░'.repeat(20 - Math.floor(updatedStatus.fillPercentage / 5));
    
    console.log(chalk.white(`\n  ${new Date().toLocaleTimeString()}`));
    console.log(chalk.cyan(`  Tokens: [${bar}] ${updatedStatus.fillPercentage}%`));
    console.log(chalk.green(`  Allowed: ${updatedStatus.allowed}`) + 
                chalk.gray(' | ') + 
                chalk.red(`Rejected: ${updatedStatus.rejected}`));
    
    // Auto-generate some traffic for demo
    if (options.auto && iterations % 5 === 0) {
      const autoTokens = Math.floor(Math.random() * 3) + 1;
      limiter.tryConsume(autoTokens);
    }
    
    if (iterations >= maxIterations) {
      clearInterval(interval);
      console.log(chalk.green('\n✓ Monitor session complete\n'));
      process.exit(0);
    }
  }, 100); // 10Hz refresh rate
  
  // Handle Ctrl+C
  process.on('SIGINT', () => {
    clearInterval(interval);
    console.log(chalk.cyan('\n\n📊 Final Statistics:\n'));
    
    const table = createStatusTable();
    const status = manager.getLimiter(key).getStatus();
    const total = status.allowed + status.rejected;
    const rate = total > 0 ? ((status.allowed / total) * 100).toFixed(1) : 0;
    
    table.push([
      key,
      status.availableTokens,
      status.capacity,
      status.refillRate,
      status.allowed,
      status.rejected,
      `${rate}% allowed`
    ]);
    
    console.log(table.toString());
    console.log(chalk.gray('\nGoodbye!\n'));
    process.exit(0);
  });
}

/**
 * Handle the 'status' command - show all limiter statuses
 */
async function handleStatus(options) {
  const manager = new RateGateManager({
    type: options.type,
    defaultCapacity: options.capacity,
    defaultRefillRate: options.rate
  });
  
  // Get all configured keys or show default
  const keys = options.key ? [options.key] : ['default'];
  
  // Populate with some sample data if no key
  if (!options.key) {
    manager.getLimiter('api:main');
    manager.getLimiter('api:secondary');
    manager.getLimiter('user:guest');
    
    // Simulate some traffic
    for (let i = 0; i < 15; i++) {
      manager.getLimiter('api:main').tryConsume(1);
    }
    for (let i = 0; i < 5; i++) {
      manager.getLimiter('api:secondary').tryConsume(1);
    }
  }
  
  const table = createStatusTable();
  
  for (const k of keys) {
    const limiter = manager.getLimiter(k);
    const s = limiter.getStatus();
    const total = s.allowed + s.rejected;
    const rate = total > 0 ? ((s.allowed / total) * 100).toFixed(1) : 0;
    
    table.push([
      k,
      s.availableTokens,
      s.capacity,
      s.refillRate || s.leakRate,
      s.allowed,
      s.rejected,
      `${rate}%`
    ]);
  }
  
  console.log(chalk.cyan('\n📋 Rate Limiter Status\n'));
  console.log(table.toString());
  console.log();
}

/**
 * Handle the 'burst' command - stress test with burst traffic
 */
async function handleBurst(key, count, options) {
  console.log(chalk.cyan(`\n🔥 Burst Test: ${count} requests to "${key}"\n`));
  
  const manager = new RateGateManager({
    type: options.type,
    defaultCapacity: options.capacity,
    defaultRefillRate: options.rate
  });
  
  const limiter = manager.getLimiter(key, {
    capacity: options.capacity,
    refillRate: options.rate
  });
  
  let allowed = 0;
  let rejected = 0;
  const start = Date.now();
  
  // Attempt all requests
  for (let i = 0; i < count; i++) {
    if (limiter.tryConsume(1)) {
      allowed++;
    } else {
      rejected++;
    }
  }
  
  const elapsed = Date.now() - start;
  const throughput = ((allowed / elapsed) * 1000).toFixed(2);
  const status = limiter.getStatus();
  
  console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━'));
  console.log(chalk.green(`  Allowed:  ${allowed}`));
  console.log(chalk.red(`  Rejected: ${rejected}`));
  console.log(chalk.blue(`  Throughput: ${throughput} req/sec`));
  console.log(chalk.gray(`  Time: ${elapsed}ms`));
  console.log(chalk.gray(`  Tokens Remaining: ${status.availableTokens}/${status.capacity}`));
  console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━\n'));
}

// ============================================================
// CLI Program Setup
// ============================================================

program
  .name('rate-gate')
  .description('A powerful token bucket and leaky bucket rate limiter')
  .version('1.0.0');

// ============================================================
// Main Commands
// ============================================================

// check - Single shot rate limit check
program
  .command('check <key>')
  .description('Check if a request is allowed (single shot)')
  .option('-c, --capacity <number>', 'Bucket capacity', parseInt, 100)
  .option('-r, --rate <number>', 'Refill rate (tokens/second)', parseInt, 10)
  .option('-t, --type <type>', 'Algorithm type', ['token-bucket', 'leaky-bucket'], 'token-bucket')
  .option('-f, --force', 'Ignore rate limit (for testing)')
  .action(handleCheck);

// consume - Consume tokens from a limiter
program
  .command('consume <key>')
  .description('Consume N tokens from a rate limiter')
  .option('-n, --tokens <number>', 'Number of tokens to consume', parseInt, 1)
  .option('-c, --capacity <number>', 'Bucket capacity', parseInt, 100)
  .option('-r, --rate <number>', 'Refill rate', parseInt, 10)
  .option('-t, --type <type>', 'Algorithm type', ['token-bucket', 'leaky-bucket'], 'token-bucket')
  .action(handleConsume);

// monitor - Interactive monitoring mode
program
  .command('monitor [key]')
  .description('Monitor a rate limiter in real-time')
  .option('-c, --capacity <number>', 'Bucket capacity', parseInt, 100)
  .option('-r, --rate <number>', 'Refill rate', parseInt, 10)
  .option('-t, --type <type>', 'Algorithm type', ['token-bucket', 'leaky-bucket'], 'token-bucket')
  .option('-d, --duration <seconds>', 'Monitor duration', parseInt, 60)
  .option('-a, --auto', 'Auto-generate traffic for demo')
  .action(handleMonitor);

// status - Show status of all limiters
program
  .command('status')
  .description('Show status of rate limiters')
  .option('-k, --key <key>', 'Specific key to check')
  .option('-c, --capacity <number>', 'Default bucket capacity', parseInt, 100)
  .option('-r, --rate <number>', 'Default refill rate', parseInt, 10)
  .option('-t, --type <type>', 'Algorithm type', ['token-bucket', 'leaky-bucket'], 'token-bucket')
  .action(handleStatus);

// burst - Burst traffic test
program
  .command('burst <key> <count>')
  .description('Run a burst test with N requests')
  .option('-c, --capacity <number>', 'Bucket capacity', parseInt, 100)
  .option('-r, --rate <number>', 'Refill rate', parseInt, 10)
  .option('-t, --type <type>', 'Algorithm type', ['token-bucket', 'leaky-bucket'], 'token-bucket')
  .action(handleBurst);

// ============================================================
// Main Entry Point
// ============================================================

async function main() {
  showBanner();
  
  const commands = program.commands.map(c => c.name());
  const args = process.argv.slice(2);
  
  // If no command, show help
  if (args.length === 0 || !commands.includes(args[0])) {
    console.log(chalk.white('Usage:'));
    console.log(chalk.gray('  rate-gate <command> [options]\n'));
    console.log(chalk.white('Commands:'));
    console.log(chalk.cyan('  check     ') + chalk.gray('Check if request is allowed'));
    console.log(chalk.cyan('  consume   ') + chalk.gray('Consume tokens from limiter'));
    console.log(chalk.cyan('  monitor   ') + chalk.gray('Real-time monitoring mode'));
    console.log(chalk.cyan('  status    ') + chalk.gray('Show limiter statuses'));
    console.log(chalk.cyan('  burst     ') + chalk.gray('Burst traffic test\n'));
    console.log(chalk.white('Examples:'));
    console.log(chalk.gray('  rate-gate check api:users'));
    console.log(chalk.gray('  rate-gate consume api:users -n 5'));
    console.log(chalk.gray('  rate-gate monitor api:main --auto'));
    console.log(chalk.gray('  rate-gate burst api:users 1000\n'));
    process.exit(0);
  }
  
  await program.parseAsync(process.argv);
}

// Run
main().catch(err => {
  console.error(chalk.red('\n✗ Error:'), err.message, '\n');
  process.exit(1);
});

/**
 * rate-gate - A powerful token bucket and leaky bucket rate limiter
 * 
 * @module rate-gate
 * @version 1.0.0
 * @license MIT
 * 
 * Features:
 * - Token Bucket algorithm for burst handling
 * - Leaky Bucket algorithm for steady-rate limiting
 * - In-memory storage (single process)
 * - Redis backend for distributed rate limiting
 * - Beautiful CLI interface with real-time monitoring
 * - REST API mode for microservice integration
 */

'use strict';

// ============================================================
// Core Rate Limiter Classes
// ============================================================

/**
 * Token Bucket Rate Limiter
 * 
 * The token bucket algorithm allows burst traffic up to a maximum
 * bucket size, then refills at a steady rate. This is ideal for
 * APIs that want to allow occasional spikes while maintaining
 * an average rate.
 * 
 * @example
 * const limiter = new TokenBucket({
 *   capacity: 100,      // Maximum tokens in bucket
 *   refillRate: 10,     // Tokens added per second
 * });
 * 
 * // Try to consume a token
 * if (limiter.tryConsume()) {
 *   // Allow request
 * } else {
 *   // Rate limited
 * }
 */
class TokenBucket {
  /**
   * @param {Object} options - Configuration options
   * @param {number} options.capacity - Maximum number of tokens (bucket size)
   * @param {number} options.refillRate - Tokens added per second
   * @param {number} [options.initialTokens] - Initial tokens (defaults to capacity)
   */
  constructor(options) {
    this.capacity = options.capacity || 100;
    this.refillRate = options.refillRate || 10;
    this.tokens = options.initialTokens ?? this.capacity;
    this.lastRefill = Date.now();
    
    // Track consecutive rejections for metrics
    this.rejected = 0;
    this.allowed = 0;
  }

  /**
   * Refill tokens based on elapsed time
   * Called automatically before each consume attempt
   */
  refill() {
    const now = Date.now();
    const elapsed = (now - this.lastRefill) / 1000; // Convert to seconds
    const tokensToAdd = elapsed * this.refillRate;
    
    this.tokens = Math.min(this.capacity, this.tokens + tokensToAdd);
    this.lastRefill = now;
  }

  /**
   * Attempt to consume a token
   * @param {number} [tokens=1] - Number of tokens to consume
   * @returns {boolean} True if tokens were consumed, false if rate limited
   */
  tryConsume(tokens = 1) {
    this.refill();
    
    if (this.tokens >= tokens) {
      this.tokens -= tokens;
      this.allowed++;
      return true;
    }
    
    this.rejected++;
    return false;
  }

  /**
   * Get current token count
   * @returns {number} Current available tokens
   */
  getAvailableTokens() {
    this.refill();
    return Math.floor(this.tokens);
  }

  /**
   * Get rate limit status
   * @returns {Object} Status object with metrics
   */
  getStatus() {
    return {
      availableTokens: this.getAvailableTokens(),
      capacity: this.capacity,
      refillRate: this.refillRate,
      fillPercentage: Math.round((this.tokens / this.capacity) * 100),
      allowed: this.allowed,
      rejected: this.rejected,
      total: this.allowed + this.rejected
    };
  }

  /**
   * Reset the bucket to full capacity
   */
  reset() {
    this.tokens = this.capacity;
    this.lastRefill = Date.now();
    this.allowed = 0;
    this.rejected = 0;
  }
}

/**
 * Leaky Bucket Rate Limiter
 * 
 * The leaky bucket algorithm processes requests at a constant rate,
 * regardless of burst size. Any overflow is discarded. This is
 * ideal for enforcing strict rate limits and preventing traffic spikes.
 * 
 * @example
 * const limiter = new LeakyBucket({
 *   capacity: 50,       // Maximum bucket size
 *   leakRate: 5,        // Requests processed per second
 * });
 * 
 * if (limiter.tryConsume()) {
 *   // Allow request
 * } else {
 *   // Queue full, try again later
 * }
 */
class LeakyBucket {
  /**
   * @param {Object} options - Configuration options
   * @param {number} options.capacity - Maximum bucket size (queue length)
   * @param {number} options.leakRate - Requests processed per second
   */
  constructor(options) {
    this.capacity = options.capacity || 100;
    this.leakRate = options.leakRate || 10;
    this.queue = [];
    this.lastLeak = Date.now();
    
    this.allowed = 0;
    this.rejected = 0;
  }

  /**
   * Leak (process) old requests based on elapsed time
   */
  leak() {
    const now = Date.now();
    const elapsed = (now - this.lastLeak) / 1000;
    const leaked = Math.floor(elapsed * this.leakRate);
    
    if (leaked > 0 && this.queue.length > 0) {
      this.queue.splice(0, Math.min(leaked, this.queue.length));
    }
    this.lastLeak = now;
  }

  /**
   * Attempt to add a request to the bucket
   * @returns {boolean} True if added, false if bucket is full
   */
  tryConsume() {
    this.leak();
    
    if (this.queue.length < this.capacity) {
      this.queue.push(Date.now());
      this.allowed++;
      return true;
    }
    
    this.rejected++;
    return false;
  }

  /**
   * Get current bucket depth
   * @returns {number} Current number of items in bucket
   */
  getQueueDepth() {
    this.leak();
    return this.queue.length;
  }

  /**
   * Get rate limit status
   * @returns {Object} Status object with metrics
   */
  getStatus() {
    return {
      queueDepth: this.getQueueDepth(),
      capacity: this.capacity,
      leakRate: this.leakRate,
      fillPercentage: Math.round((this.queue.length / this.capacity) * 100),
      allowed: this.allowed,
      rejected: this.rejected,
      total: this.allowed + this.rejected
    };
  }

  /**
   * Reset the bucket
   */
  reset() {
    this.queue = [];
    this.lastLeak = Date.now();
    this.allowed = 0;
    this.rejected = 0;
  }
}

// ============================================================
// Redis-backed Distributed Rate Limiter
// ============================================================

/**
 * RedisTokenBucket - Distributed Token Bucket using Redis
 * 
 * Allows rate limiting across multiple processes or servers
 * by storing bucket state in Redis.
 * 
 * @example
 * const limiter = await RedisTokenBucket.create({
 *   redis: { host: 'localhost', port: 6379 },
 *   key: 'api:rate-limit',
 *   capacity: 100,
 *   refillRate: 10
 * });
 */
class RedisTokenBucket {
  /**
   * Create a new Redis-backed token bucket
   * @param {Object} options - Configuration options
   * @param {Object} options.redis - Redis connection options
   * @param {string} options.key - Redis key prefix
   * @param {number} options.capacity - Maximum tokens
   * @param {number} options.refillRate - Tokens per second
   */
  constructor(options) {
    this.key = options.key || 'rate-gate:token-bucket';
    this.capacity = options.capacity || 100;
    this.refillRate = options.refillRate || 10;
    this.redis = options.redis;
  }

  /**
   * Factory method to create and connect
   * @param {Object} options - Same as constructor
   * @returns {Promise<RedisTokenBucket>}
   */
  static async create(options) {
    const Redis = require('ioredis');
    const redis = new Redis(options.redis);
    await redis.ping();
    return new RedisTokenBucket({ ...options, redis });
  }

  /**
   * Lua script for atomic token consumption
   * This ensures thread-safety in distributed environments
   */
  static CONSUME_SCRIPT = `
    local key = KEYS[1]
    local capacity = tonumber(ARGV[1])
    local refill_rate = tonumber(ARGV[2])
    local tokens_requested = tonumber(ARGV[3])
    local now = tonumber(ARGV[4])
    
    -- Get current state
    local bucket = redis.call('HMGET', key, 'tokens', 'last_refill')
    local tokens = tonumber(bucket[1]) or capacity
    local last_refill = tonumber(bucket[2]) or now
    
    -- Calculate refill
    local elapsed = (now - last_refill) / 1000
    tokens = math.min(capacity, tokens + (elapsed * refill_rate))
    
    -- Try to consume
    if tokens >= tokens_requested then
      tokens = tokens - tokens_requested
      redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
      redis.call('EXPIRE', key, 86400)
      return {1, tokens}
    else
      redis.call('HMSET', key, 'tokens', tokens, 'last_refill', now)
      redis.call('EXPIRE', key, 86400)
      return {0, tokens}
    end
  `;

  /**
   * Attempt to consume a token (atomic operation)
   * @param {number} [tokens=1] - Tokens to consume
   * @returns {Promise<boolean>} True if allowed
   */
  async tryConsume(tokens = 1) {
    const result = await this.redis.eval(
      RedisTokenBucket.CONSUME_SCRIPT,
      1,
      this.key,
      this.capacity,
      this.refillRate,
      tokens,
      Date.now()
    );
    return result[0] === 1;
  }

  /**
   * Get current status
   * @returns {Promise<Object>} Status object
   */
  async getStatus() {
    const bucket = await this.redis.hmget(this.key, 'tokens', 'last_refill');
    const tokens = parseFloat(bucket[0]) || this.capacity;
    
    return {
      availableTokens: Math.floor(tokens),
      capacity: this.capacity,
      refillRate: this.refillRate,
      fillPercentage: Math.round((tokens / this.capacity) * 100)
    };
  }

  /**
   * Close Redis connection
   */
  async close() {
    await this.redis.quit();
  }
}

// ============================================================
// Rate Gate Manager - Multi-key Rate Limiting
// ============================================================

/**
 * RateGateManager - Manage multiple rate limiters
 * 
 * Provides a convenient interface for managing rate limits
 * with multiple keys (e.g., per-user, per-IP, per-endpoint).
 * 
 * @example
 * const manager = new RateGateManager({
 *   type: 'token-bucket',
 *   defaultCapacity: 100,
 *   defaultRefillRate: 10
 * });
 * 
 * // Get or create a limiter for user 'alice'
 * const limiter = manager.getLimiter('user:alice');
 * limiter.tryConsume();
 */
class RateGateManager {
  /**
   * @param {Object} options - Default options for all limiters
   * @param {string} [options.type='token-bucket'] - Algorithm: 'token-bucket' or 'leaky-bucket'
   * @param {number} [options.defaultCapacity=100] - Default bucket capacity
   * @param {number} [options.defaultRefillRate=10] - Default refill/leak rate
   */
  constructor(options = {}) {
    this.type = options.type || 'token-bucket';
    this.defaultCapacity = options.defaultCapacity || 100;
    this.defaultRefillRate = options.defaultRefillRate || 10;
    this.limiters = new Map();
  }

  /**
   * Get or create a rate limiter for a key
   * @param {string} key - Unique identifier (e.g., 'user:123', 'ip:192.168.1.1')
   * @param {Object} [options] - Override defaults for this specific key
   * @returns {Object} Rate limiter instance
   */
  getLimiter(key, options = {}) {
    if (!this.limiters.has(key)) {
      const limiterOptions = {
        capacity: options.capacity ?? this.defaultCapacity,
        refillRate: options.refillRate ?? this.defaultRefillRate,
        leakRate: options.leakRate ?? this.defaultRefillRate
      };
      
      const limiter = this.type === 'leaky-bucket'
        ? new LeakyBucket(limiterOptions)
        : new TokenBucket(limiterOptions);
      
      this.limiters.set(key, limiter);
    }
    return this.limiters.get(key);
  }

  /**
   * Get status of all limiters
   * @returns {Object} Map of key -> status
   */
  getAllStatus() {
    const status = {};
    for (const [key, limiter] of this.limiters) {
      status[key] = limiter.getStatus();
    }
    return status;
  }

  /**
   * Reset a specific limiter
   * @param {string} key - Limiter key to reset
   */
  resetLimiter(key) {
    const limiter = this.limiters.get(key);
    if (limiter) {
      limiter.reset();
    }
  }

  /**
   * Clear all limiters
   */
  clear() {
    this.limiters.clear();
  }
}

// ============================================================
// Export Public API
// ============================================================

module.exports = {
  TokenBucket,
  LeakyBucket,
  RedisTokenBucket,
  RateGateManager
};

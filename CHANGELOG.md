# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.0.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.0] - 2026-04-01

### Added
- Initial release of rate-gate
- **TokenBucket** - Token bucket algorithm for burst-handling rate limiting
- **LeakyBucket** - Leaky bucket algorithm for strict constant-rate limiting
- **RateGateManager** - Multi-key rate limiter management
- **RedisTokenBucket** - Redis-backed distributed rate limiter
- **CLI Interface** with 5 commands:
  - `check` - Single shot rate limit verification
  - `consume` - Consume N tokens from a limiter
  - `monitor` - Interactive real-time monitoring mode
  - `status` - Display status of all configured limiters
  - `burst` - Burst traffic stress test
- Configuration file support (`config/default.json`)
- Comprehensive unit tests
- Beautiful ASCII banner and colored CLI output
- Detailed documentation with ASCII diagrams

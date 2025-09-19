export type CircuitState = 'closed' | 'open' | 'half_open';

export interface CircuitBreakerOptions {
  failureThreshold: number;
  halfOpenAfterMs: number;
}

export class CircuitBreaker {
  private state: CircuitState = 'closed';
  private failureCount = 0;
  private nextAttemptTimestamp = 0;

  constructor(private readonly options: CircuitBreakerOptions) {}

  canRequest(): boolean {
    if (this.state === 'open') {
      if (Date.now() >= this.nextAttemptTimestamp) {
        this.state = 'half_open';
        return true;
      }
      return false;
    }

    return true;
  }

  recordSuccess(): void {
    this.state = 'closed';
    this.failureCount = 0;
    this.nextAttemptTimestamp = 0;
  }

  recordFailure(): void {
    if (this.state === 'half_open') {
      this.trip();
      return;
    }

    this.failureCount += 1;

    if (this.failureCount >= this.options.failureThreshold) {
      this.trip();
    }
  }

  getState(): CircuitState {
    return this.state;
  }

  getFailureCount(): number {
    return this.failureCount;
  }

  private trip(): void {
    this.state = 'open';
    this.nextAttemptTimestamp = Date.now() + this.options.halfOpenAfterMs;
  }
}

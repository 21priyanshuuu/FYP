interface RateLimitEntry {
  count: number;
  resetTime: number;
}

// Simple in-memory rate limiter for development
// In production, use Redis or similar for distributed rate limiting
class RateLimiter {
  private requests = new Map<string, RateLimitEntry>();
  private readonly maxRequests: number;
  private readonly windowMs: number;

  constructor(maxRequests: number = 10, windowMs: number = 60000) {
    this.maxRequests = maxRequests;
    this.windowMs = windowMs;
    
    // Clean up expired entries every minute
    setInterval(() => this.cleanup(), 60000);
  }

  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.requests.entries()) {
      if (now > entry.resetTime) {
        this.requests.delete(key);
      }
    }
  }

  isAllowed(identifier: string): { allowed: boolean; resetTime?: number; remaining?: number } {
    const now = Date.now();
    const entry = this.requests.get(identifier);

    if (!entry || now > entry.resetTime) {
      // New window or expired entry
      this.requests.set(identifier, {
        count: 1,
        resetTime: now + this.windowMs
      });
      return { allowed: true, remaining: this.maxRequests - 1 };
    }

    if (entry.count >= this.maxRequests) {
      return { 
        allowed: false, 
        resetTime: entry.resetTime, 
        remaining: 0 
      };
    }

    entry.count++;
    return { 
      allowed: true, 
      remaining: this.maxRequests - entry.count 
    };
  }

  // Get client identifier from request
  static getClientIdentifier(req: Request): string {
    // Try to get IP address from various headers
    const forwarded = req.headers.get('x-forwarded-for');
    const realIp = req.headers.get('x-real-ip');
    const ip = req.headers.get('x-ip');
    
    if (forwarded) {
      return forwarded.split(',')[0].trim();
    }
    if (realIp) {
      return realIp;
    }
    if (ip) {
      return ip;
    }
    
    // Fallback to a default identifier
    return 'unknown-client';
  }
}

// Create rate limiter instance: 10 requests per minute per IP
export const apiRateLimiter = new RateLimiter(10, 60000);

// Export the class and utility for use in other routes
export { RateLimiter };

export function createRateLimitResponse(resetTime?: number): Response {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  if (resetTime) {
    headers['Retry-After'] = Math.ceil((resetTime - Date.now()) / 1000).toString();
  }

  return new Response(
    JSON.stringify({
      error: 'Too many requests. Please try again later.',
      message: 'Rate limit exceeded. Please wait before making another request.'
    }),
    {
      status: 429,
      headers
    }
  );
}

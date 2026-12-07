/**
 * The identity provider could not be reached or failed (timeout, network error, 5xx).
 * This is a *transient* failure: callers must not treat it as "signed out".
 */
export class AuthUnavailableError extends Error {
  constructor(message = 'The identity provider is unavailable', options?: ErrorOptions) {
    super(message, options)
    this.name = 'AuthUnavailableError'
  }
}

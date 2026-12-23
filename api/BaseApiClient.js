export class BaseApiClient {
  constructor(request) {
    this.request = request;
    this.lastDurationMs=0;
  }

  async sendRequest(method, endpoint, options = {}) {
    const start = performance.now();
    const response = await this.request.fetch(endpoint, { method, ...options });

    this.lastDurationMs = Math.round(performance.now() - start);
    console.log(
      `[API] ${method.toUpperCase()} ${endpoint} -> ${response.status()} (${this.lastDurationMs}ms)`,
    );

    if (!response.ok()) {
      const errBody = await response.text();
      console.error(
        `[API ERROR] ${method.toUpperCase()} ${endpoint}: ${errBody}`,
      );
    }
    return response;
  }
}

export interface MockServer {
  url: string;
  kv: Map<string, string>;
  close: () => Promise<void>;
}
export function startMockServer(opts?: { port?: number; seed?: unknown; writeKey?: string | null }): Promise<MockServer>;

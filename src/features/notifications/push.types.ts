export type PushTarget = { kind: 'web' | 'expo'; endpoint: string; keys?: Record<string, string> };

export type PushSupport = 'supported' | 'unsupported' | 'not-configured';

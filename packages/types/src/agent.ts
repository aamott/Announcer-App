/** Browser consent and settings contracts for remote MCP connections. */
export interface AgentConsentReview {
  readonly clientName: string;
  readonly callbackHost: string;
  readonly accountEmail: string;
  readonly accountId: string;
}

export type AgentConsentDecision =
  | { readonly accountId: string; readonly decision: 'deny' }
  | {
      readonly accountId: string;
      readonly decision: 'approve';
      readonly widgetIds: readonly string[];
      readonly canDraft: boolean;
    };

export interface AgentConnection {
  readonly id: string;
  readonly name: string;
  readonly canDraft: boolean;
  readonly expiresAt: string;
  readonly widgets: readonly { readonly id: string; readonly name: string }[];
}

export interface AgentConnectionsResponse {
  readonly endpoint: string;
  readonly connections: readonly AgentConnection[];
}

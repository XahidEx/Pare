import { createFileRoute } from '@tanstack/react-router'

const OPENAPI_SPEC = {
  openapi: '3.1.0',
  info: {
    title: 'Pare API',
    version: '0.1.0',
    description:
      'REST API for Pare — self-hosted subscription ledger with price history, household splits, and cash-flow forecasting.',
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: 'http',
        scheme: 'bearer',
        description: 'Workspace API key created in Pare Settings (prefixed with pare_).',
      },
    },
  },
  security: [{ bearerAuth: [] }],
  paths: {
    '/api/health': {
      get: {
        summary: 'Health check',
        security: [],
        responses: { '200': { description: 'Healthy' } },
      },
    },
    '/api/v1/subscriptions': {
      get: {
        summary: 'List workspace subscriptions',
        responses: { '200': { description: 'Subscription array' } },
      },
      post: {
        summary: 'Create a subscription',
        responses: { '201': { description: 'Created subscription' } },
      },
    },
    '/api/v1/subscriptions/{id}': {
      get: {
        summary: 'Get subscription with price history',
        responses: { '200': { description: 'Subscription detail' } },
      },
      patch: {
        summary: 'Update subscription (automatically records price history on change)',
        responses: { '200': { description: 'Updated subscription' } },
      },
      delete: {
        summary: 'Delete subscription',
        responses: { '200': { description: 'Deleted' } },
      },
    },
    '/api/v1/summary': {
      get: {
        summary: 'Monthly commitment, sinking fund, 12-month forecast, and urgent actions',
        responses: { '200': { description: 'Summary payload' } },
      },
    },
    '/api/v1/export': {
      get: {
        summary: 'Export workspace subscriptions as CSV or JSON (?format=csv|json)',
        responses: { '200': { description: 'Export file' } },
      },
    },
    '/api/mcp': {
      post: {
        summary: 'Built-in Streamable HTTP Model Context Protocol (MCP) JSON-RPC endpoint',
        responses: { '200': { description: 'JSON-RPC 2.0 response' } },
      },
    },
  },
}

export const Route = createFileRoute('/api/v1/openapi/json')({
  server: {
    handlers: {
      GET: async () => Response.json(OPENAPI_SPEC),
    },
  },
})

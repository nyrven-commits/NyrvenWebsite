import { handlePreflight, resolveCorsOrigin } from './middleware/cors';
import { handleAuthRoutes } from './routes/auth';
import { handleMediaRoutes } from './routes/media';
import { handleToolsRoutes } from './routes/tools';
import { isToolsError } from './tools/errors';
import { getDefaultToolsRuntime, type ToolsRuntime } from './tools/runtime';
import type { Env } from './types/env';
import {
  errorResponse,
  getRequestId,
  internalErrorResponse,
  jsonResponse,
  methodNotAllowedResponse,
  notFoundResponse,
} from './utils/response';

export interface AppOptions {
  runtimeProvider?: (env: Env) => ToolsRuntime;
}

export function createApp(options: AppOptions = {}) {
  const runtimeProvider = options.runtimeProvider ?? getDefaultToolsRuntime;

  return {
    async fetch(request: Request, env: Env, _ctx?: ExecutionContext): Promise<Response> {
      const requestId = getRequestId(request);
      const { allowedOrigin } = resolveCorsOrigin(request, env);

      try {
        const preflight = handlePreflight(request, env, requestId);
        if (preflight) {
          return preflight;
        }

        const url = new URL(request.url);
        const pathname =
          url.pathname.length > 1 && url.pathname.endsWith('/')
            ? url.pathname.slice(0, -1)
            : url.pathname;

        if (pathname === '/api/health') {
          if (request.method !== 'GET') {
            return methodNotAllowedResponse(requestId, allowedOrigin, 'GET, OPTIONS');
          }

          return jsonResponse(
            {
              ok: true,
              service: 'nyrven-api',
              env: env.APP_ENV || 'development',
              timestamp: new Date().toISOString(),
            },
            200,
            requestId,
            allowedOrigin
          );
        }

        if (pathname.startsWith('/api/auth/')) {
          const authResponse = await handleAuthRoutes(
            request,
            env,
            pathname,
            requestId,
            allowedOrigin
          );
          if (authResponse) {
            return authResponse;
          }
        }

        if (pathname.startsWith('/api/media/')) {
          const mediaResponse = await handleMediaRoutes(
            request,
            env,
            pathname,
            requestId,
            allowedOrigin
          );
          if (mediaResponse) {
            return mediaResponse;
          }
        }

        if (
          pathname === '/api/tools' ||
          pathname.startsWith('/api/tools/') ||
          pathname === '/internal/tools' ||
          pathname.startsWith('/internal/tools/')
        ) {
          const toolsResponse = await handleToolsRoutes(
            request,
            env,
            pathname,
            requestId,
            allowedOrigin,
            runtimeProvider
          );
          if (toolsResponse) {
            return toolsResponse;
          }
        }

        return notFoundResponse(requestId, allowedOrigin);
      } catch (error) {
        if (isToolsError(error)) {
          return errorResponse(
            error.code,
            error.message,
            error.status,
            requestId,
            allowedOrigin
          );
        }
        return internalErrorResponse(requestId, allowedOrigin);
      }
    },
  };
}

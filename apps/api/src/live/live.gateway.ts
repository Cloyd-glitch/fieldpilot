import { Injectable, Logger } from '@nestjs/common';
import { WebSocketGateway, WebSocketServer, type OnGatewayInit } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { findActiveSession, readSessionCookie } from '../auth/session-lookup.js';
import { hashToken } from '../auth/session.guard.js';
import { getAllowedOrigins, SESSION_COOKIE_NAME } from '../env.js';
import { findActiveTrackingLink, findTrackingHash } from './tracking-lookup.js';

type SocketIdentity =
  | { kind: 'session'; sessionId: string; room: string }
  | { kind: 'tracking'; tokenHash: string; room: string };

@Injectable()
@WebSocketGateway({
  cors: {
    origin: (origin: string | undefined, callback: (err: Error | null, allow?: boolean) => void) =>
      callback(null, !origin || getAllowedOrigins().includes(origin)),
    credentials: true,
  },
  allowRequest: (req: { headers: { origin?: string } }, callback: (err: string | null, ok: boolean) => void) =>
    callback(null, !req.headers.origin || getAllowedOrigins().includes(req.headers.origin)),
})
export class LiveGateway implements OnGatewayInit {
  @WebSocketServer() private server!: Server;
  private readonly logger = new Logger(LiveGateway.name);

  afterInit(server: Server) {
    server.use(async (socket, next) => {
      try {
        const trackingToken: unknown = socket.handshake.auth?.trackingToken;
        if (typeof trackingToken === 'string') {
          const link = await findActiveTrackingLink(trackingToken);
          if (!link) return next(new Error('Authentication required'));
          socket.data.identity = {
            kind: 'tracking', tokenHash: link.tokenHash, room: `tracking:${link.bookingId}`,
          } satisfies SocketIdentity;
          return next();
        }
        const bearer: unknown = socket.handshake.auth?.token;
        const cookie = readSessionCookie(socket.handshake.headers.cookie, SESSION_COOKIE_NAME);
        // Browsers sending a cookie must identify an allowed origin.
        const origin = socket.handshake.headers.origin;
        if (!bearer && cookie && (!origin || !getAllowedOrigins().includes(origin))) {
          return next(new Error('Authentication required'));
        }
        const token = typeof bearer === 'string' ? bearer : cookie;
        if (!token) return next(new Error('Authentication required'));
        const session = await findActiveSession({ tokenHash: hashToken(token) },
          typeof bearer === 'string' ? 'bearer' : 'cookie');
        if (!session) return next(new Error('Authentication required'));
        const room = session.role === 'technician'
          ? `user:${session.userId}` : `office:${session.businessId}`;
        socket.data.identity = { kind: 'session', sessionId: session.sessionId, room } satisfies SocketIdentity;
        next();
      } catch {
        next(new Error('Authentication required'));
      }
    });
    server.on('connection', (socket: Socket) => {
      const identity = socket.data.identity as SocketIdentity;
      void socket.join(identity.room);
    });
  }

  /** Events carry no job details. Receivers refetch through their authorized API. */
  async notify(job: { id: string; businessId: string; technicianId: string | null }) {
    if (!this.server) return;
    const rooms = [`office:${job.businessId}`, `tracking:${job.id}`];
    if (job.technicianId) rooms.push(`user:${job.technicianId}`);
    try {
      const sockets = await this.server.in(rooms).fetchSockets();
      await Promise.all(sockets.map(async (socket) => {
        const identity = socket.data.identity as SocketIdentity | undefined;
        if (!identity) return;
        if (identity.kind === 'tracking') {
          if (!await findTrackingHash(identity.tokenHash)) {
            socket.disconnect(true);
            return;
          }
        } else {
          const session = await findActiveSession({ sessionId: identity.sessionId }, 'cookie');
          const room = session?.role === 'technician'
            ? `user:${session.userId}` : session ? `office:${session.businessId}` : '';
          if (!session || session.businessId !== job.businessId || room !== identity.room) {
            socket.disconnect(true);
            return;
          }
        }
        socket.emit('jobs.changed');
      }));
    } catch (error) {
      this.logger.warn(`Live notification failed: ${String(error)}`);
    }
  }
}

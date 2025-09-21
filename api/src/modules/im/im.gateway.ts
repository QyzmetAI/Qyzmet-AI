import { Logger, UsePipes, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { OnGatewayConnection, SubscribeMessage, WebSocketGateway, WebSocketServer } from '@nestjs/websockets';
import type { Server, Socket } from 'socket.io';
import { ImAttachmentType } from '@prisma/client';

import { AppConfigService } from '../../config/config.module';
import type { AuthenticatedUser } from '../auth/jwt.strategy';
import { SessionsService } from '../auth/sessions.service';
import { UsersService } from '../users/users.service';
import { ImService } from './im.service';

interface ClientWithUser extends Socket {
  data: { user?: AuthenticatedUser };
}

// Короткие ру-комменты
@WebSocketGateway({ namespace: '/im', cors: { origin: true, credentials: true } })
@UsePipes(
  new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    stopAtFirstError: true,
  }),
)
export class ImGateway implements OnGatewayConnection {
  private readonly logger = new Logger(ImGateway.name);

  @WebSocketServer()
  server!: Server;

  constructor(
    private readonly jwt: JwtService,
    private readonly config: AppConfigService,
    private readonly sessions: SessionsService,
    private readonly users: UsersService,
    private readonly im: ImService,
  ) {}

  async handleConnection(client: ClientWithUser): Promise<void> {
    try {
      const token = this.extractToken(client);
      if (!token) {
        this.logger.warn('WS: no token');
        client.disconnect(true);
        return;
      }

      const payload = await this.jwt.verifyAsync<any>(token, { secret: this.config.jwtAccessSecret });
      if (payload.type !== 'access' || !payload.sub || !payload.sid || !payload.jti) {
        this.logger.warn('WS: bad payload');
        client.disconnect(true);
        return;
      }
      if (await this.sessions.isAccessTokenRevoked(payload.jti)) {
        this.logger.warn('WS: revoked token');
        client.disconnect(true);
        return;
      }

      const user = await this.users.getUserById(payload.sub);
      if (!user) {
        this.logger.warn('WS: user not found');
        client.disconnect(true);
        return;
      }

      client.data.user = {
        userId: user.id,
        role: user.role,
        sessionId: payload.sid,
        tokenJti: payload.jti,
        tokenExp: payload.exp,
      };

      this.logger.debug(`WS connected user=${user.id}`); // без ПДн
    } catch (e) {
      this.logger.warn(`WS: auth failed: ${e instanceof Error ? e.message : String(e)}`);
      client.disconnect(true);
    }
  }

  private extractToken(client: Socket): string | null {
    const authHeader = client.handshake.headers['authorization'];
    if (typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
      return authHeader.slice(7);
    }
    const q = client.handshake.query?.token;
    if (typeof q === 'string' && q.length > 10) {
      return q;
    }
    const a = (client.handshake as any).auth?.token;
    if (typeof a === 'string' && a.length > 10) {
      return a;
    }
    return null;
  }

  // join room
  @SubscribeMessage('join')
  async handleJoin(client: ClientWithUser, payload: { conversationId: string }): Promise<void> {
    const user = client.data.user;
    if (!user) {
      client.disconnect();
      return;
    }
    const { conversationId } = payload || ({} as any);
    if (!conversationId) return;
    const ok = await this.im.isMember(user.userId, conversationId);
    if (!ok) return; // молча
    await client.join(conversationId);
    this.logger.debug(`join room user=${user.userId} conv=${conversationId}`);
  }

  // typing
  @SubscribeMessage('typing')
  async handleTyping(client: ClientWithUser, payload: { conversationId: string; isTyping: boolean }): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    const { conversationId, isTyping } = payload || ({} as any);
    if (!conversationId) return;
    const ok = await this.im.isMember(user.userId, conversationId);
    if (!ok) return;
    this.server.to(conversationId).emit('typing', { userId: user.userId, isTyping: !!isTyping });
  }

  // send message
  @SubscribeMessage('send')
  async handleSend(
    client: ClientWithUser,
    payload: { conversationId: string; clientMsgId: string; text: string; attachments?: Array<{ type: ImAttachmentType; templateId?: string; chatId?: string; chatMessageId?: string }> },
  ): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    if (!payload?.conversationId || !payload?.clientMsgId || !payload?.text) return;
    if (payload.text.length < 1 || payload.text.length > 2000) return;
    const ok = await this.im.isMember(user.userId, payload.conversationId);
    if (!ok) return;

    (payload.attachments ?? []).forEach((a) => {
      if (a.type === ImAttachmentType.TEMPLATE && !a.templateId) {
        throw new Error('bad_attachment');
      }
      if (a.type === ImAttachmentType.AI_MESSAGE && (!a.chatId || !a.chatMessageId)) {
        throw new Error('bad_attachment');
      }
    });

    const attachmentsPayload = (payload.attachments ?? []).map((a) => ({
      type: a.type,
      templateId: a.templateId ?? null,
      chatId: a.chatId ?? null,
      chatMessageId: a.chatMessageId ?? null,
    }));

    await this.im.validateAttachments(user.userId, attachmentsPayload);

    const msg = await this.im.createMessage(
      { conversationId: payload.conversationId, senderId: user.userId, text: payload.text, clientMsgId: payload.clientMsgId },
      attachmentsPayload,
    );

    await client.join(payload.conversationId);
    this.server.to(payload.conversationId).emit('message', { ...msg, senderId: user.userId });
  }

  // read
  @SubscribeMessage('read')
  async handleRead(client: ClientWithUser, payload: { messageId: string }): Promise<void> {
    const user = client.data.user;
    if (!user) return;
    if (!payload?.messageId) return;
    const msg = await this.im.findMessageById(payload.messageId);
    if (!msg) return;
    const ok = await this.im.isMember(user.userId, msg.conversationId);
    if (!ok) return;

    await this.im.upsertReadReceipt({ messageId: payload.messageId, userId: user.userId, readAt: new Date() });
    this.server.to(msg.conversationId).emit('read', { messageId: payload.messageId, userId: user.userId });
  }
}

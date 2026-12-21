import { type ObjectId } from "mongodb";
import { Logger } from "@core/logger/winston.logger";
import {
  decryptCredentialAtRest,
  encryptCredentialAtRest,
} from "@core/security/credential-at-rest";
import { zObjectId } from "@core/types/object-id.schema";
import { type ZoomStatusResponse } from "@core/types/zoom.contracts";
import { emailListIncludes, normalizeEmailOrNull } from "@core/util/email.util";
import { CONFIG } from "@backend/common/constants/config.constants";
import mongoService from "@backend/common/services/mongo.service";
import {
  ZoomApiError,
  type ZoomAppCredentials,
  type ZoomMeetingTime,
  type ZoomTokens,
  zoomClient,
} from "@backend/zoom/zoom.client";
import { type ZoomConnectionRecord } from "@backend/zoom/zoom-connection.record";
import { zoomConnectionRepository } from "@backend/zoom/zoom-connection.repository";
import { createHmac, timingSafeEqual } from "node:crypto";

const logger = Logger("app:zoom");

const STATE_TTL_MS = 15 * 60 * 1000;
// Refresh a minute early so a token never expires mid-request.
const ACCESS_TOKEN_SKEW_MS = 60 * 1000;

interface ZoomSetup {
  credentials: ZoomAppCredentials;
  encryptionKey: string;
}

/** Zoom is on only when the app credentials and the token key are all set. */
const zoomSetup = (): ZoomSetup | null => {
  const clientId = CONFIG.ZOOM_CLIENT_ID;
  const clientSecret = CONFIG.ZOOM_CLIENT_SECRET;
  const encryptionKey = CONFIG.SYNC_CREDENTIAL_ENCRYPTION_KEY;
  if (!clientId || !clientSecret || !encryptionKey) {
    return null;
  }
  return { credentials: { clientId, clientSecret }, encryptionKey };
};

const requireSetup = (): ZoomSetup => {
  const setup = zoomSetup();
  if (!setup) {
    throw new Error("Zoom is not configured");
  }
  return setup;
};

export const isZoomAvailable = (): boolean => zoomSetup() !== null;

/** `zoom.hostEmails`: "*" opens Zoom to every host, otherwise only those listed. */
export const zoomOpenToEmail = (
  hostEmails: readonly string[],
  email: string | undefined,
): boolean => {
  if (hostEmails.some((entry) => entry.trim() === "*")) {
    return true;
  }
  const wanted = normalizeEmailOrNull(email);
  return wanted !== null && emailListIncludes(hostEmails, wanted);
};

const isZoomOpenToUser = async (userId: ObjectId): Promise<boolean> => {
  if (!isZoomAvailable()) {
    return false;
  }
  const user = await mongoService.user.findOne(
    { _id: userId },
    { projection: { email: 1 } },
  );
  return zoomOpenToEmail(CONFIG.ZOOM_HOST_EMAILS, user?.email);
};

export const zoomRedirectUri = (): string =>
  `${CONFIG.BASEURL.replace(/\/+$/, "")}/zoom/callback`;

const sign = (secret: string, payload: string): string =>
  createHmac("sha256", secret).update(payload).digest("base64url");

/**
 * The OAuth `state`: the host's id and an expiry, signed with the client
 * secret, so the callback knows whose account to link without a session.
 */
export const createZoomState = (
  secret: string,
  userId: string,
  now = Date.now(),
): string => {
  const payload = `${userId}.${now + STATE_TTL_MS}`;
  return `${payload}.${sign(secret, payload)}`;
};

export const readZoomState = (
  secret: string,
  state: string,
  now = Date.now(),
): ObjectId | null => {
  const [userId, expiresAt, signature] = state.split(".");
  if (!userId || !expiresAt || !signature) {
    return null;
  }
  const expected = Buffer.from(sign(secret, `${userId}.${expiresAt}`));
  const given = Buffer.from(signature);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) {
    return null;
  }
  if (!(Number(expiresAt) > now)) {
    return null;
  }
  const parsed = zObjectId.safeParse(userId);
  return parsed.success ? parsed.data : null;
};

const sealTokens = (key: string, tokens: ZoomTokens) => ({
  accessToken: encryptCredentialAtRest(key, tokens.accessToken),
  accessTokenExpiresAt: tokens.expiresAt,
  refreshToken: encryptCredentialAtRest(key, tokens.refreshToken),
});

/** A refresh Zoom refuses outright means the host revoked us. */
const isDeadGrant = (error: unknown): boolean =>
  error instanceof ZoomApiError &&
  (error.status === 400 || error.status === 401);

const freshAccessToken = async (
  setup: ZoomSetup,
  connection: ZoomConnectionRecord,
): Promise<string> => {
  if (
    connection.accessTokenExpiresAt.getTime() - ACCESS_TOKEN_SKEW_MS >
    Date.now()
  ) {
    return decryptCredentialAtRest(setup.encryptionKey, connection.accessToken);
  }
  const refreshToken = decryptCredentialAtRest(
    setup.encryptionKey,
    connection.refreshToken,
  );
  try {
    const tokens = await zoomClient.refresh(setup.credentials, refreshToken);
    await zoomConnectionRepository.updateTokens(
      connection.userId,
      sealTokens(setup.encryptionKey, tokens),
    );
    return tokens.accessToken;
  } catch (error) {
    if (isDeadGrant(error)) {
      logger.warn("Zoom grant no longer works; removing the connection", {
        userId: connection.userId.toHexString(),
      });
      await zoomConnectionRepository.deleteByUserId(connection.userId);
    }
    throw error;
  }
};

const withAccessToken = async <T>(
  userId: ObjectId,
  use: (accessToken: string) => Promise<T>,
): Promise<T> => {
  const setup = requireSetup();
  const connection = await zoomConnectionRepository.findByUserId(userId);
  if (!connection) {
    throw new Error("Zoom is not connected");
  }
  return use(await freshAccessToken(setup, connection));
};

export const zoomService = {
  async getStatus(userId: ObjectId): Promise<ZoomStatusResponse> {
    if (!isZoomAvailable()) {
      return { available: false, connected: false, email: null };
    }
    const connection = await zoomConnectionRepository.findByUserId(userId);
    // A host who already connected keeps the row so they can disconnect.
    if (!connection && !(await isZoomOpenToUser(userId))) {
      return { available: false, connected: false, email: null };
    }
    return {
      available: true,
      connected: connection !== null,
      email: connection?.email || null,
    };
  },

  /** True when new bookings for this host should get a Zoom meeting. */
  async usesZoom(userId: ObjectId): Promise<boolean> {
    if (!isZoomAvailable()) {
      return false;
    }
    return (await zoomConnectionRepository.findByUserId(userId)) !== null;
  },

  /** Null when Zoom is not open to this host. */
  async connectUrl(userId: ObjectId): Promise<string | null> {
    if (!(await isZoomOpenToUser(userId))) {
      return null;
    }
    const { credentials } = requireSetup();
    return zoomClient.authorizeUrl(
      credentials,
      zoomRedirectUri(),
      createZoomState(credentials.clientSecret, userId.toHexString()),
    );
  },

  /** Finishes the OAuth round trip. Returns false when anything is off. */
  async completeConnect(code: string, state: string): Promise<boolean> {
    const setup = zoomSetup();
    if (!setup) {
      return false;
    }
    const userId = readZoomState(setup.credentials.clientSecret, state);
    if (!userId) {
      return false;
    }
    try {
      const tokens = await zoomClient.exchangeCode(
        setup.credentials,
        code,
        zoomRedirectUri(),
      );
      const me = await zoomClient.getMe(tokens.accessToken);
      await zoomConnectionRepository.upsertForUser(userId, {
        zoomUserId: me.id,
        email: me.email || null,
        ...sealTokens(setup.encryptionKey, tokens),
      });
      return true;
    } catch (error) {
      logger.warn("Zoom connect failed", {
        userId: userId.toHexString(),
        message: error instanceof Error ? error.message : String(error),
      });
      return false;
    }
  },

  async disconnect(userId: ObjectId): Promise<void> {
    const setup = zoomSetup();
    const connection = await zoomConnectionRepository.findByUserId(userId);
    if (setup && connection) {
      try {
        await zoomClient.revoke(
          setup.credentials,
          decryptCredentialAtRest(setup.encryptionKey, connection.accessToken),
        );
      } catch (error) {
        // The local grant goes either way; Zoom expires the token on its own.
        logger.warn("Zoom revoke failed", {
          userId: userId.toHexString(),
          message: error instanceof Error ? error.message : String(error),
        });
      }
    }
    await zoomConnectionRepository.deleteByUserId(userId);
  },

  /** Zoom's deauthorization webhook: the host removed Compass in Zoom. */
  async handleDeauthorized(zoomUserId: string): Promise<void> {
    await zoomConnectionRepository.deleteByZoomUserId(zoomUserId);
  },

  createMeeting(
    userId: ObjectId,
    input: ZoomMeetingTime & { topic: string },
  ): Promise<{ meetingId: string; joinUrl: string }> {
    return withAccessToken(userId, (token) =>
      zoomClient.createMeeting(token, input),
    );
  },

  updateMeeting(
    userId: ObjectId,
    meetingId: string,
    time: ZoomMeetingTime,
  ): Promise<void> {
    return withAccessToken(userId, (token) =>
      zoomClient.updateMeeting(token, meetingId, time),
    );
  },

  deleteMeeting(userId: ObjectId, meetingId: string): Promise<void> {
    return withAccessToken(userId, (token) =>
      zoomClient.deleteMeeting(token, meetingId),
    );
  },
};

import { type ObjectId } from "mongodb";
import mongoService from "@backend/common/services/mongo.service";
import {
  type ZoomConnectionRecord,
  ZoomConnectionRecordSchema,
} from "@backend/zoom/zoom-connection.record";

type ZoomConnectionFields = Omit<
  ZoomConnectionRecord,
  "_id" | "userId" | "createdAt" | "updatedAt"
>;

export const zoomConnectionRepository = {
  async findByUserId(userId: ObjectId): Promise<ZoomConnectionRecord | null> {
    const record = await mongoService.zoomConnection.findOne({ userId });
    return record ? ZoomConnectionRecordSchema.parse(record) : null;
  },

  async upsertForUser(
    userId: ObjectId,
    fields: ZoomConnectionFields,
  ): Promise<void> {
    const now = new Date();
    await mongoService.zoomConnection.updateOne(
      { userId },
      {
        $set: { ...fields, updatedAt: now },
        $setOnInsert: {
          _id: mongoService.objectId(),
          userId,
          createdAt: now,
        },
      },
      { upsert: true },
    );
  },

  async updateTokens(
    userId: ObjectId,
    fields: Pick<
      ZoomConnectionRecord,
      "accessToken" | "accessTokenExpiresAt" | "refreshToken"
    >,
  ): Promise<void> {
    await mongoService.zoomConnection.updateOne(
      { userId },
      { $set: { ...fields, updatedAt: new Date() } },
    );
  },

  async deleteByUserId(userId: ObjectId): Promise<number> {
    const result = await mongoService.zoomConnection.deleteMany({ userId });
    return result.deletedCount;
  },

  async deleteByZoomUserId(zoomUserId: string): Promise<number> {
    const result = await mongoService.zoomConnection.deleteMany({
      zoomUserId,
    });
    return result.deletedCount;
  },
};

export async function ensureZoomIndexes(): Promise<void> {
  await mongoService.zoomConnection.createIndex(
    { userId: 1 },
    { name: "zoom_connection_user_id_unique", unique: true },
  );
  await mongoService.zoomConnection.createIndex(
    { zoomUserId: 1 },
    { name: "zoom_connection_zoom_user_id" },
  );
}

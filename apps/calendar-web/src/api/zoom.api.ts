import {
  type ZoomConnectResponse,
  ZoomConnectResponseSchema,
  type ZoomStatusResponse,
  ZoomStatusResponseSchema,
} from "@core/types/zoom.contracts";
import { BaseApi } from "@web/api/base/base.api";

export const ZoomApi = {
  async getStatus(): Promise<ZoomStatusResponse> {
    const response = await BaseApi.get<unknown>(`/zoom/status`);
    return ZoomStatusResponseSchema.parse(response.data);
  },

  async connect(): Promise<ZoomConnectResponse> {
    const response = await BaseApi.post<unknown>(`/zoom/connect`);
    return ZoomConnectResponseSchema.parse(response.data);
  },

  async disconnect(): Promise<void> {
    await BaseApi.post<unknown>(`/zoom/disconnect`);
  },
};

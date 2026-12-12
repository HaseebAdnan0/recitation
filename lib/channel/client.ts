"use client";

import type { Channel, ChannelVideo } from "@/lib/channel/types";
import { requestJson } from "@/lib/request-json";

export const loadChannel = () => requestJson<{ channel: Channel | null; videos: ChannelVideo[] }>("/api/channel");

export const saveChannel = async (channel: Channel) =>
  (await requestJson<{ channel: Channel }>("/api/channel", "PUT", channel)).channel;

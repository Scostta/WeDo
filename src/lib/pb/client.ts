"use client";

import PocketBase from "pocketbase";
import { pbUrl } from "./env";

let client: PocketBase | undefined;

/** Browser client, used only for Realtime. Data changes go through Server Actions. */
export function createBrowserClient(): PocketBase {
  if (!client) {
    client = new PocketBase(pbUrl());
    client.autoCancellation(false);
  }
  return client;
}

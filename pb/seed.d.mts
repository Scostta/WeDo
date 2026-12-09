import type PocketBase from "pocketbase";

export type SeedOptions = { prefix: string; domain: string; code: string };
export const CASA: SeedOptions;
export const E2E: SeedOptions;
export function seedId(prefix: string, kind: string, n: number): string;
export function seedGroup(pb: PocketBase, options: SeedOptions): Promise<{ group: string; created: boolean }>;
export function seedContent(pb: PocketBase, options: Pick<SeedOptions, "prefix">, now?: Date): Promise<void>;
export function seedRewards(pb: PocketBase, options: Pick<SeedOptions, "prefix">): Promise<void>;

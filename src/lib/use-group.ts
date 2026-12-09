"use client";

import { useParams } from "next/navigation";
import { groupPath } from "./group-path";

/** The group of the current page (/[grupo]/…). Only inside a group's screens. */
export function useGroupId(): string {
  const { grupo } = useParams<{ grupo: string }>();
  return grupo;
}

/** Builds paths inside the current group: href("/tareas?tarea=x"). */
export function useGroupHref(): (path: string) => string {
  const groupId = useGroupId();
  return (path) => groupPath(groupId, path);
}

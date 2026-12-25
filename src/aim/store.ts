"use client";

import { useSyncExternalStore } from "react";
import { parseProgress, START, type Progress } from "./progress";

const KEY = "nsantos:mira";
const listeners = new Set<() => void>();
let raw: string | null | undefined;
let current = START;

export function readProgress(): Progress {
  let next: string | null = null;
  try {
    next = localStorage.getItem(KEY);
  } catch {
    return current; // armazenamento bloqueado: vale só nesta visita
  }
  if (next !== raw) {
    raw = next;
    current = parseProgress(next);
  }
  return current;
}

export function updateProgress(change: (progress: Progress) => Progress) {
  current = change(readProgress());
  try {
    raw = JSON.stringify(current);
    localStorage.setItem(KEY, raw);
  } catch {
    // idem
  }
  listeners.forEach((listener) => listener());
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
};

export const useProgress = () => useSyncExternalStore(subscribe, readProgress, () => START);

const FRAME = "nsantos:mira-quadro";

/** A última cena do treino, em JPEG. Sem ela, vale a imagem padrão. */
export function saveFrame(image: string) {
  try {
    localStorage.setItem(FRAME, image);
  } catch {
    return; // sem espaço ou bloqueado: fica a imagem anterior
  }
  listeners.forEach((listener) => listener());
}

export const readFrame = () => {
  try {
    return localStorage.getItem(FRAME);
  } catch {
    return null;
  }
};

export const useFrame = () => useSyncExternalStore(subscribe, readFrame, () => null);

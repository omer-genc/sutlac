import { createContext, useContext } from "react";

// İşin beklediği, hâlâ açık olan işler (yol → numaralar; bkz. src/deps.ts). App bir kez hesaplar;
// kartlar ve satırlar buradan okur, böylece her görünüme ayrı ayrı taşınmaz.
const WaitingContext = createContext<ReadonlyMap<string, string[]>>(new Map());

export const WaitingProvider = WaitingContext.Provider;

const NONE: string[] = [];
export const useWaiting = (path: string): string[] => useContext(WaitingContext).get(path) ?? NONE;

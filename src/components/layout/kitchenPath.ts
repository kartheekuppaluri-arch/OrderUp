import { createContext, useCallback, useContext } from 'react';

/** Where the kitchen on screen lives: /app for the demo, /k/its-address for a club. */
export const KitchenBase = createContext('/app');

/** Screens name pages as they are in the demo. This points them at the kitchen being shown. */
export function useKitchenPath(): (demoPath: string) => string {
  const base = useContext(KitchenBase);
  return useCallback((demoPath) => demoPath.replace(/^\/app(?=$|[/#?])/, base), [base]);
}

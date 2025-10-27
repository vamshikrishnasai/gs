"use client";

import { createContext, useContext } from "react";

interface ProvidersProps {
  children: React.ReactNode;
}

// You can add global state providers here (Redux, Zustand, etc.)
const AppContext = createContext({});

export function Providers({ children }: ProvidersProps) {
  return (
    <AppContext.Provider value={{}}>
      {children}
    </AppContext.Provider>
  );
}

export const useAppContext = () => useContext(AppContext);

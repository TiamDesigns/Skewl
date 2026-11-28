import React, { createContext, useContext, useEffect, useState } from 'react';
import type { ActiveCodeContextData } from '../../engine/ceg3136/types';

interface ActiveCodeContextValue {
  activeCode: ActiveCodeContextData | null;
  setActiveCode: (data: ActiveCodeContextData | null) => void;
}

const ActiveCodeContext = createContext<ActiveCodeContextValue>({
  activeCode: null,
  setActiveCode: () => {},
});

export const ActiveCodeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [activeCode, setActiveCode] = useState<ActiveCodeContextData | null>(null);
  return (
    <ActiveCodeContext.Provider value={{ activeCode, setActiveCode }}>
      {children}
    </ActiveCodeContext.Provider>
  );
};

export function useActiveCode(): ActiveCodeContextValue {
  return useContext(ActiveCodeContext);
}

export function useRegisterActiveCode(data: ActiveCodeContextData | null, enabled = true): void {
  const { setActiveCode } = useActiveCode();
  useEffect(() => {
    if (!enabled || !data) {
      setActiveCode(null);
      return;
    }
    setActiveCode(data);
    return () => setActiveCode(null);
  }, [enabled, data, setActiveCode]);
}

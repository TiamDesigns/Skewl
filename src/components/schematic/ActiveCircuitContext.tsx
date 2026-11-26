import React, { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import type { CircuitNetlist } from '../../engine/types';

interface ActiveCircuitContextValue {
  activeNetlist: CircuitNetlist | null;
  registerNetlist: (instanceId: symbol, netlist: CircuitNetlist) => void;
  unregisterNetlist: (instanceId: symbol) => void;
}

const ActiveCircuitContext = createContext<ActiveCircuitContextValue>({
  activeNetlist: null,
  registerNetlist: () => {},
  unregisterNetlist: () => {},
});

export const ActiveCircuitProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const entriesRef = useRef<Array<{ id: symbol; netlist: CircuitNetlist }>>([]);
  const [activeNetlist, setActiveNetlist] = useState<CircuitNetlist | null>(null);

  const registerNetlist = useCallback((instanceId: symbol, netlist: CircuitNetlist) => {
    const idx = entriesRef.current.findIndex((e) => e.id === instanceId);
    if (idx >= 0) {
      entriesRef.current[idx] = { id: instanceId, netlist };
    } else {
      entriesRef.current.push({ id: instanceId, netlist });
    }
    const latest = entriesRef.current[entriesRef.current.length - 1]?.netlist ?? null;
    setActiveNetlist(latest);
  }, []);

  const unregisterNetlist = useCallback((instanceId: symbol) => {
    entriesRef.current = entriesRef.current.filter((e) => e.id !== instanceId);
    const latest = entriesRef.current[entriesRef.current.length - 1]?.netlist ?? null;
    setActiveNetlist(latest);
  }, []);

  const value = useMemo(
    () => ({ activeNetlist, registerNetlist, unregisterNetlist }),
    [activeNetlist, registerNetlist, unregisterNetlist],
  );

  return <ActiveCircuitContext.Provider value={value}>{children}</ActiveCircuitContext.Provider>;
};

export function useActiveCircuit(): ActiveCircuitContextValue {
  return useContext(ActiveCircuitContext);
}

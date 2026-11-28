import * as React from 'react';
import * as jsxRuntime from 'react/jsx-runtime';
import * as ReactDOM from 'react-dom';
import * as mathjs from 'mathjs';
import * as MathTex from '../components/common/MathTex';
import * as EngText from '../components/common/EngText';
import * as LyryxStepper from '../components/common/LyryxStepper';
import * as ScratchPageSurface from '../components/common/ScratchPageSurface';
import * as ActiveCircuitContext from '../components/schematic/ActiveCircuitContext';
import * as ActiveCodeContext from '../components/ceg3136/ActiveCodeContext';
import * as scratchpadStore from '../engine/scratchpadStore';
import * as progression from '../engine/progression';

export interface SkewlHostBridge {
  React: typeof React;
  jsxRuntime: typeof jsxRuntime;
  ReactDOM: typeof ReactDOM;
  mathjs: typeof mathjs;
  sdk: {
    MathTex: typeof MathTex;
    EngText: typeof EngText;
    LyryxStepper: typeof LyryxStepper;
    ScratchPageSurface: typeof ScratchPageSurface;
    ActiveCircuitContext: typeof ActiveCircuitContext;
    ActiveCodeContext: typeof ActiveCodeContext;
    scratchpadStore: typeof scratchpadStore;
    progression: typeof progression;
  };
}

declare global {
  interface Window {
    __SKEWL_HOST__?: SkewlHostBridge;
  }
}

export function ensureHostBridge(): SkewlHostBridge {
  const host: SkewlHostBridge = {
    React,
    jsxRuntime,
    ReactDOM,
    mathjs,
    sdk: {
      MathTex,
      EngText,
      LyryxStepper,
      ScratchPageSurface,
      ActiveCircuitContext,
      ActiveCodeContext,
      scratchpadStore,
      progression,
    },
  };
  if (typeof window !== 'undefined') {
    window.__SKEWL_HOST__ = host;
  }
  return host;
}

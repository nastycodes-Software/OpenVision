import { createContext, useContext } from 'react';
import type { Shop } from '@/scene/types';
import type { Asset, Content, Property, Target, Vec } from '@/scene/types';
import type { Stage } from '@/scene/stage';

/** What the panel on the right shows. For nodes the id may name a part, `abc/Door`. */
export interface Selection { kind: 'node' | 'material' | 'animation' | 'interaction' | 'step' | 'view'; id: string }

/** The timeline. While it is open, the scene shows the chosen animation at this time. */
export interface Clock { animation: string; time: number; recording: boolean }

export interface Editing {
  content: Content;
  /** Changes with the same key within a second are one step of the undo history. */
  change: (update: (content: Content) => Content, key: string) => void;
  selection: Selection | null;
  select: (selection: Selection | null) => void;
  /** Null while the scene is built, and in the preview. */
  stage: Stage | null;
  /** Grows when a model has arrived, because its parts are known from then on. */
  loaded: number;
  assets: Asset[];
  addAsset: (asset: Asset) => void;
  removeAsset: (id: number) => void;
  /** Uploads files; models and environments go into the scene at once. */
  bring: (files: File[]) => void;
  /** The id of the new node, or null if the file could not be loaded. */
  place: (asset: Asset) => Promise<string | null>;
  busy: boolean;
  shop: Shop | null;
  /** The next click in the scene is the answer. */
  picking: ((target: Target) => void) | null;
  setPicking: (pick: ((target: Target) => void) | null) => void;
  clock: Clock | null;
  setClock: (clock: Clock | null | ((now: Clock | null) => Clock | null)) => void;
  /** Where something is now: at the time of the timeline, if the animation moves it. */
  valueOf: (target: Target, property: Property) => Vec;
  /** Moves something: a key in the animation if it is moved there or being recorded, otherwise its place. */
  move: (target: Target, property: Property, value: Vec) => void;
  setKey: (target: Target, property: Property, value: Vec) => void;
}

export const EditorContext = createContext<Editing>(null!);
export const useEditor = () => useContext(EditorContext);

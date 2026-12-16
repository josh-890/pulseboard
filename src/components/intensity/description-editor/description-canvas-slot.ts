"use client";

import { createContext, useContext } from "react";

/** Where the node view goes (S6b, 2026-12-16): the lightbox gives a place between the panel and the photo (Panel │ Blocks
 * │ Photo); the editor renders its canvas there through a portal, so the description stays in one place. */
export type DescriptionCanvasSlot = { el: HTMLElement | null; open: boolean; toggle: () => void };

export const DescriptionCanvasSlotContext = createContext<DescriptionCanvasSlot | null>(null);

/** The lightbox's place for the canvas — null where there is none (the template page, a Szene, a phone) */
export const useDescriptionCanvasSlot = () => useContext(DescriptionCanvasSlotContext);

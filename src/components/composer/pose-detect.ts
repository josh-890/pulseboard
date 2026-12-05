"use client";

import type { Landmark } from "@/lib/pose-figure";

// MediaPipe Pose Landmarker for the pose tracer (2026-12-05): local, loaded on first use from
// public/mediapipe (wasm copied from node_modules by scripts/copy-mediapipe.mjs; model checked in).

type Detector = { detect: (img: HTMLImageElement) => { landmarks: Landmark[][] } };
let detectorPromise: Promise<Detector> | null = null;

export function loadPoseDetector(): Promise<Detector> {
  detectorPromise ??= (async () => {
    const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
    const fileset = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
    return PoseLandmarker.createFromOptions(fileset, {
      baseOptions: { modelAssetPath: "/mediapipe/pose_landmarker_full.task", delegate: "CPU" },
      runningMode: "IMAGE",
      numPoses: 1,
    });
  })().catch((err) => {
    detectorPromise = null;
    throw err;
  });
  return detectorPromise;
}

/** e2e: page.addInitScript(() => { window.__poseDetectOff = true }) — the template instead */
export function poseDetectionOff(): boolean {
  return typeof window !== "undefined" && (window as Window & { __poseDetectOff?: boolean }).__poseDetectOff === true;
}

export function loadCorsImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new window.Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("The photo could not be loaded"));
    img.src = url;
  });
}

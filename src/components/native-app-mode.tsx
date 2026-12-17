"use client";

import { Capacitor } from "@capacitor/core";
import { useLayoutEffect } from "react";

export function NativeAppMode() {
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (!Capacitor.isNativePlatform()) {
      root.classList.remove("native-app");
      return;
    }

    root.classList.add("native-app");
    return () => root.classList.remove("native-app");
  }, []);

  return null;
}

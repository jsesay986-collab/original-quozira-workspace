"use client";

import { Capacitor } from "@capacitor/core";
import { useEffect } from "react";

export function NativeAppMode() {
  useEffect(() => {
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

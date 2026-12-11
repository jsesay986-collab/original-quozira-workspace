"use client";

import Image from "next/image";
import { useState } from "react";

export function ProfileAvatar({
  profileId,
  name,
  avatarPath,
  size = 48,
}: {
  profileId: string;
  name: string | null;
  avatarPath: string | null;
  size?: number;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const initials =
    name
      ?.trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part.charAt(0).toUpperCase())
      .join("") || "Q";

  return (
    <span
      aria-label={`${name?.trim() || "User"} profile photo`}
      className="relative inline-grid shrink-0 place-items-center overflow-hidden rounded-full bg-slate-100 text-sm font-semibold text-slate-600"
      role="img"
      style={{ height: size, width: size }}
    >
      {avatarPath && !imageFailed ? (
        <Image
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
          height={size}
          onError={() => setImageFailed(true)}
          src={`/api/profile/photos/${encodeURIComponent(profileId)}?v=${encodeURIComponent(avatarPath)}`}
          unoptimized
          width={size}
        />
      ) : (
        initials
      )}
    </span>
  );
}

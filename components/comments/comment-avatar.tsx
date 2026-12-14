"use client";

import Image from "next/image";
import Link from "next/link";
import { getMediaUrl, isProxyMediaUrl } from "@/lib/s3/media";
import type { CommentAvatarProps } from "@/types/comment-types";

export function CommentAvatar({
  name,
  photo,
  href,
  size = "md",
}: CommentAvatarProps) {
  const dimension = size === "sm" ? 32 : 40;
  const boxClass = size === "sm" ? "h-8 w-8 text-xs" : "h-10 w-10 text-sm";
  const resolvedPhoto = photo ? getMediaUrl(photo) : null;
  const initial = name.trim().charAt(0).toUpperCase() || "S";

  const avatar = resolvedPhoto ? (
    <Image
      src={resolvedPhoto}
      alt={name}
      width={dimension}
      height={dimension}
      className={`${boxClass} rounded-full object-cover border border-hairline`}
      unoptimized={isProxyMediaUrl(resolvedPhoto)}
    />
  ) : (
    <div
      className={`${boxClass} flex items-center justify-center rounded-full border border-hairline bg-warm-neutral font-semibold text-ink`}
    >
      {initial}
    </div>
  );

  if (!href) return <div className="shrink-0">{avatar}</div>;

  return (
    <Link href={href} className="shrink-0">
      {avatar}
    </Link>
  );
}

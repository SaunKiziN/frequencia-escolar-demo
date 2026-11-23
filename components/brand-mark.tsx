import Image from "next/image";

import { cn } from "@/lib/utils";

export function BrandMark({ className }: { className?: string }) {
  return (
    <div
      className={cn(
        "relative h-20 w-20 shrink-0",
        className,
      )}
    >
      <Image
        src="/icon.png"
        alt=""
        fill
        sizes="(max-width: 767px) 36px, 48px"
        className="object-contain"
        priority
        unoptimized
      />
    </div>
  );
}

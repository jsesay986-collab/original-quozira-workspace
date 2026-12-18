import Image from "next/image";

type QuoziraLogoProps = {
  className?: string;
  size?: number;
};

export function QuoziraLogo({
  className = "",
  size = 40,
}: QuoziraLogoProps) {
  return (
    <span
      className={`inline-grid shrink-0 overflow-hidden rounded-xl bg-[#07153a] ${className}`}
      style={{ height: size, width: size }}
    >
      <span aria-hidden="true" className="sr-only">Quozira</span>
      <Image
        alt=""
        className="h-full w-full object-contain"
        height={size}
        src="/quozira-emblem.png"
        width={size}
      />
    </span>
  );
}

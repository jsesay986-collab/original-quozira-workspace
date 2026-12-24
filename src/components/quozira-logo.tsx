import Image from "next/image";

type QuoziraLogoProps = {
  className?: string;
  size?: number;
  inverse?: boolean;
};

export function QuoziraLogo({
  className = "",
  size = 40,
  inverse = false,
}: QuoziraLogoProps) {
  return (
    <span
      className={`inline-grid shrink-0 ${className}`}
      style={{ height: size, width: size }}
    >
      <span aria-hidden="true" className="sr-only">Quozira</span>
      <Image
        alt=""
        className="h-full w-full object-contain"
        height={size}
        src={inverse ? "/quozira-blue.png" : "/quozira-transparent.png"}
        width={size}
      />
    </span>
  );
}

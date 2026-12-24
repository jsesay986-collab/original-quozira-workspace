import Image from "next/image";

export function QuoziraWordmark({
  className = "",
}: {
  className?: string;
}) {
  return (
    <Image
      alt="Quozira"
      className={className}
      height={768}
      src="/quozira-transparent.png"
      width={768}
    />
  );
}

import Image from "next/image";

export function BrandLogo() {
  return (
    <div className="flex items-center gap-2">
      <Image src="/brand/streamtube-logo.svg" alt="" width={40} height={40} />
      <span className="text-h1 text-foreground">StreamTube</span>
    </div>
  );
}

import Link from "next/link";

type AuthFooterProps = {
  question: string;
  linkLabel: string;
  href: string;
};

export function AuthFooter({ question, linkLabel, href }: AuthFooterProps) {
  return (
    <div className="flex w-full flex-col items-center gap-2 text-center text-body-md">
      <p className="text-muted-foreground">{question}</p>
      <Link href={href} className="text-link hover:underline">
        {linkLabel}
      </Link>
    </div>
  );
}

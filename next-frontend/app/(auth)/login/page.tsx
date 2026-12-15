import type { Metadata } from "next";
import { AuthFooter } from "@/components/auth/auth-footer";
import { LoginForm } from "@/components/auth/login-form";
import { BrandLogo } from "@/components/brand-logo";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Sign in | StreamTube",
};

// Figma: FC-Tube › Login (node 143:2265)
export default function LoginPage() {
  return (
    <main className="flex flex-1 items-center justify-center bg-background p-4">
      <Card className="flex w-full max-w-112 flex-col items-center gap-6 px-6 py-10">
        <BrandLogo />
        <h1 className="text-center text-h1 text-foreground">Sign in</h1>
        <LoginForm />
        <AuthFooter
          question="Don't have an account?"
          linkLabel="Sign up"
          href="/signup"
        />
      </Card>
    </main>
  );
}

"use client";

import type { FormEvent } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { FormLabel } from "@/components/ui/form-label";
import { TextField } from "@/components/ui/text-field";

export function LoginForm() {
  // Authentication against the API is a separate task; for now the form only
  // prevents a native submission so credentials never land in the URL.
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-col gap-6">
      <div className="flex flex-col gap-2">
        <FormLabel htmlFor="email">Email address</FormLabel>
        <TextField
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          placeholder="Enter your email"
          required
        />
      </div>

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <FormLabel htmlFor="password">Password</FormLabel>
          <Link
            href="/forgot-password"
            className="text-body-md text-link hover:underline"
          >
            Forgot password?
          </Link>
        </div>
        <TextField
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          placeholder="Enter your password"
          required
        />
      </div>

      <Button type="submit" size="md" className="w-full">
        Sign in
      </Button>
    </form>
  );
}

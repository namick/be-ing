"use client";

import { UserProfile } from "@clerk/nextjs";

export default function AccountPage() {
  return (
    <div>
      <p className="eyebrow">
        <span className="text-rubric">§</span> Account
      </p>
      <h1 className="mt-3 font-serif text-3xl font-medium tracking-tight text-ink sm:text-4xl">
        Your account
      </h1>

      <div className="mt-8 overflow-x-auto">
        <UserProfile routing="hash" />
      </div>
    </div>
  );
}

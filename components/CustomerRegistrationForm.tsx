"use client";

import { useState, type FormEvent } from "react";
import { ShieldCheck } from "lucide-react";
import { fr } from "@/lib/i18n";

interface CustomerRegistrationFormProps {
  slug: string;
}

export function CustomerRegistrationForm({ slug }: CustomerRegistrationFormProps) {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);

    setError("");
    setIsSubmitting(true);

    const payload = {
      slug,
      firstName: String(formData.get("firstName") ?? "").trim(),
      lastName: String(formData.get("lastName") ?? "").trim() || undefined,
      walletPlatform: "web_fallback" as const,
    };

    try {
      const response = await fetch("/api/wallet/google/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as {
        cardUrl?: string;
        error?: string;
      };

      if (!response.ok || !result.cardUrl) {
        setError(result.error ?? fr.errors.generic);
        return;
      }

      window.location.assign(result.cardUrl);
    } catch {
      setError(fr.errors.generic);
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <label className="field-label">
        {fr.registration.firstName}
        <input
          autoComplete="given-name"
          className="field-input"
          maxLength={80}
          name="firstName"
          required
        />
      </label>
      <label className="field-label">
        {fr.registration.lastName}
        <input
          autoComplete="family-name"
          className="field-input"
          maxLength={80}
          name="lastName"
        />
      </label>

      <div className="flex items-start gap-2.5 rounded-2xl bg-[var(--surface-muted)] p-3.5 text-xs leading-5 text-[var(--text-muted)]">
        <ShieldCheck aria-hidden="true" className="mt-0.5 shrink-0 text-emerald-600 dark:text-emerald-400" size={16} />
        <div className="space-y-1">
          <p>{fr.registration.privacy}</p>
          <p className="opacity-85">{fr.registration.consent}</p>
        </div>
      </div>

      {error ? (
        <p
          className="rounded-xl border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-sm font-medium text-red-700 dark:text-red-300"
          role="alert"
        >
          {error}
        </p>
      ) : null}

      <button className="button-primary w-full py-3 text-base" disabled={isSubmitting} type="submit">
        {isSubmitting ? fr.registration.submitting : fr.registration.submit}
      </button>
    </form>
  );
}

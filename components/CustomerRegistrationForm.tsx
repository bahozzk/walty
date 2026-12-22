"use client";

import { useState, type FormEvent } from "react";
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
    <form className="space-y-5" onSubmit={handleSubmit}>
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
      <p className="text-sm leading-6 text-slate-600">{fr.registration.privacy}</p>
      <p className="text-xs leading-5 text-slate-500">{fr.registration.consent}</p>
      {error ? <p role="alert" className="text-sm font-medium text-red-700">{error}</p> : null}
      <button className="button-primary w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? fr.registration.submitting : fr.registration.submit}
      </button>
    </form>
  );
}

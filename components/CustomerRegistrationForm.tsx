"use client";

import { useState, type FormEvent } from "react";
import { fr } from "@/lib/i18n";

interface CustomerRegistrationFormProps {
  slug: string;
}

export function CustomerRegistrationForm({ slug }: CustomerRegistrationFormProps) {
  const [submittingPlatform, setSubmittingPlatform] = useState<"google" | "web_fallback" | null>(null);
  const [error, setError] = useState("");
  const isSubmitting = submittingPlatform !== null;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const submitter = (event.nativeEvent as SubmitEvent).submitter;
    const walletPlatform =
      submitter instanceof HTMLButtonElement && submitter.value === "web_fallback"
        ? "web_fallback"
        : "google";

    setError("");
    setSubmittingPlatform(walletPlatform);

    const payload = {
      slug,
      firstName: String(formData.get("firstName") ?? "").trim(),
      lastName: String(formData.get("lastName") ?? "").trim(),
      postalCode: String(formData.get("postalCode") ?? "").trim(),
      walletPlatform,
    };

    try {
      const response = await fetch("/api/wallet/google/save", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const result = (await response.json().catch(() => ({}))) as {
        saveUrl?: string;
        cardUrl?: string;
        error?: string;
      };

      if (!response.ok || (!result.saveUrl && !result.cardUrl)) {
        setError(result.error ?? fr.errors.walletUnavailable);
        return;
      }

      window.location.assign(result.saveUrl ?? result.cardUrl ?? "/");
    } catch {
      setError(fr.errors.walletUnavailable);
    } finally {
      setSubmittingPlatform(null);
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
          required
        />
      </label>
      <label className="field-label">
        {fr.registration.postalCode}
        <input
          autoComplete="postal-code"
          className="field-input"
          inputMode="numeric"
          maxLength={5}
          minLength={5}
          name="postalCode"
          pattern="[0-9]{5}"
          required
        />
      </label>
      <p className="text-sm leading-6 text-slate-600">{fr.registration.privacy}</p>
      <p className="text-xs leading-5 text-slate-500">{fr.registration.consent}</p>
      {error ? <p role="alert" className="text-sm font-medium text-red-700">{error}</p> : null}
      <div className="grid gap-3">
        <button className="button-primary w-full" disabled={isSubmitting} name="walletPlatform" type="submit" value="google">
          {submittingPlatform === "google" ? fr.registration.submitting : fr.registration.googleWallet}
        </button>
        <button className="button-secondary w-full" disabled={isSubmitting} name="walletPlatform" type="submit" value="web_fallback">
          {submittingPlatform === "web_fallback" ? fr.registration.submitting : fr.registration.webCard}
        </button>
      </div>
    </form>
  );
}

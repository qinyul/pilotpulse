'use client';

import { KeyboardEvent, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  PILOT_DURATION_WEEKS,
  PilotIntakeSchema,
  type PilotIntakeInput,
  type PilotIntakePayload,
} from '@pilotpulse/shared';
import { apiClient } from '@/lib/api';
import { getCurrentSession } from '@/lib/auth';
import { calculatePilotMetrics } from '@/lib/pilot-calculator';
import type { PilotIntakeFormProps } from '@/types/pilot-intake';

function formatCurrency(value: number | null): string {
  if (value === null) return '—';
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 2,
  }).format(value);
}

export function PilotIntakeForm({ onSubmit }: PilotIntakeFormProps) {
  const [skillDraft, setSkillDraft] = useState('');
  const [description, setDescription] = useState('');
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<PilotIntakeInput, unknown, PilotIntakePayload>({
    resolver: zodResolver(PilotIntakeSchema),
    defaultValues: {
      title: '',
      duration_weeks: PILOT_DURATION_WEEKS[3],
      budget_hours_cap: 80,
      budget_usd_cap: 10000,
      required_skills: [],
      target_start_date: '',
    },
  });

  const watchedDuration = watch('duration_weeks');
  const watchedHoursCap = watch('budget_hours_cap');
  const watchedUsdCap = watch('budget_usd_cap');
  const watchedSkills = watch('required_skills') ?? [];

  const metrics = calculatePilotMetrics({
    durationWeeks: Number(watchedDuration),
    budgetHoursCap: Number(watchedHoursCap),
    budgetUsdCap: Number(watchedUsdCap),
  });

  function addSkill() {
    const trimmed = skillDraft.trim();
    if (!trimmed) return;
    const exists = watchedSkills.some((s) => s.toLowerCase() === trimmed.toLowerCase());
    if (!exists) {
      setValue('required_skills', [...watchedSkills, trimmed], { shouldValidate: true });
    }
    setSkillDraft('');
  }

  function removeSkill(skillToRemove: string) {
    setValue(
      'required_skills',
      watchedSkills.filter((s) => s !== skillToRemove),
      { shouldValidate: true },
    );
  }

  function handleSkillKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter') {
      event.preventDefault();
      addSkill();
    }
  }

  async function handleFormSubmit(data: PilotIntakePayload) {
    setSubmitError(null);
    setSubmitSuccess(null);

    const payload = {
      ...data,
      ...(description.trim() ? { description: description.trim() } : {}),
    };

    try {
      if (onSubmit) {
        await onSubmit(payload);
      } else {
        const session = await getCurrentSession();
        if (!session?.access_token) {
          throw new Error('Your session has expired. Please sign in again.');
        }
        await apiClient.createPilotRequest(payload, session.access_token);
      }

      setSubmitSuccess('Pilot request submitted successfully. Curation will begin shortly.');
      reset();
      setDescription('');
      setSkillDraft('');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to submit pilot request.');
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="mb-6">
        <h2 className="text-xl font-semibold text-slate-900">Submit a New Pilot Request</h2>
        <p className="mt-1 text-sm text-slate-600">
          Define your scope, target skills, and budget caps. The calculator estimates weekly pace
          and effective rate in real time.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit(handleFormSubmit)}
          noValidate
          className="space-y-5 lg:col-span-2"
        >
          <div>
            <label htmlFor="pilot-title" className="mb-1 block text-sm font-medium text-slate-700">
              Pilot Title
            </label>
            <input
              id="pilot-title"
              type="text"
              placeholder="e.g. Checkout Latency Optimization Pilot"
              aria-invalid={Boolean(errors.title)}
              {...register('title')}
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
            {errors.title && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.title.message}
              </p>
            )}
          </div>

          <div>
            <label
              htmlFor="pilot-description"
              className="mb-1 block text-sm font-medium text-slate-700"
            >
              Scope Description <span className="font-normal text-slate-400">(optional)</span>
            </label>
            <textarea
              id="pilot-description"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Key deliverables, architecture context, or success criteria..."
              className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="pilot-skill-input" className="mb-1 block text-sm font-medium text-slate-700">
              Required Skills
            </label>
            <div className="flex gap-2">
              <input
                id="pilot-skill-input"
                type="text"
                value={skillDraft}
                onChange={(e) => setSkillDraft(e.target.value)}
                onKeyDown={handleSkillKeyDown}
                placeholder="Type a skill (e.g. TypeScript) and press Enter"
                aria-invalid={Boolean(errors.required_skills)}
                className="flex-1 rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              <button
                type="button"
                onClick={addSkill}
                className="rounded-md border border-slate-300 bg-slate-50 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Add
              </button>
            </div>
            {watchedSkills.length > 0 && (
              <ul className="mt-2 flex flex-wrap gap-2" aria-label="Selected skills">
                {watchedSkills.map((skill) => (
                  <li
                    key={skill}
                    className="inline-flex items-center gap-1.5 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-800"
                  >
                    <span>{skill}</span>
                    <button
                      type="button"
                      onClick={() => removeSkill(skill)}
                      aria-label={`Remove ${skill}`}
                      className="text-slate-500 hover:text-slate-900"
                    >
                      &times;
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {errors.required_skills && (
              <p role="alert" className="mt-1 text-xs text-rose-600">
                {errors.required_skills.message ?? 'Please add at least one required skill'}
              </p>
            )}
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pilot-duration"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Duration (Weeks)
              </label>
              <select
                id="pilot-duration"
                aria-invalid={Boolean(errors.duration_weeks)}
                {...register('duration_weeks', { valueAsNumber: true })}
                className="w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              >
                {PILOT_DURATION_WEEKS.map((weeks) => (
                  <option key={weeks} value={weeks}>
                    {weeks} {weeks === 1 ? 'week' : 'weeks'}
                  </option>
                ))}
              </select>
              {errors.duration_weeks && (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.duration_weeks.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="pilot-start-date"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Target Start Date
              </label>
              <input
                id="pilot-start-date"
                type="date"
                aria-invalid={Boolean(errors.target_start_date)}
                {...register('target_start_date')}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              {errors.target_start_date && (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.target_start_date.message}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label
                htmlFor="pilot-hours-cap"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Hours Cap
              </label>
              <input
                id="pilot-hours-cap"
                type="number"
                min={1}
                step="any"
                aria-invalid={Boolean(errors.budget_hours_cap)}
                {...register('budget_hours_cap', { valueAsNumber: true })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              {errors.budget_hours_cap && (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.budget_hours_cap.message}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="pilot-usd-cap"
                className="mb-1 block text-sm font-medium text-slate-700"
              >
                Budget Cap (USD)
              </label>
              <input
                id="pilot-usd-cap"
                type="number"
                min={1}
                step="any"
                aria-invalid={Boolean(errors.budget_usd_cap)}
                {...register('budget_usd_cap', { valueAsNumber: true })}
                className="w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
              />
              {errors.budget_usd_cap && (
                <p role="alert" className="mt-1 text-xs text-rose-600">
                  {errors.budget_usd_cap.message}
                </p>
              )}
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
            >
              {submitError}
            </div>
          )}

          {submitSuccess && (
            <div
              role="status"
              className="rounded-md border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
            >
              {submitSuccess}
            </div>
          )}

          <button
            type="submit"
            disabled={isSubmitting}
            className="rounded-md bg-slate-900 px-5 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting Pilot Request...' : 'Submit Pilot Request'}
          </button>
        </form>

        <aside
          aria-label="Live Budget and Hours Calculator"
          className="h-fit rounded-lg border border-slate-200 bg-slate-50 p-5"
        >
          <h3 className="text-sm font-semibold uppercase tracking-wide text-slate-600">
            Live Budget &amp; Hours Calculator
          </h3>

          <dl className="mt-4 space-y-4 text-sm">
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
              <dt className="text-slate-600">Est. Weekly Hours</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {metrics.estimatedWeeklyHours !== null ? `${metrics.estimatedWeeklyHours} hrs/wk` : '—'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between border-b border-slate-200 pb-3">
              <dt className="text-slate-600">Effective Hourly Rate</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {metrics.effectiveHourlyRate !== null
                  ? `${formatCurrency(metrics.effectiveHourlyRate)}/hr`
                  : '—'}
              </dd>
            </div>
            <div className="flex items-baseline justify-between">
              <dt className="text-slate-600">Weekly Budget Burn</dt>
              <dd className="text-lg font-semibold text-slate-900">
                {metrics.estimatedWeeklyBurnUsd !== null
                  ? `${formatCurrency(metrics.estimatedWeeklyBurnUsd)}/wk`
                  : '—'}
              </dd>
            </div>
          </dl>

          {metrics.warnings.length > 0 && (
            <ul className="mt-5 space-y-2" aria-label="Calculator warnings">
              {metrics.warnings.map((warning) => (
                <li
                  key={warning.code}
                  role="status"
                  className="rounded-md border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900"
                >
                  {warning.message}
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </section>
  );
}

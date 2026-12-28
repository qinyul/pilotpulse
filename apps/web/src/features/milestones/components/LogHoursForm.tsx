'use client';

import { useState } from 'react';
import {
  ERROR_CODES,
  MILESTONE_HOURS_MAX_PER_ENTRY,
  MILESTONE_HOURS_MIN,
  MILESTONE_REVISION_NOTE_MIN_LENGTH,
  type MilestoneHoursCategory,
} from '@pilotpulse/shared';
import {
  formatHoursLoggedToast,
  willExceedRemainingCap,
  type HoursToastFeedback,
} from '@/lib/hoursCap';
import type { LogHoursFormProps } from '../types';

export function LogHoursForm({
  milestoneId,
  remainingCapHours,
  initialCategory = 'BILLABLE',
  initialHours = '',
  initialNote = '',
  submitting = false,
  serverError = null,
  onSubmitHours,
}: LogHoursFormProps) {
  const [category, setCategory] = useState<MilestoneHoursCategory>(initialCategory);
  const [hoursInput, setHoursInput] = useState(initialHours);
  const [loggedDate, setLoggedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [note, setNote] = useState(initialNote);
  const [toast, setToast] = useState<HoursToastFeedback | null>(null);
  const [inlineError, setInlineError] = useState<string | null>(null);

  const parsedHours = Number(hoursInput);
  const isOverCap = willExceedRemainingCap(category, parsedHours, remainingCapHours);
  const trimmedNote = note.trim();
  const noteMissingForOverCap =
    isOverCap && trimmedNote.length < MILESTONE_REVISION_NOTE_MIN_LENGTH;

  const isHoursValid =
    hoursInput.trim().length > 0 &&
    Number.isFinite(parsedHours) &&
    parsedHours >= MILESTONE_HOURS_MIN &&
    parsedHours <= MILESTONE_HOURS_MAX_PER_ENTRY;

  const submitDisabled = submitting || !isHoursValid || noteMissingForOverCap;

  const activeErrorMessage =
    inlineError ??
    (serverError &&
    (serverError.code === ERROR_CODES.over_cap_note_required ||
      serverError.code === ERROR_CODES.pilot_hours_cap_exceeded ||
      Boolean(serverError.message))
      ? serverError.message
      : null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitDisabled) return;

    setInlineError(null);
    setToast(null);

    const result = await onSubmitHours(milestoneId, {
      category,
      hoursLogged: parsedHours,
      loggedDate,
      note: trimmedNote.length > 0 ? trimmedNote : undefined,
    });

    if (result) {
      setToast(formatHoursLoggedToast(result.entryType, parsedHours));
      setHoursInput('');
      setNote('');
    }
  }

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="space-y-4 rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Log Daily Hours</h3>
        <span className="text-xs text-slate-500">
          Remaining pilot billable cap: <strong>{remainingCapHours}h</strong>
        </span>
      </div>

      {toast && (
        <div
          role="status"
          className={`rounded-md border px-3 py-2 text-xs font-medium ${
            toast.tone === 'warning'
              ? 'border-amber-300 bg-amber-50 text-amber-950'
              : 'border-emerald-200 bg-emerald-50 text-emerald-800'
          }`}
        >
          {toast.message}
        </div>
      )}

      {isOverCap && (
        <div
          role="alert"
          className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950"
        >
          This entry exceeds the remaining pilot budget ({remainingCapHours}h left). It will be
          submitted as <strong>Pending Overrun Review</strong> and requires a variance note (min.{' '}
          {MILESTONE_REVISION_NOTE_MIN_LENGTH} characters).
        </div>
      )}

      {activeErrorMessage && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-700"
        >
          {activeErrorMessage}
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div>
          <label
            htmlFor={`hours-category-${milestoneId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Category
          </label>
          <select
            id={`hours-category-${milestoneId}`}
            value={category}
            onChange={(e) => setCategory(e.target.value as MilestoneHoursCategory)}
            className="mt-1 w-full rounded-md border border-slate-300 bg-white px-2.5 py-2 text-sm focus:border-slate-900 focus:outline-none"
          >
            <option value="BILLABLE">Billable</option>
            <option value="NON_BILLABLE">Non-Billable (Rework)</option>
          </select>
        </div>

        <div>
          <label
            htmlFor={`hours-amount-${milestoneId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Hours
          </label>
          <input
            id={`hours-amount-${milestoneId}`}
            type="number"
            step="0.25"
            min={MILESTONE_HOURS_MIN}
            max={MILESTONE_HOURS_MAX_PER_ENTRY}
            value={hoursInput}
            onChange={(e) => setHoursInput(e.target.value)}
            placeholder="2.0"
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>

        <div>
          <label
            htmlFor={`hours-date-${milestoneId}`}
            className="block text-xs font-medium text-slate-700"
          >
            Date
          </label>
          <input
            id={`hours-date-${milestoneId}`}
            type="date"
            value={loggedDate}
            onChange={(e) => setLoggedDate(e.target.value)}
            className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`hours-note-${milestoneId}`}
          className="block text-xs font-medium text-slate-700"
        >
          {isOverCap
            ? `Variance Note (required, min. ${MILESTONE_REVISION_NOTE_MIN_LENGTH} characters)`
            : 'Work Note (optional)'}
        </label>
        <textarea
          id={`hours-note-${milestoneId}`}
          rows={2}
          required={isOverCap}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={
            isOverCap
              ? 'Explain why this billable work exceeds the contracted pilot cap...'
              : 'Summary of work completed...'
          }
          className="mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus:border-slate-900 focus:outline-none"
        />
      </div>

      <button
        type="submit"
        disabled={submitDisabled}
        className="rounded-md bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {submitting ? 'Logging...' : 'Log Hours'}
      </button>
    </form>
  );
}

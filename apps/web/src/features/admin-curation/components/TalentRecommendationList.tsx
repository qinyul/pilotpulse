'use client';

import type { TalentRecommendationListProps } from '../types';

export function TalentRecommendationList({
  pilot,
  recommendations,
  targetHourlyRate,
  loading,
  error,
  assigningTalentId,
  onAssign,
}: TalentRecommendationListProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Top Talent Recommendations
          </h3>
          <p className="text-xs text-slate-500">
            Weighted affinity score: 50% skills, 20% rate fit, 20% availability, 10% rating
            {targetHourlyRate ? ` · Target rate: $${targetHourlyRate}/hr` : ''}
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-md border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {error}
        </div>
      )}

      {loading ? (
        <div className="space-y-3" aria-label="Loading recommendations">
          {[1, 2, 3].map((n) => (
            <div key={n} className="h-28 animate-pulse rounded-lg bg-slate-100" />
          ))}
        </div>
      ) : recommendations.length === 0 ? (
        <div className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-sm text-slate-500">
          No available talent candidates found for &ldquo;{pilot.title}&rdquo;.
        </div>
      ) : (
        <ul className="space-y-3">
          {recommendations.map((candidate, index) => {
            const isAssigning = assigningTalentId === candidate.talent_profile_id;
            const anyAssigning = assigningTalentId !== null;
            return (
              <li
                key={candidate.talent_profile_id}
                className="rounded-lg border border-slate-200 bg-white p-4 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-4">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-slate-900 text-xs font-semibold text-white">
                        #{index + 1}
                      </span>
                      <span className="font-mono text-xs text-slate-700">
                        {candidate.talent_profile_id}
                      </span>
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800">
                        {candidate.match_percentage}% match
                      </span>
                    </div>
                    <p className="text-sm font-medium text-slate-800">
                      ${candidate.hourly_rate}/hr &middot;{' '}
                      {candidate.is_available ? 'Available' : 'Unavailable'}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={anyAssigning}
                    onClick={() => void onAssign(candidate.talent_profile_id, candidate.match_score)}
                    className="rounded-md bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {isAssigning ? 'Assigning...' : 'Assign Talent'}
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-2 rounded-md bg-slate-50 p-2.5 text-xs sm:grid-cols-4">
                  <div>
                    <span className="text-slate-500">Skills (50%)</span>
                    <p className="font-semibold text-slate-900">
                      {Math.round(candidate.breakdown.skill_match * 100)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Rate Fit (20%)</span>
                    <p className="font-semibold text-slate-900">
                      {Math.round(candidate.breakdown.rate_fit * 100)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Availability (20%)</span>
                    <p className="font-semibold text-slate-900">
                      {Math.round(candidate.breakdown.availability * 100)}%
                    </p>
                  </div>
                  <div>
                    <span className="text-slate-500">Past Rating (10%)</span>
                    <p className="font-semibold text-slate-900">
                      {Math.round(candidate.breakdown.past_rating * 100)}%
                    </p>
                  </div>
                </div>

                {candidate.matched_skills.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {candidate.matched_skills.map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

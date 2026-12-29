import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Radio, Trophy, ArrowRight, Calendar } from 'lucide-react';
import { api, getErrorMessage } from '../../services/api.js';
import { PublicLayout } from '../../components/layout/PublicLayout.jsx';
import { MatchCard } from '../../components/match/MatchCard.jsx';
import { StatusBadge } from '../../components/common/StatusBadge.jsx';
import { EmptyState, LoadingSkeleton, ErrorBanner } from '../../components/common/UIStates.jsx';
import { formatDate } from '../../utils/format.js';

export function HomePage() {
  const [matches, setMatches] = useState([]);
  const [tournaments, setTournaments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const [mRes, tRes] = await Promise.all([api.get('/matches'), api.get('/tournaments')]);
      setMatches(mRes.data.data.matches || []);
      setTournaments(tRes.data.data.tournaments || []);
    } catch (err) {
      setError(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const liveMatches = matches.filter((m) => m.status === 'LIVE' || m.status === 'INNINGS_BREAK');
  const upcomingMatches = matches.filter((m) => m.status === 'SCHEDULED').slice(0, 4);
  const recentResults = matches.filter((m) => m.status === 'COMPLETED').slice(0, 4);
  const featuredMatch = liveMatches[0] || upcomingMatches[0] || recentResults[0] || null;

  return (
    <PublicLayout>
      <div className="space-y-8 sm:space-y-10">
        {/* Hero */}
        <section className="rounded-3xl bg-gradient-to-br from-[#230E36] via-[#6B1253] to-[#C92347] px-5 py-8 text-white shadow-[0_20px_50px_-15px_rgba(35,14,54,0.45)] sm:px-10 sm:py-12">
          <div className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12">
            <div className="lg:col-span-7 space-y-4">
              <span className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-white/15 px-3.5 py-1 text-[11px] sm:text-xs font-semibold text-white backdrop-blur-sm">
                <span className="h-2 w-2 rounded-full bg-[#FBBF24]" aria-hidden="true" />
                {liveMatches.length > 0
                  ? `${liveMatches.length} Live Match${liveMatches.length === 1 ? '' : 'es'} Now`
                  : 'Real-time scoring · Live scorecards · Offline PWA'}
              </span>
              <h1 className="text-3xl leading-tight sm:text-5xl tracking-tight">Follow every ball, run every tournament.</h1>
              <p className="max-w-xl text-sm text-white/85 sm:text-base">
                Organize local leagues and single quick matches with role-scoped administration, ball-by-ball offline scoring, live public scorecards, and automatic Man of the Match awards.
              </p>
              <div className="flex flex-wrap gap-2.5 pt-1 sm:gap-3 sm:pt-2">
                <Link to="/admin/matches/new" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-[#FFF8F3] px-5 py-2.5 text-sm font-semibold text-[#2A1742] shadow-md hover:bg-[#FFF2E1] sm:px-6">
                  Quick Match
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </Link>
                <Link to="/admin/tournaments/new" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full bg-[#006C4A] px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#05523D] sm:px-6">
                  Create Tournament
                </Link>
                <Link to="/live" className="inline-flex flex-1 sm:flex-initial items-center justify-center gap-2 rounded-full border border-white/30 bg-white/15 px-5 py-2.5 text-sm font-semibold text-white backdrop-blur-sm hover:bg-white/25 sm:px-6">
                  Live Matches
                </Link>
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (search.trim()) navigate(`/tournaments?q=${encodeURIComponent(search.trim())}`);
                }}
                className="mt-4 flex max-w-lg items-center gap-2 rounded-full bg-[#FFF8F3] p-1.5 shadow-lg"
              >
                <Search className="ml-3 h-4 w-4 shrink-0 text-[#44474E]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tournaments, teams, players..."
                  className="min-w-0 flex-1 bg-transparent px-1 py-1.5 text-sm text-[#211B10] placeholder-[#74777F] focus:outline-none"
                />
                <button type="submit" className="shrink-0 rounded-full bg-gradient-to-r from-[#FBBF24] to-[#EAB308] px-4 py-1.5 text-xs font-bold text-[#211B10] shadow-sm hover:opacity-95 cursor-pointer sm:px-5">
                  Search
                </button>
              </form>
            </div>

            {/* Featured Match Floating Card */}
            <div className="lg:col-span-5">
              {featuredMatch ? (
                <Link
                  to={`/matches/${featuredMatch._id}`}
                  className="block rounded-3xl border border-[#E5D8C6] bg-white p-5 text-[#211B10] shadow-[0_24px_48px_-14px_rgba(33,27,16,0.28)] transition-transform hover:-translate-y-0.5 sm:p-6"
                >
                  <div className="mb-3 flex items-center justify-between gap-2">
                    <span className="truncate text-xs font-semibold text-[#44474E]">
                      {featuredMatch.tournamentId?.name || 'Single Match'} · {featuredMatch.venue || featuredMatch.format}
                    </span>
                    <StatusBadge status={featuredMatch.status} />
                  </div>
                  <div className="space-y-2.5 rounded-2xl border border-[#E5D8C6] bg-[#FFF2E1]/70 p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#2A1742] text-xs font-bold text-white">
                          {featuredMatch.teamAId?.shortName || 'TA'}
                        </span>
                        <span className="truncate text-sm font-bold text-[#211B10]">{featuredMatch.teamAId?.name || 'Team A'}</span>
                      </div>
                      {featuredMatch.status !== 'SCHEDULED' && (
                        <span className="tnum shrink-0 text-lg font-bold text-[#2A1742]">
                          {featuredMatch.summary?.teamAScore?.runs ?? 0}/{featuredMatch.summary?.teamAScore?.wickets ?? 0}{' '}
                          <span className="text-xs font-normal text-[#44474E]">({featuredMatch.summary?.teamAScore?.overs || '0.0'})</span>
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#006C4A] text-xs font-bold text-white">
                          {featuredMatch.teamBId?.shortName || 'TB'}
                        </span>
                        <span className="truncate text-sm font-bold text-[#211B10]">{featuredMatch.teamBId?.name || 'Team B'}</span>
                      </div>
                      {featuredMatch.status !== 'SCHEDULED' && (
                        <span className="tnum shrink-0 text-lg font-bold text-[#2A1742]">
                          {featuredMatch.summary?.teamBScore?.runs ?? 0}/{featuredMatch.summary?.teamBScore?.wickets ?? 0}{' '}
                          <span className="text-xs font-normal text-[#44474E]">({featuredMatch.summary?.teamBScore?.overs || '0.0'})</span>
                        </span>
                      )}
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs font-semibold">
                    <span className={featuredMatch.result?.summary ? 'text-[#006C4A]' : 'text-[#B02D21]'}>
                      {featuredMatch.result?.summary ||
                        (featuredMatch.targetRuns && featuredMatch.status === 'LIVE'
                          ? `Target ${featuredMatch.targetRuns} · Need ${featuredMatch.summary?.runsNeeded ?? '-'}`
                          : formatDate(featuredMatch.scheduledAt))}
                    </span>
                    <span className="inline-flex items-center gap-1 text-[#2A1742]">
                      Open Match <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </Link>
              ) : (
                <div className="rounded-3xl border border-white/25 bg-white/10 p-6 text-white backdrop-blur-sm space-y-3">
                  <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#FBBF24] text-[#211B10]">
                    <Trophy className="h-5 w-5" />
                  </div>
                  <h2 className="text-xl">Ready for kickoff?</h2>
                  <p className="text-sm text-white/80">
                    Spin up a single match with just two team names or launch a full tournament with live points table and rankings.
                  </p>
                  <Link to="/admin/matches/new" className="inline-flex items-center gap-2 rounded-full bg-[#FFF8F3] px-4 py-2 text-xs font-bold text-[#2A1742] hover:bg-[#FFF2E1]">
                    Start Quick Match <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              )}
            </div>
          </div>
        </section>

        <ErrorBanner message={error} onRetry={load} />

        {/* Live Matches */}
        <section className="space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-2xl text-[#2A1742]">Live matches</h2>
            <Link to="/live" className="text-sm font-semibold text-[#2A1742] hover:underline">See all</Link>
          </div>
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : liveMatches.length === 0 ? (
            <EmptyState
              icon={Radio}
              title="No live matches right now"
              description="Matches appear here automatically as soon as an authorized scorer starts an innings."
              action={
                <Link to="/tournaments" className="rounded-lg border border-[#E5D8C6] bg-white px-4 py-2 text-sm font-semibold text-[#2A1742] hover:bg-[#FFF2E1]">
                  Browse tournaments
                </Link>
              }
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {liveMatches.map((m) => <MatchCard key={m._id} match={m} />)}
            </div>
          )}
        </section>

        {/* Upcoming & Results */}
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
          <section className="space-y-4">
            <h2 className="text-2xl text-[#2A1742]">Upcoming fixtures</h2>
            {loading ? <LoadingSkeleton rows={2} /> : upcomingMatches.length === 0 ? (
              <EmptyState icon={Calendar} title="No upcoming fixtures" description="Check back soon or schedule a match in your tournament." />
            ) : (
              <div className="space-y-3">{upcomingMatches.map((m) => <MatchCard key={m._id} match={m} />)}</div>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl text-[#2A1742]">Recent results</h2>
            {loading ? <LoadingSkeleton rows={2} /> : recentResults.length === 0 ? (
              <EmptyState icon={Trophy} title="No completed matches yet" description="Finished matches show final scorecards and automatic Man of the Match awards." />
            ) : (
              <div className="space-y-3">{recentResults.map((m) => <MatchCard key={m._id} match={m} />)}</div>
            )}
          </section>
        </div>

        {/* Featured Tournaments */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl text-[#2A1742]">Featured tournaments</h2>
            <Link to="/tournaments" className="text-sm font-semibold text-[#2A1742] hover:underline">Directory</Link>
          </div>
          {loading ? (
            <LoadingSkeleton rows={2} />
          ) : tournaments.length === 0 ? (
            <EmptyState
              icon={Trophy}
              title="No public tournaments yet"
              description="Register an account and create the first cricket tournament on Boundary."
              action={<Link to="/admin/tournaments/new" className="rounded-lg bg-[#2A1742] px-4 py-2 text-sm font-semibold text-white">Create Tournament</Link>}
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {tournaments.slice(0, 6).map((t) => (
                <Link key={t._id} to={`/tournaments/${t.slug}`} className="block rounded-xl border border-[#E5D8C6] bg-white p-5 hover:border-[#2A1742]">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="rounded bg-[#FAECDB] px-2 py-0.5 text-xs font-semibold text-[#2A1742]">{t.format}</span>
                    <StatusBadge status={t.status} />
                  </div>
                  <h3 className="text-lg text-[#2A1742]">{t.name}</h3>
                  <p className="mt-1 text-xs text-[#44474E]">{t.location || 'Venue TBD'} · {formatDate(t.startDate)}</p>
                </Link>
              ))}
            </div>
          )}
        </section>
      </div>
    </PublicLayout>
  );
}
